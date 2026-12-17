export interface QuickItem {
  en: string;
  ar: string;
}

export interface ComplaintRecommendations {
  matchedComplaint: boolean;
  symptoms: QuickItem[];
  meds: QuickItem[];
  allergies: QuickItem[];
  conditions: QuickItem[];
}

interface SymptomCluster {
  id: string;
  keywords: string[];
  symptoms: QuickItem[];
  meds: QuickItem[];
  allergies: QuickItem[];
  conditions: QuickItem[];
}

const DEFAULT_SYMPTOMS: QuickItem[] = [
  { en: 'Fatigue / tiredness', ar: 'تعب وإرهاق' },
  { en: 'Fever', ar: 'سخونية' },
  { en: 'Cough', ar: 'كحة' },
  { en: 'Headache', ar: 'صداع' },
  { en: 'Dizziness', ar: 'دوخة' },
  { en: 'Stomach pain', ar: 'وجع في البطن' },
  { en: 'Very thirsty', ar: 'عطش شديد' },
  { en: 'Shortness of breath', ar: 'نهجان أو كتمة نفس' },
  { en: 'Joint or body aches', ar: 'وجع جسم أو مفاصل' },
];

const DEFAULT_MEDS: QuickItem[] = [
  { en: 'Glucophage (Metformin)', ar: 'جلوكوفاج (للسكر)' },
  { en: 'Blood pressure pill', ar: 'دواء ضغط' },
  { en: 'Painkiller / Paracetamol', ar: 'مسكن / بنادول' },
  { en: 'Inhaler', ar: 'بخاخة صدر' },
];

