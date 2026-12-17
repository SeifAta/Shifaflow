import type { RedFlagResponses, TriageAssessment } from '../src/types/clinical.ts';

/**
 * Deterministic, rule-based preliminary triage evaluator.
 * Kept strictly separate from generative AI.
 * - Missing or unanswered items are NEVER treated as negative.
 * - A negative screen never claims an emergency is absent.
 */
export function evaluateDeterministicTriage(
  responses: RedFlagResponses,
  vitals?: { spo2?: number; bp?: string; randomGlucoseMgDl?: number }
): TriageAssessment {
  const triggeredFlags: string[] = [];
  const triggeredFlagsAr: string[] = [];
  let unansweredCount = 0;

  const entries = Object.values(responses);
  for (const val of entries) {
    if (val === 'unanswered') unansweredCount += 1;
  }

  if (responses.chestPainWithSweatingOrDyspnea === 'yes') {
    triggeredFlags.push('Severe or persistent chest pain with sweating or breathlessness');
    triggeredFlagsAr.push('وجع شديد أو مستمر في الصدر مع عرق أو كتمة نفس');
  }

  if (responses.strokeSignsFacialDroopWeaknessSpeech === 'yes') {
    triggeredFlags.push('Possible stroke warning signs (facial droop, one-sided weakness, or speech difficulty)');
    triggeredFlagsAr.push('علامات خطيرة محتملة زي عوجة في الوش، ضعف في نص الجسم، أو صعوبة في الكلام');
  }

  if (
    responses.severeBreathingDifficultyOrCyanosis === 'yes' ||
    (typeof vitals?.spo2 === 'number' && vitals.spo2 < 92)
  ) {
    triggeredFlags.push('Severe breathing difficulty, cyanosis, or reduced oxygen saturation (SpO2 < 92%)');
    triggeredFlagsAr.push('نهجان شديد وصعوبة في النفس أو ازرقاق الشفايف أو نقص الأكسجين');
  }

  if (responses.alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis === 'yes') {
    triggeredFlags.push('Altered consciousness, severe allergic reaction, major bleeding, or suspected sepsis');
    triggeredFlagsAr.push('إغماء أو توهان، حساسية شديدة بتورم، نزيف جامد، أو حرارة عالية برعشة');
  }

  if (
    responses.severeHyperglycemiaVomitingConfusion === 'yes' ||
    (typeof vitals?.randomGlucoseMgDl === 'number' && vitals.randomGlucoseMgDl >= 350)
  ) {
    triggeredFlags.push('Severe hyperglycemia warning (glucose >= 350 mg/dL or vomiting/confusion)');
    triggeredFlagsAr.push('ارتفاع جامد في السكر مع ترجيع أو توهان');
  }

  if (triggeredFlags.length > 0) {
    return {
      urgency: 'emergency',
      triggeredFlags,
      triggeredFlagsAr,
      unansweredCount,
      disclaimer:
        'Preliminary rule-based screening only — not a medical diagnosis. Immediate in-person emergency evaluation is indicated.',
      disclaimerAr:
        'ده فحص أمان مبدئي ومش تشخيص طبي. الأعراض دي محتاجة تقييم طوارئ فوراً.',
      emergencyInstructions:
        'URGENT: Please seek immediate emergency medical care or call emergency services (123 in Egypt) right away. Do not wait for a routine outpatient appointment.',
      emergencyInstructionsAr:
        'تنبيه مهم جداً: لو سمحت روح أقرب مستشفى طوارئ فوراً أو اتصل بالإسعاف (١٢٣) دلوقتي. ما تستناش ميعاد العيادة العادي.',
      evaluatedAt: new Date().toISOString(),
    };
  }

  if (unansweredCount > 0) {
    return {
      urgency: 'incomplete',
      triggeredFlags: [],
      triggeredFlagsAr: [],
      unansweredCount,
      disclaimer:
        `${unansweredCount} screening question(s) remain unanswered. Unanswered items are NOT treated as negative; clinician review is required.`,
      disclaimerAr:
        `لسه في ${unansweredCount} أسئلة مجاوبتش عليهم. أي سؤال من غير إجابة مش بنعتبره سليم، والدكتور هيراجعه معاك بنفسه.`,
      evaluatedAt: new Date().toISOString(),
    };
  }

  return {
    urgency: 'standard',
    triggeredFlags: [],
    triggeredFlagsAr: [],
    unansweredCount: 0,
    disclaimer:
      'Preliminary screening did not trigger listed red flags. Note: A negative screen never proves an emergency is absent; clinician evaluation remains required.',
    disclaimerAr:
      'الفحص المبدئي مظهرتش فيه علامات خطر طارئة. بس افتكر دايماً إن ده فحص أولي ومش بديل عن كشف الدكتور.',
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic Medication-Allergy Cross-Check.
 * Never silently overrides conflicts or prescribes alternatives.
 */
const PENICILLIN_CLASS_TERMS = [
  'penicillin',
  'amoxicillin',
  'augmentin',
  'amoxicillin-clavulanate',
  'amoxicillin/clavulanate',
  'ampicillin',
  'piperacillin',
  'tazocin',
  'flucloxacillin',
  'dicloxacillin',
  'oxacillin',
  'بنسلين',
  'أموكسيسيلين',
  'أوجمنتين',
];

const SULFA_CLASS_TERMS = [
  'sulfamethoxazole',
  'bactrim',
  'septrin',
  'co-trimoxazole',
  'sulfasalazine',
  'سلفا',
];

const NSAID_CLASS_TERMS = [
  'ibuprofen',
  'diclofenac',
  'naproxen',
  'ketorolac',
  'aspirin',
  'celecoxib',
  'brufen',
  'cataflam',
];

export function checkMedicationAllergyConflict(
  medicationName: string,
  patientAllergies: Array<{ substance: string; severity: string; reaction: string }>
) {
  const medLower = medicationName.toLowerCase().trim();
  if (!medLower) return null;

  for (const allergy of patientAllergies) {
    const allergyLower = allergy.substance.toLowerCase().trim();

    // Direct match
    if (medLower.includes(allergyLower) || allergyLower.includes(medLower)) {
      return {
        matchedAllergy: allergy.substance,
        severity: allergy.severity,
        message: `ALLERGY CONFLICT: Proposed medication "${medicationName}" directly matches documented ${allergy.severity} allergy to ${allergy.substance} (Reaction: ${allergy.reaction}). Do not administer without specialist reassessment.`,
        messageAr: `تعارض حساسية دوائية: الدواء المقترح "${medicationName}" يطابق حساسية مسجلة (${allergy.severity}) لمادة ${allergy.substance}.`,
      };
    }

    // Penicillin beta-lactam cross-check
    if (
      (allergyLower.includes('penicillin') || allergyLower.includes('بنسلين')) &&
      PENICILLIN_CLASS_TERMS.some((term) => medLower.includes(term))
    ) {
      return {
        matchedAllergy: allergy.substance,
        severity: allergy.severity,
        message: `PENICILLIN CLASS ALERT: "${medicationName}" belongs to the penicillin beta-lactam group and conflicts with documented ${allergy.severity} Penicillin allergy (${allergy.reaction}).`,
        messageAr: `تحذير حساسية البنسلين: الدواء "${medicationName}" ينتمي لمجموعة البنسلين ويتعارض مع حساسية البنسلين المسجلة (${allergy.reaction}).`,
      };
    }

    // Sulfa cross-check
    if (
      allergyLower.includes('sulfa') &&
      SULFA_CLASS_TERMS.some((term) => medLower.includes(term))
    ) {
      return {
        matchedAllergy: allergy.substance,
        severity: allergy.severity,
        message: `SULFA ALLERGY ALERT: "${medicationName}" is a sulfonamide agent conflicting with documented ${allergy.substance} allergy.`,
        messageAr: `تحذير حساسية السلفا: "${medicationName}" يتعارض مع حساسية السلفا المسجلة.`,
      };
    }

    // NSAID cross-check
    if (
      (allergyLower.includes('nsaid') || allergyLower.includes('aspirin')) &&
      NSAID_CLASS_TERMS.some((term) => medLower.includes(term))
    ) {
      return {
        matchedAllergy: allergy.substance,
        severity: allergy.severity,
        message: `NSAID ALLERGY ALERT: "${medicationName}" may cross-react with documented ${allergy.substance} allergy.`,
        messageAr: `تحذير حساسية المسكنات: "${medicationName}" قد يتعارض مع حساسية ${allergy.substance} المسجلة.`,
      };
    }
  }

  return null;
}
