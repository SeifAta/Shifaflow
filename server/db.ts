import fs from 'fs';
import path from 'path';
import type {
  ClinicDatabaseState,
  ExamSystemKey,
  PatientSnapshot,
} from '../src/types/clinical.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'shifaflow-db.json');

export const DEFAULT_GOOGLE_FORM_PREFILLED_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSe_V2t3oDOroDruY1voeswTOGs3ktmcNpTO0YwUDrtkyW35Wg/viewform?usp=pp_url&entry.2040458171=d&entry.1100514088=d&entry.197190429=dd&entry.1031908566=d&entry.588327543=d&entry.1637068369=d&entry.1682431181=d&entry.1119199239=d&entry.504758808=d&entry.396377875=d&entry.1579582191=d&entry.1503121597=d';

export const EXAM_SYSTEM_KEYS: ExamSystemKey[] = [
  'general',
  'mental_status',
  'cardiovascular',
  'respiratory',
  'abdominal',
  'neurological',
  'musculoskeletal',
  'skin_peripheral',
  'other',
];

export function createEmptyDatabase(): ClinicDatabaseState {
  return {
    users: [
      {
        id: 'usr_dr_karim',
        name: 'Dr. Karim Mansour, MD',
        nameAr: 'د. كريم منصور - استشاري الباطنة',
        role: 'physician',
        specialty: 'General Internal Medicine',
        specialtyAr: 'الطب الباطني العام',
        licenseNo: 'EG-MED-44812',
      },
      {
        id: 'usr_nurse_mona',
        name: 'Mona El-Gamal, RN',
        nameAr: 'منى الجمل - تمريض الفرز',
        role: 'nurse',
        specialty: 'Outpatient Triage & Follow-up',
        specialtyAr: 'تمريض العيادات الخارجية والمتابعة',
        licenseNo: 'EG-RN-19304',
      },
    ],
    patients: [],
    allergies: [],
    medications: [],
    encounters: [],
    clinicalNotes: [],
    examinationFindings: [],
    investigations: [],
    followUps: [],
    notifications: [],
    dischargeDocuments: [],
    consentRecords: [],
    clinicSettings: {
      googleFormPrefilledUrl: DEFAULT_GOOGLE_FORM_PREFILLED_URL,
    },
  };
}

