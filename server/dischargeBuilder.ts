import type {
  Allergy,
  ClinicalNote,
  Encounter,
  ExaminationFinding,
  Investigation,
  MedicationOrder,
  Patient,
  StructuredDischargeSections,
} from '../src/types/clinical.ts';
import type { AiDischargeStructuredDraft } from './gemini.ts';

function formatMedicationTableEn(
  meds: Array<{
    name: string;
    dose: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>
): string {
  if (meds.length === 0) return '';
  const rows = [
    'Medication\tDose\tFrequency\tDuration',
    ...meds.map(
      (m) =>
        `${m.name}\t${m.dose || '-'}\t${m.frequency || '-'}\t${m.duration || '-'}`
    ),
  ];
  const instructions = meds
    .filter((m) => m.instructions && m.instructions.trim())
    .map((m) => `- ${m.name}: ${m.instructions.trim()}`);
  if (instructions.length > 0) {
    rows.push('', 'How to take your medicines:', ...instructions);
  }
  return rows.join('\n');
}

function formatMedicationTableAr(
  meds: Array<{
    name: string;
    dose: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>
): string {
  if (meds.length === 0) return '';
  const rows = [
    'الدواء\tالجرعة\tالمواعيد\tالمدة',
    ...meds.map(
      (m) =>
        `${m.name}\t${m.dose || '-'}\t${m.frequency || '-'}\t${m.duration || '-'}`
    ),
  ];
  const instructions = meds
    .filter((m) => m.instructions && m.instructions.trim())
    .map((m) => `- ${m.name}: ${m.instructions.trim()}`);
  if (instructions.length > 0) {
    rows.push('', 'إرشادات الاستخدام:', ...instructions);
  }
  return rows.join('\n');
}

function buildAllergySections(params: {
  allergies: Allergy[];
  note?: ClinicalNote;
  meds: MedicationOrder[];
}): { en: string; ar: string } {
  const { allergies, note, meds } = params;
  const conflicts = meds
    .filter((m) => Boolean(m.allergyConflict))
    .map((m) => `${m.name}: ${m.allergyConflict?.message || 'Conflict flagged'}`);

  if (allergies.length > 0) {
    const enLines = allergies.map(
      (a) =>
        `- ${a.substance}${a.reaction ? ` — reaction: ${a.reaction}` : ''}${
          a.severity ? ` (${a.severity} severity)` : ''
        }`
    );
    const arLines = allergies.map(
      (a) =>
        `- ${a.substanceAr || a.substance}${
          a.reactionAr || a.reaction ? ` — الأعراض: ${a.reactionAr || a.reaction}` : ''
        }${a.severity ? ` (درجة: ${a.severity})` : ''}`
    );
    if (conflicts.length > 0) {
      enLines.push('Safety notes:', ...conflicts.map((c) => `- ${c}`));
      arLines.push('تنبيهات الأمان الدوائي:', ...conflicts.map((c) => `- ${c}`));
    }
    return { en: enLines.join('\n'), ar: arLines.join('\n') };
  }

  const combinedText = `${note?.medicationsAndAllergiesSummary || ''} ${
    note?.rawTranscript || ''
  }`.toLowerCase();
  const explicitlyVerifiedNka =
    /\b(no known allergies|no allergies|nkda|nka)\b/i.test(combinedText) ||
    combinedText.includes('لا توجد حساسية') ||
    combinedText.includes('مفيش حساسية');

  if (explicitlyVerifiedNka) {
    return {
      en: 'No known allergies (NKA) — verified during this visit.',
      ar: 'لا توجد حساسية معروفة للأدوية أو الأطعمة (تم التأكد خلال الكشف).',
    };
  }

  return {
    en: 'Allergy status is not yet documented. Please let your doctor or pharmacist know if you have any drug or food allergies before starting new medicines.',
    ar: 'حالة الحساسية غير مسجلة بعد في الملف. برجاء إبلاغ الطبيب أو الصيدلي بأي حساسية من الأدوية أو الأكل قبل أخذ أي علاج جديد.',
  };
}

function buildInvestigationsSections(investigations: Investigation[]): {
  en: string;
  ar: string;
} {
  if (investigations.length === 0) {
    return {
      en: 'No relevant findings.',
      ar: 'لا توجد فحوصات أو نتائج مرتبطة بهذه الزيارة.',
    };
  }

  const uploaded = investigations.filter((i) => i.orderedOrUploaded === 'uploaded');
  const pending = investigations.filter((i) => i.orderedOrUploaded === 'ordered');

  const enParts: string[] = [];
  const arParts: string[] = [];

  for (const inv of uploaded) {
    const label = inv.category === 'imaging' ? 'Imaging' : inv.category === 'cardiac' ? 'Cardiac' : 'Lab';
    const vals = inv.extractedValues
      .slice(0, 6)
      .map((v) => `${v.testName}: ${v.value}${v.unit ? ` ${v.unit}` : ''} (${v.flag})`)
      .join('; ');
    const detail = vals || inv.rawExtractedText || inv.comparisonSummary || 'Reviewed with clinician';
    enParts.push(`- ${label} — ${inv.title} (${inv.reportDate}): ${detail}`);
    arParts.push(`- ${inv.titleAr || inv.title} (${inv.reportDate}): ${detail}`);
  }

  if (pending.length > 0) {
    enParts.push(
      '',
      'Pending tests:',
      ...pending.map((p) => `- ${p.title} (ordered ${p.reportDate})`),
      'Results follow-up: The clinic team will review your results once ready and contact you by phone or email.'
    );
    arParts.push(
      '',
      'فحوصات مطلوبة وقيد الانتظار:',
      ...pending.map((p) => `- ${p.titleAr || p.title} (${p.reportDate})`),
      'متابعة النتائج: فريق العيادة هيتابع النتيجة أول ما تطلع ويتواصل معاك بالتليفون أو الإيميل.'
    );
  }

  return {
    en: enParts.join('\n').trim() || 'No relevant findings.',
    ar: arParts.join('\n').trim() || 'لا توجد فحوصات أو نتائج مرتبطة بهذه الزيارة.',
  };
}

export function buildStructuredDischargeSections(params: {
  patient: Patient;
  encounter: Encounter;
  note?: ClinicalNote;
  exams: ExaminationFinding[];
  investigations: Investigation[];
  medications: MedicationOrder[];
  allergies: Allergy[];
  visitDate: string;
  followUpDate: string;
  approvedBy: string;
  specialty?: string;
  specialtyAr?: string;
  clinicContact: string;
  summaryEn: string;
  summaryAr: string;
  aiDraft?: AiDischargeStructuredDraft | null;
}): {
  en: StructuredDischargeSections;
  ar: StructuredDischargeSections;
  warningSignsEn: string[];
  warningSignsAr: string[];
  followUpInstructionsEn: string;
  followUpInstructionsAr: string;
} {
  const {
    patient,
    encounter,
    note,
    exams,
    investigations,
    medications,
    allergies,
    visitDate,
    followUpDate,
    approvedBy,
    specialty = 'General Internal Medicine',
    specialtyAr = 'الطب الباطني العام',
    clinicContact,
    summaryEn,
    summaryAr,
    aiDraft,
  } = params;

  // 1. Patient and Visit Information
  const visitInfoEnLines = [
    `Patient Name: ${patient.fullName}${patient.age ? `, Age ${patient.age}` : ''}`,
    `Visit / Discharge Date: ${visitDate}`,
    `Doctor & Specialty: ${approvedBy} (${specialty})`,
    patient.mrn ? `Medical Record Number: ${patient.mrn}` : '',
  ].filter(Boolean);

  const visitInfoArLines = [
    `اسم المريض: ${patient.fullNameAr || patient.fullName}${
      patient.age ? `، السن ${patient.age} سنة` : ''
    }`,
    `تاريخ الزيارة / الخروج: ${visitDate}`,
    `الطبيب والتخصص: ${approvedBy} (${specialtyAr})`,
    patient.mrn ? `رقم الملف الطبي: ${patient.mrn}` : '',
  ].filter(Boolean);

  // 2. Diagnosis and Clinical Summary
  const primaryDx =
    note?.assessmentDraft?.trim() ||
    note?.chiefComplaint?.trim() ||
    encounter.chiefComplaintPatient?.trim();
  const secondaryDx = patient.pastMedicalHistory.filter(Boolean);
  const abnormalExamLines = exams
    .filter((e) => e.status === 'abnormal' && e.notes.trim())
    .map((e) => `${e.systemKey.replace('_', ' ')}: ${e.notes.trim()}`);
  const uploadedKeyFindings = investigations
    .filter((i) => i.orderedOrUploaded === 'uploaded')
    .flatMap((i) =>
      i.extractedValues
        .filter((v) => v.flag !== 'normal')
        .map((v) => `${v.testName}: ${v.value} ${v.unit} (${v.flag})`)
    );

  let diagnosisEn = aiDraft?.diagnosisAndClinicalSummaryEn?.trim() || '';
  if (!diagnosisEn) {
    const parts: string[] = [];
    if (primaryDx) parts.push(`Main Focus: ${primaryDx}`);
    if (secondaryDx.length > 0) parts.push(`Other Health Conditions: ${secondaryDx.join(', ')}`);
    if (summaryEn.trim()) parts.push(summaryEn.trim());
    if (abnormalExamLines.length > 0) parts.push(`Key Exam Notes: ${abnormalExamLines.join('; ')}`);
    if (uploadedKeyFindings.length > 0) {
      parts.push(`Key Test Findings: ${uploadedKeyFindings.slice(0, 4).join('; ')}`);
    }
    diagnosisEn = parts.join('\n') || 'No relevant findings.';
  } else if (summaryEn.trim() && !diagnosisEn.includes(summaryEn.trim().slice(0, 30))) {
    diagnosisEn = `${summaryEn.trim()}\n\n${diagnosisEn}`;
  }

  let diagnosisAr = aiDraft?.diagnosisAndClinicalSummaryAr?.trim() || '';
  if (!diagnosisAr) {
    const parts: string[] = [];
    if (primaryDx) parts.push(`التقييم الأساسي: ${primaryDx}`);
    if (patient.pastMedicalHistoryAr.length > 0) {
      parts.push(`الحالات المصاحبة: ${patient.pastMedicalHistoryAr.join('، ')}`);
    }
    if (summaryAr.trim()) parts.push(summaryAr.trim());
    diagnosisAr = parts.join('\n') || 'لا توجد نتائج مرتبطة.';
  } else if (summaryAr.trim() && !diagnosisAr.includes(summaryAr.trim().slice(0, 25))) {
    diagnosisAr = `${summaryAr.trim()}\n\n${diagnosisAr}`;
  }

  // 3. Medications and Prescription
  const medItems = medications.map((m) => ({
    name: m.name,
    dose: m.dose,
    frequency: m.frequency,
    duration: m.duration,
    instructions: m.instructions || 'Take as directed by your doctor',
  }));
  const medTableEn = formatMedicationTableEn(medItems);
  const medTableAr = formatMedicationTableAr(medItems);
  const allergyConflictSummary = medications
    .filter((m) => m.allergyConflict)
    .map((m) => `${m.name}: ${m.allergyConflict?.message}`)
    .join('; ');

  let medsEn = '';
  if (medItems.length > 0) {
    const parts = [medTableEn];
    if (aiDraft?.medicationNotesEn?.trim()) {
      parts.push('', aiDraft.medicationNotesEn.trim());
    }
    if (allergies.length > 0) {
      parts.push(
        '',
        `Allergy safety check: Avoid ${allergies.map((a) => a.substance).join(', ')}.${
          allergyConflictSummary ? ` Note: ${allergyConflictSummary}` : ''
        }`
      );
    }
    medsEn = parts.join('\n').trim();
  } else {
    medsEn = aiDraft?.medicationNotesEn?.trim() || 'No relevant findings.';
  }

  let medsAr = '';
  if (medItems.length > 0) {
    const parts = [medTableAr];
    if (aiDraft?.medicationNotesAr?.trim()) {
      parts.push('', aiDraft.medicationNotesAr.trim());
    }
    if (allergies.length > 0) {
      parts.push(
        '',
        `تنبيه الحساسية: تجنب ${allergies.map((a) => a.substanceAr || a.substance).join('، ')}.`
      );
    }
    medsAr = parts.join('\n').trim();
  } else {
    medsAr = aiDraft?.medicationNotesAr?.trim() || 'لا توجد أدوية موصوفة في هذه الزيارة.';
  }

  // 11. Allergies and Medication Safety
  const allergySections = buildAllergySections({ allergies, note, meds: medications });

  // 4. Home Care Instructions
  const homeCareEn =
    aiDraft?.homeCareInstructionsEn?.trim() ||
    [
      '- Eat balanced, light meals and limit excess salt and added sugars.',
      '- Drink enough water throughout the day unless your doctor advised fluid limits.',
      '- Get adequate rest and resume light daily movement gradually as you feel comfortable.',
    ].join('\n');

  const homeCareAr =
    aiDraft?.homeCareInstructionsAr?.trim() ||
    [
      '- التزم بأكل خفيف ومتوازن وقلل الملح والسكريات.',
      '- اشرب مياه كفاية على مدار اليوم إلا لو الدكتور نصح بتقليل السوائل.',
      '- ارتاح كويس وارجع لنشاطك اليومي بالتدريج حسب قدرتك.',
    ].join('\n');

  // 5. Warning Signs and When to Seek Medical Help (2 Levels)
  const emergencyEn =
    aiDraft?.warningEmergencyEn && aiDraft.warningEmergencyEn.length > 0
      ? aiDraft.warningEmergencyEn
      : [
          'Severe chest pain, pressure, tightness, or pain spreading to your arm or jaw',
          'Trouble breathing or shortness of breath at rest',
          'Fainting, confusion, sudden weakness on one side, or trouble speaking',
        ];
  const contactDoctorEn =
    aiDraft?.warningContactDoctorEn && aiDraft.warningContactDoctorEn.length > 0
      ? aiDraft.warningContactDoctorEn
      : [
          'Persistent fever or symptoms getting worse instead of better',
          'Side effects or difficulty tolerating any prescribed medicine',
          'Symptoms not improving after a few days of treatment',
        ];

  const emergencyAr =
    aiDraft?.warningEmergencyAr && aiDraft.warningEmergencyAr.length > 0
      ? aiDraft.warningEmergencyAr
      : [
          'ألم شديد أو ضغط في الصدر أو نهجان مفاجئ وقت الراحة',
          'صعوبة شديدة في التنفس أو دوخة قوية أو إغماء',
          'تلعثم مفاجئ في الكلام أو ضعف في ناحية من الجسم',
        ];
  const contactDoctorAr =
    aiDraft?.warningContactDoctorAr && aiDraft.warningContactDoctorAr.length > 0
      ? aiDraft.warningContactDoctorAr
      : [
          'سخونية مستمرة أو الأعراض بتزيد بدل ما تتحسن',
          'تعب أو أعراض جانبية من أي دواء مكتوب لك',
          'عدم تحسن الحالة خلال الأيام الجاية زي ما هو متوقع',
        ];

  const warningSignsFormattedEn = [
    'Seek emergency medical attention right away if you notice:',
    ...emergencyEn.map((w) => `- ${w}`),
    '',
    'Contact your physician if you notice:',
    ...contactDoctorEn.map((w) => `- ${w}`),
  ].join('\n');

  const warningSignsFormattedAr = [
    'توجّه للطوارئ فوراً لو ظهر أي من الأعراض دي:',
    ...emergencyAr.map((w) => `- ${w}`),
    '',
    'تواصل مع طبيبك في الحالات دي:',
    ...contactDoctorAr.map((w) => `- ${w}`),
  ].join('\n');

  // 6. Follow-up Plan
  const pendingNamesEn = investigations
    .filter((i) => i.orderedOrUploaded === 'ordered')
    .map((i) => i.title);
  const pendingNamesAr = investigations
    .filter((i) => i.orderedOrUploaded === 'ordered')
    .map((i) => i.titleAr || i.title);

  const followUpInstructionsEn =
    aiDraft?.followUpPlanEn?.trim() ||
    [
      `Follow-up Date: ${followUpDate} with ${approvedBy} (${specialty}).`,
      pendingNamesEn.length > 0
        ? `Repeat / Pending Tests to Bring: ${pendingNamesEn.join(', ')}.`
        : '',
      'Come back earlier if your symptoms worsen or any contact-doctor warning signs appear.',
    ]
      .filter(Boolean)
      .join('\n');

  const followUpInstructionsAr =
    aiDraft?.followUpPlanAr?.trim() ||
    [
      `موعد المتابعة: ${followUpDate} مع ${approvedBy} (${specialtyAr}).`,
      pendingNamesAr.length > 0
        ? `الفحوصات المطلوب إحضارها: ${pendingNamesAr.join('، ')}.`
        : '',
      'ارجع بدري لو الأعراض زادت أو ظهر أي تعب غير متوقع.',
    ]
      .filter(Boolean)
      .join('\n');

  // 7. Investigations and Pending Results
  const invSections = buildInvestigationsSections(investigations);

  // 8. Patient-Specific Instructions
  let patientSpecificEn = aiDraft?.patientSpecificInstructionsEn?.trim() || '';
  if (!patientSpecificEn) {
    const specifics: string[] = [];
    if (secondaryDx.length > 0) {
      specifics.push(`Because of your history (${secondaryDx.join(', ')}), keep tracking your readings and follow your daily care routine.`);
    }
    if (note?.planDraft?.trim()) {
      specifics.push(note.planDraft.trim());
    }
    patientSpecificEn = specifics.join('\n') || 'No relevant findings.';
  }

  let patientSpecificAr = aiDraft?.patientSpecificInstructionsAr?.trim() || '';
  if (!patientSpecificAr) {
    const specifics: string[] = [];
    if (patient.pastMedicalHistoryAr.length > 0) {
      specifics.push(`بخصوص حالتك (${patient.pastMedicalHistoryAr.join('، ')})، التزم بمتابعة قياساتك بانتظام في البيت.`);
    }
    if (note?.planDraft?.trim()) {
      specifics.push(note.planDraft.trim());
    }
    patientSpecificAr = specifics.join('\n') || 'لا توجد تعليمات إضافية مرتبطة.';
  }

  // 9. Patient Education
  const patientEducationEn =
    aiDraft?.patientEducationEn?.trim() ||
    (primaryDx
      ? `Your visit focused on ${primaryDx}. Following your medicines on schedule, staying hydrated, and attending your follow-up visit support a steady recovery and help prevent flare-ups.`
      : 'No relevant findings.');

  const patientEducationAr =
    aiDraft?.patientEducationAr?.trim() ||
    (summaryAr.trim()
      ? 'الالتزام بالعلاج في مواعيده والراحة والبعد عن المثيرات والمتابعة في الميعاد بيساعدوك تتعافى بسرعة وبأمان.'
      : 'لا توجد ملاحظات تعليمية إضافية.');

  // 10. Physician and Clinic Contact Information
  const contactEn = [
    `Physician: ${approvedBy} (${specialty})`,
    `Clinic Contact: ${clinicContact}`,
    'For urgent or life-threatening symptoms, call emergency services (123 in Egypt) or visit the nearest Emergency Department immediately.',
    `Authorized & Signed by: ${approvedBy} on ${visitDate}`,
  ].join('\n');

  const contactAr = [
    `الطبيب المعالج: ${approvedBy} (${specialtyAr})`,
    `رقم وتواصل العيادة: ${clinicContact}`,
    'في الحالات الطارئة اتصل بالإسعاف (١٢٣) أو توجه لأقرب قسم طوارئ فوراً.',
    `اعتماد وتوقيع الطبيب: ${approvedBy} بتاريخ ${visitDate}`,
  ].join('\n');

  const en: StructuredDischargeSections = {
    patientAndVisitInfo: visitInfoEnLines.join('\n'),
    diagnosisAndClinicalSummary: diagnosisEn,
    medicationsAndPrescription: medsEn,
    allergiesAndMedicationSafety: allergySections.en,
    homeCareInstructions: homeCareEn,
    warningSignsEmergency: emergencyEn,
    warningSignsContactDoctor: contactDoctorEn,
    warningSignsFormatted: warningSignsFormattedEn,
    followUpPlan: followUpInstructionsEn,
    investigationsAndPendingResults: invSections.en,
    patientSpecificInstructions: patientSpecificEn,
    patientEducation: patientEducationEn,
    physicianAndClinicContact: contactEn,
  };

  const ar: StructuredDischargeSections = {
    patientAndVisitInfo: visitInfoArLines.join('\n'),
    diagnosisAndClinicalSummary: diagnosisAr,
    medicationsAndPrescription: medsAr,
    allergiesAndMedicationSafety: allergySections.ar,
    homeCareInstructions: homeCareAr,
    warningSignsEmergency: emergencyAr,
    warningSignsContactDoctor: contactDoctorAr,
    warningSignsFormatted: warningSignsFormattedAr,
    followUpPlan: followUpInstructionsAr,
    investigationsAndPendingResults: invSections.ar,
    patientSpecificInstructions: patientSpecificAr,
    patientEducation: patientEducationAr,
    physicianAndClinicContact: contactAr,
  };

  return {
    en,
    ar,
    warningSignsEn: [...emergencyEn, ...contactDoctorEn],
    warningSignsAr: [...emergencyAr, ...contactDoctorAr],
    followUpInstructionsEn,
    followUpInstructionsAr,
  };
}
