import type { ExamSystemKey, Language, TriageUrgency, VerificationStatus } from '../types/clinical';

export const STATUS_LABELS: Record<
  VerificationStatus,
  { en: string; ar: string }
> = {
  patient_reported: {
    en: 'Patient-reported',
    ar: 'مُبلّغ من المريض',
  },
  ai_drafted: {
    en: 'AI-drafted · Unverified',
    ar: 'مسودة ذكاء اصطناعي · قيد المراجعة',
  },
  clinician_verified: {
    en: 'Clinician-verified',
    ar: 'معتمد من الطبيب',
  },
};

export const TRIAGE_LABELS: Record<
  TriageUrgency,
  { en: string; ar: string }
> = {
  emergency: {
    en: 'Urgent Red-Flag Alert',
    ar: 'تنبيه طوارئ — علامات خطر',
  },
  urgent: {
    en: 'Priority Review',
    ar: 'مراجعة ذات أولوية',
  },
  standard: {
    en: 'Standard Screening',
    ar: 'فحص مبدئي اعتيادي',
  },
  incomplete: {
    en: 'Incomplete Screen',
    ar: 'فحص غير مكتمل',
  },
};

export const PATIENT_TRIAGE_LABELS: Record<
  TriageUrgency,
  { en: string; ar: string }
> = {
  emergency: {
    en: 'Urgent Care Needed Right Away',
    ar: 'محتاج رعاية طوارئ فوراً',
  },
  urgent: {
    en: 'Priority Doctor Review',
    ar: 'مراجعة سريعة مع الدكتور',
  },
  standard: {
    en: 'Ready for Your Clinic Visit',
    ar: 'تمام — بياناتك وصلت للعيادة',
  },
  incomplete: {
    en: 'A Few Questions Left for Your Doctor',
    ar: 'في أسئلة لسه الدكتور هيراجعها معاك',
  },
};

export const EXAM_SYSTEM_LABELS: Record<
  ExamSystemKey,
  { en: string; ar: string }
> = {
  general: { en: 'General Examination', ar: 'الفحص العام' },
  mental_status: {
    en: 'Mental Status & General Appearance',
    ar: 'الحالة الذهنية والمظهر العام',
  },
  cardiovascular: {
    en: 'Cardiovascular Examination',
    ar: 'فحص القلب والأوعية الدموية',
  },
  respiratory: { en: 'Respiratory Examination', ar: 'فحص الجهاز التنفسي' },
  abdominal: { en: 'Abdominal Examination', ar: 'فحص البطن' },
  neurological: {
    en: 'Neurological Screening',
    ar: 'الفحص العصبي المبدئي',
  },
  musculoskeletal: {
    en: 'Musculoskeletal Examination',
    ar: 'فحص الجهاز العضلي الهيكلي',
  },
  skin_peripheral: {
    en: 'Skin & Peripheral Examination',
    ar: 'فحص الجلد والأطراف',
  },
  other: { en: 'Other Findings', ar: 'ملاحظات سريرية أخرى' },
};

export const UI_TEXT = {
  appName: 'ShifaFlow AI',
  prototypeBanner: {
    en: 'Clinical decision support platform · AI assists clinicians and never replaces medical judgment · Protected under Egypt PDPL Law No. 151/2020',
    ar: 'منصة مساعدة طبية ذكية · الذكاء الاصطناعي بيساعد الدكتور ومش بديل عن الكشف الطبي · خصوصية بياناتك محمية حسب القانون المصري ١٥١ لسنة ٢٠٢٠',
  },
  portals: {
    clinician: { en: 'Clinician Workspace', ar: 'بوابة الدكتور والعيادة' },
    patient: { en: 'Patient Companion Portal', ar: 'بوابة المريض' },
  },
  nav: {
    overview: { en: 'Overview', ar: 'نظرة عامة' },
    patients: { en: 'Patients', ar: 'المرضى' },
    encounters: { en: 'Appointments / Encounters', ar: 'المواعيد والزيارات' },
    workspace: { en: 'Clinical Workspace', ar: 'مساحة الكشف السريري' },
    investigations: { en: 'Investigations', ar: 'التحاليل والفحوصات' },
    followup: { en: 'Follow-up', ar: 'المتابعة (٤٨ ساعة)' },
    analytics: { en: 'Analytics', ar: 'التحليلات' },
    settings: { en: 'Settings', ar: 'الإعدادات' },
  },
  tabs: {
    lookup: { en: '1. Lookup & Snapshot', ar: '١. ملف المريض والملخص' },
    scribe: { en: '2. Ambient AI Scribe', ar: '٢. التوثيق الصوتي الذكي' },
    exam: { en: '3. Physical Exam', ar: '٣. الفحص الإكلينيكي' },
    investigations: { en: '4. Investigations & Labs', ar: '٤. الفحوصات والتقارير' },
    treatment: { en: '5. Treatment & Co-Pilot', ar: '٥. الخطة العلاجية والمساعد' },
    review: { en: '6. Review, Sign & Dispatch', ar: '٦. المراجعة والاعتماد والإرسال' },
  },
  common: {
    searchPlaceholder: {
      en: 'Search patient by name or MRN...',
      ar: 'ابحث باسم المريض أو الرقم الطبي...',
    },
    notifications: { en: 'Alerts & Notifications', ar: 'التنبيهات السريرية' },
    resetDemo: { en: 'Reset Demo Data', ar: 'إعادة ضبط البيانات التجريبية' },
    patientLink: { en: 'Patient QR / Link', ar: 'رابط / QR للمريض' },
  },
};

export function t(
  obj: { en: string; ar: string },
  lang: Language
): string {
  return lang === 'ar' ? obj.ar : obj.en;
}