export function createSeedDatabase(): ClinicDatabaseState {
  const now = new Date();
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * 3600000).toISOString();

  return {
    users: [
      {
        id: 'usr_dr_karim',
        name: 'Dr. Karim Mansour, MD',
        nameAr: 'د. كريم منصور - استشاري الباطنة',
        role: 'physician',
        specialty: 'General Internal Medicine',
        specialtyAr: 'الطب الباطني العام',
        licenseNo: 'EG-MED-44812',
      },
      {
        id: 'usr_nurse_mona',
        name: 'Mona El-Gamal, RN',
        nameAr: 'منى الجمل - تمريض الفرز',
        role: 'nurse',
        specialty: 'Outpatient Triage & Follow-up',
        specialtyAr: 'تمريض العيادات الخارجية والمتابعة',
        licenseNo: 'EG-RN-19304',
      },
    ],
    patients: [
      {
        id: 'pat_khaled_khamis',
        mrn: 'MRN-2026-0104',
        fullName: 'Khaled Khamis',
        fullNameAr: 'خالد خميس',
        age: 52,
        sex: 'male',
        phone: '+20 100 555 0194',
        email: 'khaled.khamis.demo@shifaflow.example',
        preferredLanguage: 'ar',
        contactPreference: 'whatsapp',
        pastMedicalHistory: [
          'Type 2 Diabetes Mellitus (diagnosed 2019)',
          'Essential Hypertension (diagnosed 2018)',
          'Mild Dyslipidemia',
        ],
        pastMedicalHistoryAr: [
          'السكري من النوع الثاني (منذ ٢٠١٩)',
          'ارتفاع ضغط الدم الأساسي (منذ ٢٠١٨)',
          'ارتفاع طفيف بدهون الدم',
        ],
        createdAt: daysAgo(365),
      },
      {
        id: 'pat_nadia_mansour',
        mrn: 'MRN-2026-0108',
        fullName: 'Nadia Mansour',
        fullNameAr: 'نادية منصور',
        age: 44,
        sex: 'female',
        phone: '+20 101 555 0241',
        email: 'nadia.mansour.demo@shifaflow.example',
        preferredLanguage: 'ar',
        contactPreference: 'whatsapp',
        pastMedicalHistory: [
          'Mild Persistent Bronchial Asthma',
          'Allergic Rhinitis',
        ],
        pastMedicalHistoryAr: [
          'ربو شعبي خفيف مستمر',
          'حساسية الأنف المزمنة',
        ],
        createdAt: daysAgo(240),
      },
      {
        id: 'pat_tarek_elsayed',
        mrn: 'MRN-2026-0112',
        fullName: 'Tarek El-Sayed',
        fullNameAr: 'طارق السيد',
        age: 61,
        sex: 'male',
        phone: '+20 122 555 0872',
        email: 'tarek.elsayed.demo@shifaflow.example',
        preferredLanguage: 'en',
        contactPreference: 'email',
        pastMedicalHistory: [
          'Gastroesophageal Reflux Disease (GERD)',
          'Hypertension',
        ],
        pastMedicalHistoryAr: [
          'ارتجاع المريء المعدي',
          'ارتفاع ضغط الدم',
        ],
        createdAt: daysAgo(180),
      },
      {
        id: 'pat_salma_ibrahim',
        mrn: 'MRN-2026-0119',
        fullName: 'Salma Ibrahim',
        fullNameAr: 'سلمى إبراهيم',
        age: 36,
        sex: 'female',
        phone: '+20 111 555 0365',
        email: 'salma.ibrahim.demo@shifaflow.example',
        preferredLanguage: 'ar',
        contactPreference: 'sms',
        pastMedicalHistory: [
          'History of Iron-Deficiency Anemia',
          'Episodic Migraine without Aura',
        ],
        pastMedicalHistoryAr: [
          'تاريخ أنيميا نقص الحديد',
          'صداع نصفي متقطع بدون أورة',
        ],
        createdAt: daysAgo(95),
      },
    ],
    allergies: [
      {
        id: 'alg_khaled_penicillin',
        patientId: 'pat_khaled_khamis',
        substance: 'Penicillin',
        substanceAr: 'البنسلين (Penicillin)',
        reaction: 'Generalized urticaria and facial swelling (2021)',
        reactionAr: 'طفح جلدي معمم وتورم بالوجه (٢٠٢١)',
        severity: 'severe',
        source: 'Previous Outpatient Record · Dr. Karim Mansour',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(190),
      },
      {
        id: 'alg_nadia_aspirin',
        patientId: 'pat_nadia_mansour',
        substance: 'Aspirin / NSAIDs',
        substanceAr: 'الأسبرين ومضادات الالتهاب غير الستيرويدية',
        reaction: 'Bronchospasm exacerbation',
        reactionAr: 'ضيق شعب هوائية حاد',
        severity: 'moderate',
        source: 'Pulmonary Clinic History',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(200),
      },
    ],
    medications: [
      {
        id: 'med_khaled_metformin',
        patientId: 'pat_khaled_khamis',
        encounterId: 'enc_khaled_prev',
        name: 'Metformin XR',
        dose: '1000 mg',
        route: 'Oral',
        frequency: 'Once daily with evening meal',
        duration: 'Ongoing chronic therapy',
        instructions: 'Take after dinner to minimize GI upset',
        instructionsAr: 'يؤخذ بعد وجبة العشاء لتقليل اضطراب المعدة',
        isCurrentHomeMed: true,
        allergyConflict: null,
        source: 'Previous Encounter (enc_khaled_prev)',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(98),
        approvedAt: daysAgo(98),
      },
      {
        id: 'med_khaled_ramipril',
        patientId: 'pat_khaled_khamis',
        encounterId: 'enc_khaled_prev',
        name: 'Ramipril',
        dose: '5 mg',
        route: 'Oral',
        frequency: 'Once daily in the morning',
        duration: 'Ongoing chronic therapy',
        instructions: 'Monitor home blood pressure twice weekly',
        instructionsAr: 'متابعة قياس ضغط الدم بالمنزل مرتين أسبوعياً',
        isCurrentHomeMed: true,
        allergyConflict: null,
        source: 'Previous Encounter (enc_khaled_prev)',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(98),
        approvedAt: daysAgo(98),
      },
      {
        id: 'med_khaled_atorvastatin',
        patientId: 'pat_khaled_khamis',
        encounterId: 'enc_khaled_prev',
        name: 'Atorvastatin',
        dose: '20 mg',
        route: 'Oral',
        frequency: 'Once nightly',
        duration: 'Ongoing chronic therapy',
        instructions: 'Take at bedtime',
        instructionsAr: 'قرص واحد قبل النوم',
        isCurrentHomeMed: true,
        allergyConflict: null,
        source: 'Previous Encounter (enc_khaled_prev)',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(98),
        approvedAt: daysAgo(98),
      },
      {
        id: 'med_nadia_budesonide',
        patientId: 'pat_nadia_mansour',
        encounterId: 'enc_nadia_current',
        name: 'Budesonide / Formoterol Inhaler',
        dose: '160/4.5 mcg',
        route: 'Inhalation',
        frequency: '1 puff twice daily',
        duration: '30 days',
        instructions: 'Rinse mouth after inhalation',
        instructionsAr: 'المضمضة بالماء بعد الاستنشاق',
        isCurrentHomeMed: true,
        allergyConflict: null,
        source: 'Clinician record',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(20),
        approvedAt: daysAgo(20),
      },
      {
        id: 'med_tarek_omeprazole',
        patientId: 'pat_tarek_elsayed',
        encounterId: 'enc_tarek_current',
        name: 'Omeprazole',
        dose: '20 mg',
        route: 'Oral',
        frequency: 'Once daily 30 min before breakfast',
        duration: '28 days',
        instructions: 'Avoid late-night heavy meals',
        instructionsAr: 'تجنب الوجبات الثقيلة قبل النوم',
        isCurrentHomeMed: false,
        allergyConflict: null,
        source: 'Clinician prescription',
        verificationStatus: 'clinician_verified',
        recordedAt: daysAgo(4),
        approvedAt: daysAgo(4),
      },
    ],
    encounters: [
      {
        id: 'enc_khaled_prev',
        patientId: 'pat_khaled_khamis',
        clinicianId: 'usr_dr_karim',
        visitType: 'follow_up',
        encounterDate: daysAgo(98),
        status: 'finalized',
        chiefComplaintPatient: 'Routine quarterly diabetes and blood pressure review',
        chiefComplaintPatientAr: 'متابعة دورية للسكري وضغط الدم',
        vitals: {
          bp: '134/82',
          hr: 76,
          tempC: 36.7,
          spo2: 98,
          bmi: 28.4,
          randomGlucoseMgDl: 158,
        },
        redFlagResponses: {
          chestPainWithSweatingOrDyspnea: 'no',
          strokeSignsFacialDroopWeaknessSpeech: 'no',
          severeBreathingDifficultyOrCyanosis: 'no',
          alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'no',
          severeHyperglycemiaVomitingConfusion: 'no',
        },
        triage: {
          urgency: 'standard',
          triggeredFlags: [],
          triggeredFlagsAr: [],
          unansweredCount: 0,
          disclaimer: 'Preliminary screening negative at prior visit.',
          disclaimerAr: 'لم تظهر علامات خطر بالزيارة السابقة.',
          evaluatedAt: daysAgo(98),
        },
        finalizedAt: daysAgo(98),
        finalizedBy: 'Dr. Karim Mansour, MD',
      },
      {
        id: 'enc_khaled_current',
        patientId: 'pat_khaled_khamis',
        clinicianId: 'usr_dr_karim',
        visitType: 'follow_up',
        encounterDate: hoursAgo(2),
        status: 'in_progress',
        chiefComplaintPatient:
          'Persistent fatigue, increased thirst (polydipsia), and frequent urination (polyuria) over 2-3 weeks',
        chiefComplaintPatientAr:
          'إرهاق مستمر وعطش شديد وكثرة التبول منذ حوالي أسبوعين إلى ثلاثة أسابيع',
        intakeVoiceOrText:
          'بقالي حوالي أسبوعين أو تلاتة حاسس بتعب وإرهاق مستمر، وبشرب مية كتير جداً وبصحى بالليل أكتر من ٣ مرات للتبول. باخد الجلوكوفاج تقريباً ٥٠٠ أو ١٠٠٠ مش متأكد بس أحياناً بنسى الجرعة. وعندي حساسية من البنسلين.',
        vitals: {
          bp: '146/88',
          hr: 84,
          tempC: 36.8,
          spo2: 98,
          bmi: 28.9,
          randomGlucoseMgDl: 248,
        },
        redFlagResponses: {
          chestPainWithSweatingOrDyspnea: 'no',
          strokeSignsFacialDroopWeaknessSpeech: 'no',
          severeBreathingDifficultyOrCyanosis: 'no',
          alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'no',
          severeHyperglycemiaVomitingConfusion: 'no',
        },
        triage: {
          urgency: 'standard',
          triggeredFlags: [],
          triggeredFlagsAr: [],
          unansweredCount: 0,
          disclaimer:
            'Preliminary screening did not trigger listed red flags. Note: A negative screen never proves an emergency is absent; clinician evaluation remains required.',
          disclaimerAr:
            'لم يظهر الفحص المبدئي علامات خطر مسجلة. تنبيه: النتيجة السلبية لا تنفي وجود حالة طارئة وتبقى مراجعة الطبيب ضرورية.',
          evaluatedAt: hoursAgo(2),
        },
      },
      {
        id: 'enc_nadia_current',
        patientId: 'pat_nadia_mansour',
        clinicianId: 'usr_dr_karim',
        visitType: 'urgent_walkin',
        encounterDate: hoursAgo(5),
        status: 'ready_for_review',
        chiefComplaintPatient: 'Dry cough and nocturnal wheezing for 5 days',
        chiefComplaintPatientAr: 'كحة جافة وصفير بالصدر ليلاً منذ ٥ أيام',
        vitals: {
          bp: '118/74',
          hr: 92,
          tempC: 37.3,
          spo2: 96,
        },
        redFlagResponses: {
          chestPainWithSweatingOrDyspnea: 'no',
          strokeSignsFacialDroopWeaknessSpeech: 'no',
          severeBreathingDifficultyOrCyanosis: 'no',
          alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'no',
          severeHyperglycemiaVomitingConfusion: 'no',
        },
        triage: {
          urgency: 'standard',
          triggeredFlags: [],
          triggeredFlagsAr: [],
          unansweredCount: 0,
          disclaimer: 'Preliminary screening negative; physician assessment in progress.',
          disclaimerAr: 'الفحص المبدئي سلبي؛ قيد مراجعة الطبيب.',
          evaluatedAt: hoursAgo(5),
        },
      },
      {
        id: 'enc_tarek_current',
        patientId: 'pat_tarek_elsayed',
        clinicianId: 'usr_dr_karim',
        visitType: 'follow_up',
        encounterDate: daysAgo(4),
        status: 'finalized',
        chiefComplaintPatient: 'Post-prandial epigastric burning improving on PPI',
        chiefComplaintPatientAr: 'حرقان بالمعدة بعد الأكل يتحسن مع العلاج',
        vitals: {
          bp: '132/80',
          hr: 74,
          tempC: 36.6,
          spo2: 98,
        },
        redFlagResponses: {
          chestPainWithSweatingOrDyspnea: 'no',
          strokeSignsFacialDroopWeaknessSpeech: 'no',
          severeBreathingDifficultyOrCyanosis: 'no',
          alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'no',
          severeHyperglycemiaVomitingConfusion: 'no',
        },
        triage: {
          urgency: 'standard',
          triggeredFlags: [],
          triggeredFlagsAr: [],
          unansweredCount: 0,
          disclaimer: 'Standard outpatient presentation.',
          disclaimerAr: 'حالة عيادة خارجية مستقرة.',
          evaluatedAt: daysAgo(4),
        },
        finalizedAt: daysAgo(4),
        finalizedBy: 'Dr. Karim Mansour, MD',
      },
      {
        id: 'enc_salma_current',
        patientId: 'pat_salma_ibrahim',
        clinicianId: 'usr_dr_karim',
        visitType: 'new',
        encounterDate: daysAgo(2),
        status: 'finalized',
        chiefComplaintPatient: 'Fatigue and mild dizziness on standing',
        chiefComplaintPatientAr: 'إرهاق ودوخة خفيفة عند الوقوف',
        vitals: {
          bp: '108/68',
          hr: 88,
          tempC: 36.8,
          spo2: 99,
        },
        redFlagResponses: {
          chestPainWithSweatingOrDyspnea: 'no',
          strokeSignsFacialDroopWeaknessSpeech: 'no',
          severeBreathingDifficultyOrCyanosis: 'no',
          alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'no',
          severeHyperglycemiaVomitingConfusion: 'no',
        },
        triage: {
          urgency: 'standard',
          triggeredFlags: [],
          triggeredFlagsAr: [],
          unansweredCount: 0,
          disclaimer: 'Standard outpatient presentation.',
          disclaimerAr: 'حالة عيادة خارجية مستقرة.',
          evaluatedAt: daysAgo(2),
        },
        finalizedAt: daysAgo(2),
        finalizedBy: 'Dr. Karim Mansour, MD',
      },
    ],
    clinicalNotes: [
      {
        id: 'note_khaled_prev',
        encounterId: 'enc_khaled_prev',
        patientId: 'pat_khaled_khamis',
        chiefComplaint: 'Quarterly Type 2 Diabetes & Hypertension follow-up',
        chiefComplaintAr: 'متابعة السكري وضغط الدم الدورية',
        historyOfPresentingIllness:
          'Patient reported good medication adherence with mild morning fatigue. Home BP averaged 132/80 mmHg.',
        associatedSymptoms: ['Occasional mild fatigue'],
        relevantMedicalHistory: ['Type 2 Diabetes (2019)', 'Hypertension (2018)'],
        medicationsAndAllergiesSummary: 'Metformin XR 1000 mg OD, Ramipril 5 mg OD, Atorvastatin 20 mg ON. Allergy: Penicillin (urticaria/facial swelling).',
        assessmentDraft: 'Suboptimal glycemic control (HbA1c 7.4%), controlled BP.',
        planDraft: 'Continue current regimen; dietary counseling; repeat HbA1c & renal panel in 3 months.',
        uncertainFlags: [],
        verificationStatus: 'clinician_verified',
        source: 'physician_entry',
        updatedAt: daysAgo(98),
        approvedBy: 'Dr. Karim Mansour, MD',
        approvedAt: daysAgo(98),
      },
    ],
    examinationFindings: EXAM_SYSTEM_KEYS.map((key) => ({
      id: `exam_khaled_cur_${key}`,
      encounterId: 'enc_khaled_current',
      systemKey: key,
      status: 'not_assessed' as const,
      notes: '',
      verificationStatus: 'clinician_verified' as const,
      updatedAt: hoursAgo(2),
    })),
    investigations: [
      {
        id: 'inv_khaled_prev_labs',
        encounterId: 'enc_khaled_prev',
        patientId: 'pat_khaled_khamis',
        category: 'laboratory',
        title: 'Glycemic & Renal Function Panel (Baseline)',
        titleAr: 'تحليل السكر التراكمي ووظائف الكلى (مرجعي)',
        orderedOrUploaded: 'uploaded',
        labSource: 'Cairo Diagnostics Central Lab',
        reportDate: daysAgo(98).slice(0, 10),
        rawExtractedText:
          'HbA1c: 7.4% (Ref <6.5%) | Fasting Glucose: 146 mg/dL | Serum Creatinine: 0.98 mg/dL | eGFR: 86 mL/min/1.73m2 | Potassium: 4.3 mmol/L',
        extractedValues: [
          {
            id: 'val_prev_hba1c',
            testName: 'HbA1c',
            value: '7.4',
            unit: '%',
            referenceRange: '4.0 - 5.6',
            flag: 'high',
            sourceExcerpt: 'HbA1c: 7.4% (HPLC method)',
            verificationStatus: 'clinician_verified',
          },
          {
            id: 'val_prev_cr',
            testName: 'Serum Creatinine',
            value: '0.98',
            unit: 'mg/dL',
            referenceRange: '0.70 - 1.30',
            flag: 'normal',
            sourceExcerpt: 'Creatinine: 0.98 mg/dL',
            verificationStatus: 'clinician_verified',
          },
          {
            id: 'val_prev_egfr',
            testName: 'eGFR (CKD-EPI)',
            value: '86',
            unit: 'mL/min/1.73m2',
            referenceRange: '>= 60',
            flag: 'normal',
            sourceExcerpt: 'eGFR: 86 mL/min/1.73m2',
            verificationStatus: 'clinician_verified',
          },
          {
            id: 'val_prev_k',
            testName: 'Serum Potassium',
            value: '4.3',
            unit: 'mmol/L',
            referenceRange: '3.5 - 5.1',
            flag: 'normal',
            sourceExcerpt: 'Potassium (K+): 4.3 mmol/L',
            verificationStatus: 'clinician_verified',
          },
        ],
        verificationStatus: 'clinician_verified',
        fileName: 'khaled_khamis_baseline_labs_3m_ago.pdf',
        createdAt: daysAgo(98),
      },
    ],
    followUps: [
      {
        id: 'fu_tarek_1',
        encounterId: 'enc_tarek_current',
        patientId: 'pat_tarek_elsayed',
        scheduledForHours: 48,
        status: 'completed',
        symptomTrajectory: 'improved',
        followedInstructions: 'yes',
        sideEffects: 'None reported',
        newSymptoms: 'None',
        emergencySymptomsReported: false,
        submittedAt: daysAgo(2),
        verificationStatus: 'patient_reported',
      },
      {
        id: 'fu_salma_1',
        encounterId: 'enc_salma_current',
        patientId: 'pat_salma_ibrahim',
        scheduledForHours: 48,
        status: 'pending',
        verificationStatus: 'patient_reported',
      },
    ],
    notifications: [
      {
        id: 'notif_seed_1',
        patientId: 'pat_khaled_khamis',
        encounterId: 'enc_khaled_current',
        severity: 'warning',
        title: 'Elevated Random Glucose & Penicillin Allergy Flag',
        titleAr: 'تنبيه: ارتفاع سكر عشوائي وحساسية بنسلين مسجلة',
        message:
          'Khaled Khamis (MRN-2026-0104) checked in with random glucose 248 mg/dL, persistent fatigue/polydipsia, and documented severe Penicillin allergy.',
        messageAr:
          'خالد خميس حضر بشكوى إرهاق وعطش شديد وسكر عشوائي ٢٤٨ مجم/ديسيلتر مع حساسية شديدة للبنسلين.',
        read: false,
        createdAt: hoursAgo(2),
      },
      {
        id: 'notif_seed_2',
        patientId: 'pat_nadia_mansour',
        encounterId: 'enc_nadia_current',
        severity: 'info',
        title: 'Encounter Ready for Physician Review',
        titleAr: 'كشف جاهز لمراجعة الطبيب',
        message: 'Nadia Mansour asthma exacerbation review is awaiting final clinician sign-off.',
        messageAr: 'حالة نادية منصور بانتظار المراجعة والاعتماد النهائي.',
        read: false,
        createdAt: hoursAgo(4),
      },
    ],
    dischargeDocuments: [
      {
        id: 'dis_tarek_1',
        encounterId: 'enc_tarek_current',
        patientId: 'pat_tarek_elsayed',
        patientName: 'Tarek El-Sayed',
        patientNameAr: 'طارق السيد',
        visitDate: daysAgo(4).slice(0, 10),
        summaryEn:
          'Evaluated for mild acid reflux (GERD) without alarm features. Continue Omeprazole 20 mg before breakfast for 4 weeks.',
        summaryAr:
          'تم تقييم ارتجاع المريء البسيط دون علامات خطر. يُنصح بالاستمرار على أوميبرازول ٢٠ مجم قبل الإفطار لمدة ٤ أسابيع.',
        medicationSchedule: [
          {
            name: 'Omeprazole',
            dose: '20 mg',
            frequency: 'Once daily 30 min before breakfast',
            duration: '28 days',
            instructions: 'Take with a full glass of water',
          },
        ],
        warningSignsEn: [
          'Difficulty swallowing or food sticking in the throat',
          'Black/tarry stools or vomiting blood',
          'Chest pain radiating to arm/jaw or shortness of breath',
        ],
        warningSignsAr: [
          'صعوبة في البلع',
          'تغير لون البراز للأسود أو قيء دموي',
          'ألم بالصدر أو ضيق بالتنفس',
        ],
        followUpDate: new Date(now.getTime() + 24 * 86400000).toISOString().slice(0, 10),
        followUpInstructionsEn: 'Return in 4 weeks if heartburn persists.',
        followUpInstructionsAr: 'المتابعة بعد ٤ أسابيع إذا استمرت الأعراض.',
        clinicContact: '+20 2 2555 0100 · ShifaFlow Internal Medicine Clinic',
        anatomyIllustration: 'gastrointestinal',
        approvedByPhysician: 'Dr. Karim Mansour, MD',
        approvedAt: daysAgo(4),
        dispatchedChannels: ['portal', 'email'],
      },
    ],
    consentRecords: [
      {
        id: 'con_khaled_cur',
        patientId: 'pat_khaled_khamis',
        encounterId: 'enc_khaled_current',
        consentDataCollection: true,
        consentAudioRecording: true,
        consentedAt: hoursAgo(2),
        language: 'ar',
      },
    ],
    clinicSettings: {
      googleFormPrefilledUrl: DEFAULT_GOOGLE_FORM_PREFILLED_URL,
    },
  };
}