const DEFAULT_ALLERGIES: QuickItem[] = [
  { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
  { en: 'Sulfa', ar: 'سلفا' },
  { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
];

const DEFAULT_CONDITIONS: QuickItem[] = [
  { en: 'Diabetes', ar: 'السكر' },
  { en: 'High blood pressure', ar: 'الضغط العالي' },
  { en: 'Asthma / Chest allergy', ar: 'ربو / حساسية صدر' },
  { en: 'Heart condition', ar: 'مشاكل في القلب' },
];

const CLUSTERS: SymptomCluster[] = [
  {
    id: 'diabetes_metabolic',
    keywords: [
      'thirst',
      'thirsty',
      'urin',
      'pee',
      'nocturia',
      'sugar',
      'diabet',
      'glucophage',
      'metformin',
      'insulin',
      'hba1c',
      'fatigue',
      'tired',
      'عطش',
      'تعب',
      'إرهاق',
      'ارهاق',
      'بول',
      'حمام',
      'سكر',
      'جلوكوفاج',
      'أنسولين',
      'انسولين',
      'تراكمي',
    ],
    symptoms: [
      { en: 'Very thirsty', ar: 'عطش شديد' },
      { en: 'Frequent urination', ar: 'دخول الحمام كتير' },
      { en: 'Waking up at night to pee', ar: 'بصحى بالليل للحمام' },
      { en: 'Blurred vision', ar: 'زغللة في العين' },
      { en: 'Foot tingling or numbness', ar: 'تنميل في الرجلين' },
      { en: 'Fatigue / tiredness', ar: 'تعب وإرهاق' },
      { en: 'Unexplained weight change', ar: 'تغير ملحوظ في الوزن' },
    ],
    meds: [
      { en: 'Glucophage (Metformin)', ar: 'جلوكوفاج (للسكر)' },
      { en: 'Insulin', ar: 'أنسولين' },
      { en: 'Other diabetes pill', ar: 'برشام سكر تاني' },
      { en: 'Blood pressure pill', ar: 'دواء ضغط' },
    ],
    allergies: [
      { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
      { en: 'Sulfa', ar: 'سلفا' },
    ],
    conditions: [
      { en: 'Diabetes', ar: 'السكر' },
      { en: 'High blood pressure', ar: 'الضغط العالي' },
      { en: 'Kidney issue', ar: 'مشاكل في الكلى' },
    ],
  },
  {
    id: 'respiratory',
    keywords: [
      'cough',
      'fever',
      'breath',
      'wheez',
      'throat',
      'nose',
      'runny',
      'sputum',
      'phlegm',
      'asthma',
      'cold',
      'flu',
      'sinus',
      'كحة',
      'كحه',
      'سخون',
      'حرارة',
      'حراره',
      'نفس',
      'نهجان',
      'كتمة',
      'بلغم',
      'زور',
      'رشح',
      'زكام',
      'برد',
      'انفلونزا',
      'ربو',
      'حساسية صدر',
    ],
    symptoms: [
      { en: 'Dry or wet cough', ar: 'كحة (ناشفة أو ببلغم)' },
      { en: 'Shortness of breath', ar: 'نهجان أو كتمة نفس' },
      { en: 'Fever or chills', ar: 'سخونية أو رعشة' },
      { en: 'Sore throat', ar: 'وجع في الزور' },
      { en: 'Runny or stuffy nose', ar: 'رشح أو انسداد أنف' },
      { en: 'Chest tightness', ar: 'ضيق في الصدر' },
      { en: 'Body aches', ar: 'تكسير في الجسم' },
    ],
    meds: [
      { en: 'Inhaler', ar: 'بخاخة صدر' },
      { en: 'Paracetamol / Fever pill', ar: 'بنادول أو خافض حرارة' },
      { en: 'Cough syrup', ar: 'دواء كحة' },
      { en: 'Antibiotic', ar: 'مضاد حيوي' },
    ],
    allergies: [
      { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
      { en: 'Sulfa', ar: 'سلفا' },
      { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
    ],
    conditions: [
      { en: 'Asthma / Chest allergy', ar: 'ربو / حساسية صدر' },
      { en: 'Sinus allergy', ar: 'حساسية جيوب أنفية' },
    ],
  },
  {
    id: 'cardiovascular',
    keywords: [
      'chest',
      'heart',
      'palpit',
      'racing',
      'bp',
      'pressure',
      'hypertens',
      'swell',
      'edema',
      'ankle',
      'concor',
      'ramipril',
      'lipitor',
      'صدر',
      'قلب',
      'ضربات',
      'خفقان',
      'ضغط',
      'ورم',
      'تورم',
      'كونكور',
      'راميبريل',
    ],
    symptoms: [
      { en: 'Chest heaviness or pain', ar: 'ثقل أو وجع في الصدر' },
      { en: 'Heart racing', ar: 'ضربات قلب سريعة' },
      { en: 'Shortness of breath', ar: 'نهجان أو كتمة نفس' },
      { en: 'Leg or ankle swelling', ar: 'تورم في الرجلين' },
      { en: 'Dizziness when standing', ar: 'دوخة مع الوقوف' },
      { en: 'Headache', ar: 'صداع' },
    ],
    meds: [
      { en: 'Concor / Blood pressure pill', ar: 'كونكور / دواء ضغط' },
      { en: 'Aspirin', ar: 'أسبرين' },
      { en: 'Cholesterol pill', ar: 'دواء كوليسترول' },
      { en: 'Water pill (diuretic)', ar: 'مدر للبول' },
    ],
    allergies: [
      { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
      { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
    ],
    conditions: [
      { en: 'High blood pressure', ar: 'الضغط العالي' },
      { en: 'Heart condition', ar: 'مشاكل في القلب' },
      { en: 'High cholesterol', ar: 'كوليسترول عالي' },
    ],
  },
  {
    id: 'gastrointestinal',
    keywords: [
      'stomach',
      'abdom',
      'belly',
      'tummy',
      'nausea',
      'vomit',
      'acid',
      'reflux',
      'heartburn',
      'diarrh',
      'constip',
      'bloat',
      'gerd',
      'cramp',
      'بطن',
      'معدة',
      'معده',
      'مغص',
      'حموضة',
      'حموضه',
      'حرقان',
      'ارتجاع',
      'غثيان',
      'ترجيع',
      'قئ',
      'قيء',
      'انتفاخ',
      'إسهال',
      'اسهال',
      'إمساك',
      'امساك',
      'قولون',
    ],
    symptoms: [
      { en: 'Stomach pain or cramps', ar: 'وجع أو مغص في البطن' },
      { en: 'Heartburn or acidity', ar: 'حموضة أو حرقان معدة' },
      { en: 'Nausea or vomiting', ar: 'غثيان أو ترجيع' },
      { en: 'Bloating or gas', ar: 'انتفاخ وغازات' },
      { en: 'Diarrhea', ar: 'إسهال' },
      { en: 'Constipation', ar: 'إمساك' },
      { en: 'Loss of appetite', ar: 'فقدان شهية' },
    ],
    meds: [
      { en: 'Antacid / Stomach protector', ar: 'دواء معدة وحموضة' },
      { en: 'Cramp relief pill', ar: 'دواء مغص' },
      { en: 'Painkiller', ar: 'مسكنات' },
      { en: 'Antibiotic', ar: 'مضاد حيوي' },
    ],
    allergies: [
      { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
      { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
      { en: 'Dairy / Food allergy', ar: 'حساسية ألبان أو أكل' },
    ],
    conditions: [
      { en: 'Gastritis / Acid reflux', ar: 'التهاب معدة أو ارتجاع' },
      { en: 'Irritable bowel (IBS)', ar: 'قولون عصبي' },
    ],
  },
  {
    id: 'neurological',
    keywords: [
      'headache',
      'migraine',
      'dizz',
      'vertigo',
      'numb',
      'tingl',
      'vision',
      'blur',
      'weak',
      'faint',
      'صداع',
      'دوخة',
      'دوخه',
      'دوار',
      'زغللة',
      'زغلله',
      'تنميل',
      'تخديل',
      'نظر',
      'إغماء',
      'اغماء',
    ],
    symptoms: [
      { en: 'Headache', ar: 'صداع' },
      { en: 'Spinning dizziness (vertigo)', ar: 'دوخة أو دوار' },
      { en: 'Blurred vision', ar: 'زغللة في العين' },
      { en: 'Light or sound sensitivity', ar: 'حساسية من النور أو الصوت' },
      { en: 'Arm or leg tingling', ar: 'تنميل في الإيد أو الرجل' },
      { en: 'Nausea', ar: 'غثيان' },
    ],
    meds: [
      { en: 'Paracetamol / Painkiller', ar: 'بنادول أو مسكن' },
      { en: 'Migraine pill', ar: 'دواء صداع نصفي' },
      { en: 'Blood pressure pill', ar: 'دواء ضغط' },
      { en: 'Vitamin B12', ar: 'فيتامين ب١٢ للأعصاب' },
    ],
    allergies: [
      { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
      { en: 'Penicillin', ar: 'بنسلين (مضاد حيوي)' },
    ],
    conditions: [
      { en: 'Migraine', ar: 'صداع نصفي' },
      { en: 'High blood pressure', ar: 'الضغط العالي' },
      { en: 'Anemia', ar: 'أنيميا' },
    ],
  },
  {
    id: 'musculoskeletal',
    keywords: [
      'joint',
      'back',
      'knee',
      'muscle',
      'shoulder',
      'neck',
      'stiff',
      'مفاصل',
      'مفصل',
      'ظهر',
      'ضهر',
      'ركبة',
      'ركبه',
      'عضم',
      'عظام',
      'عضلات',
      'رقبة',
      'كتف',
      'تكسير',
    ],
    symptoms: [
      { en: 'Joint or knee pain', ar: 'وجع في المفاصل أو الركبة' },
      { en: 'Lower back pain', ar: 'وجع أسفل الظهر' },
      { en: 'Muscle aches', ar: 'وجع وتكسير في العضلات' },
      { en: 'Morning stiffness', ar: 'تيبس المفاصل الصبح' },
      { en: 'Joint swelling', ar: 'تورم في المفصل' },
    ],
    meds: [
      { en: 'Painkiller / Anti-inflammatory', ar: 'مسكن أو مضاد التهاب' },
      { en: 'Muscle relaxant', ar: 'باسط عضلات' },
      { en: 'Topical pain gel', ar: 'كريم أو دهان موضعي' },
      { en: 'Vitamin D / Calcium', ar: 'فيتامين د / كالسيوم' },
    ],
    allergies: [
      { en: 'Aspirin / Painkillers', ar: 'أسبرين أو مسكنات' },
      { en: 'Sulfa', ar: 'سلفا' },
    ],
    conditions: [
      { en: 'Arthritis / Joint wear', ar: 'خشونة أو التهاب مفاصل' },
      { en: 'Vitamin D deficiency', ar: 'نقص فيتامين د' },
    ],
  },
];

function dedupeQuickItems(items: QuickItem[], maxCount: number): QuickItem[] {
  const seen = new Set<string>();
  const out: QuickItem[] = [];
  for (const item of items) {
    const key = item.en.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function getComplaintRecommendations(params: {
  text: string;
  conditionsText?: string;
  patientHistory?: string[];
  aiSuggestions?: Partial<{
    symptoms: QuickItem[];
    meds: QuickItem[];
    allergies: QuickItem[];
    conditions: QuickItem[];
  }> | null;
}): ComplaintRecommendations {
  const combined = [
    params.text || '',
    params.conditionsText || '',
    ...(params.patientHistory || []),
  ]
    .join(' ')
    .toLowerCase();

  const matched = CLUSTERS.filter((cluster) =>
    cluster.keywords.some((kw) => combined.includes(kw))
  );

  const aiSymptoms = params.aiSuggestions?.symptoms || [];
  const aiMeds = params.aiSuggestions?.meds || [];
  const aiAllergies = params.aiSuggestions?.allergies || [];
  const aiConditions = params.aiSuggestions?.conditions || [];

  const hasComplaintText = Boolean(params.text?.trim()) || aiSymptoms.length > 0;

  if (matched.length === 0 && aiSymptoms.length === 0) {
    return {
      matchedComplaint: false,
      symptoms: DEFAULT_SYMPTOMS,
      meds: DEFAULT_MEDS,
      allergies: DEFAULT_ALLERGIES,
      conditions: DEFAULT_CONDITIONS,
    };
  }

  return {
    matchedComplaint: hasComplaintText || matched.length > 0,
    symptoms: dedupeQuickItems(
      [
        ...aiSymptoms,
        ...matched.flatMap((c) => c.symptoms),
        ...DEFAULT_SYMPTOMS,
      ],
      9
    ),
    meds: dedupeQuickItems(
      [...aiMeds, ...matched.flatMap((c) => c.meds), ...DEFAULT_MEDS],
      5
    ),
    allergies: dedupeQuickItems(
      [
        ...aiAllergies,
        ...matched.flatMap((c) => c.allergies),
        ...DEFAULT_ALLERGIES,
      ],
      4
    ),
    conditions: dedupeQuickItems(
      [
        ...aiConditions,
        ...matched.flatMap((c) => c.conditions),
        ...DEFAULT_CONDITIONS,
      ],
      5
    ),
  };
}
