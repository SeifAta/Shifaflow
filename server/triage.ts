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
    triggeredFlagsAr.push('ألم شديد أو مستمر بالصدر مصحوب بتعرق أو ضيق تنفس');
  }

  if (responses.strokeSignsFacialDroopWeaknessSpeech === 'yes') {
    triggeredFlags.push('Possible stroke warning signs (facial droop, one-sided weakness, or speech difficulty)');
    triggeredFlagsAr.push('علامات تحذيرية محتملة للسكتة الدماغية (ميل بالوجه، ضعف بأحد الجانبين، أو صعوبة بالكلام)');
  }

  if (
    responses.severeBreathingDifficultyOrCyanosis === 'yes' ||
    (typeof vitals?.spo2 === 'number' && vitals.spo2 < 92)
  ) {
    triggeredFlags.push('Severe breathing difficulty, cyanosis, or reduced oxygen saturation (SpO2 < 92%)');
    triggeredFlagsAr.push('صعوبة شديدة في التنفس أو ازرقاق الشفاه أو انخفاض نسبة الأكسجين');
  }

  if (responses.alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis === 'yes') {
    triggeredFlags.push('Altered consciousness, severe allergic reaction, major bleeding, or suspected sepsis');
    triggeredFlagsAr.push('تغير في درجة الوعي أو حساسية شديدة أو نزيف حاد أو اشتباه تسمم دموي');
  }

  if (
    responses.severeHyperglycemiaVomitingConfusion === 'yes' ||
    (typeof vitals?.randomGlucoseMgDl === 'number' && vitals.randomGlucoseMgDl >= 350)
  ) {
    triggeredFlags.push('Severe hyperglycemia warning (glucose >= 350 mg/dL or vomiting/confusion)');
    triggeredFlagsAr.push('تحذير ارتفاع حاد بسكر الدم مصحوب بقيء أو تشوش');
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
        'هذا فحص مبدئي قائم على قواعد محددة وليس تشخيصاً طبياً. يُنصح بالتوجه الفوري للطوارئ.',
      emergencyInstructions:
        'URGENT: Please seek immediate emergency medical care or call emergency services (123 in Egypt) right away. Do not wait for a routine outpatient appointment.',
      emergencyInstructionsAr:
        'تحذير عاجل: يرجى التوجه فوراً إلى أقرب قسم طوارئ أو الاتصال بالإسعاف (123). لا تنتظر موعد العيادة الاعتيادي.',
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
        `توجد ${unansweredCount} أسئلة بدون إجابة. الأسئلة غير المجابة لا تُعتبر سلبية وتستلزم مراجعة الطبيب.`,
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
      'لم يظهر الفحص المبدئي علامات خطر مسجلة. تنبيه: النتيجة السلبية لا تنفي وجود حالة طارئة وتبقى مراجعة الطبيب ضرورية.',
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