class LocalClinicStore {
  private state: ClinicDatabaseState;

  constructor() {
    this.state = this.load();
  }

  private load(): ClinicDatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as ClinicDatabaseState;
        if (parsed && Array.isArray(parsed.patients) && Array.isArray(parsed.encounters)) {
          return {
            ...parsed,
            clinicSettings: {
              googleFormPrefilledUrl:
                parsed.clinicSettings?.googleFormPrefilledUrl ||
                DEFAULT_GOOGLE_FORM_PREFILLED_URL,
            },
          };
        }
      }
    } catch {
      // Fall back to clean empty clinic database
    }
    const empty = createEmptyDatabase();
    this.save(empty);
    return empty;
  }

  private save(nextState: ClinicDatabaseState): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(nextState, null, 2), 'utf-8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  getState(): ClinicDatabaseState {
    return this.state;
  }

  update(mutator: (draft: ClinicDatabaseState) => void): ClinicDatabaseState {
    mutator(this.state);
    this.save(this.state);
    return this.state;
  }

  resetDemo(): ClinicDatabaseState {
    this.state = createSeedDatabase();
    this.save(this.state);
    return this.state;
  }

  clearDemo(): ClinicDatabaseState {
    this.state = createEmptyDatabase();
    this.save(this.state);
    return this.state;
  }

  getPatientSnapshot(patientId: string): PatientSnapshot | null {
    const patient = this.state.patients.find((p) => p.id === patientId);
    if (!patient) return null;

    const allergies = this.state.allergies.filter((a) => a.patientId === patientId);
    const activeMedications = this.state.medications.filter(
      (m) => m.patientId === patientId
    );
    const pastEncounters = this.state.encounters
      .filter((e) => e.patientId === patientId)
      .sort(
        (a, b) =>
          new Date(b.encounterDate).getTime() - new Date(a.encounterDate).getTime()
      );
    const previousInvestigations = this.state.investigations
      .filter((i) => i.patientId === patientId)
      .sort(
        (a, b) =>
          new Date(b.reportDate).getTime() - new Date(a.reportDate).getTime()
      );
    const pendingFollowUps = this.state.followUps.filter(
      (f) => f.patientId === patientId
    );

    // Structured date-stamped snapshot (never unverified raw chat)
    const structuredSummaryPoints: PatientSnapshot['structuredSummaryPoints'] = [];

    for (const dx of patient.pastMedicalHistory) {
      structuredSummaryPoints.push({
        label: 'Chronic Condition',
        labelAr: 'حالة مزمنة مسجلة',
        detail: dx,
        date: patient.createdAt.slice(0, 10),
        verificationStatus: 'clinician_verified',
      });
    }

    for (const alg of allergies) {
      structuredSummaryPoints.push({
        label: 'Documented Allergy',
        labelAr: 'حساسية دوائية مسجلة',
        detail: `${alg.substance} (${alg.severity}) — ${alg.reaction}`,
        date: alg.recordedAt.slice(0, 10),
        verificationStatus: alg.verificationStatus,
      });
    }

    const latestFinalized = pastEncounters.find((e) => e.status === 'finalized');
    if (latestFinalized) {
      const note = this.state.clinicalNotes.find(
        (n) => n.encounterId === latestFinalized.id
      );
      structuredSummaryPoints.push({
        label: 'Last Completed Visit',
        labelAr: 'آخر زيارة مكتملة',
        detail: note
          ? `${note.chiefComplaint} — ${note.assessmentDraft}`
          : latestFinalized.chiefComplaintPatient,
        date: latestFinalized.encounterDate.slice(0, 10),
        verificationStatus: note?.verificationStatus ?? 'clinician_verified',
      });
    }

    if (previousInvestigations.length > 0) {
      const inv = previousInvestigations[0];
      const vals = inv.extractedValues
        .slice(0, 4)
        .map((v) => `${v.testName}: ${v.value} ${v.unit}`)
        .join(' · ');
      structuredSummaryPoints.push({
        label: 'Latest Lab / Investigation',
        labelAr: 'أحدث نتائج الفحوصات',
        detail: `${inv.title} (${inv.labSource}): ${vals}`,
        date: inv.reportDate,
        verificationStatus: inv.verificationStatus,
      });
    }

    for (const fu of pendingFollowUps) {
      if (fu.status !== 'pending') {
        structuredSummaryPoints.push({
          label: 'Recent Follow-up Check-in',
          labelAr: 'متابعة ما بعد الزيارة',
          detail: `Symptoms ${fu.symptomTrajectory ?? 'reported'}${fu.newSymptoms ? ` · New: ${fu.newSymptoms}` : ''}`,
          date: (fu.submittedAt ?? new Date().toISOString()).slice(0, 10),
          verificationStatus: fu.verificationStatus,
        });
      }
    }

    return {
      patient,
      allergies,
      activeMedications,
      pastEncounters,
      previousInvestigations,
      pendingFollowUps,
      snapshotGeneratedAt: new Date().toISOString(),
      structuredSummaryPoints,
    };
  }
}

export const db = new LocalClinicStore();
