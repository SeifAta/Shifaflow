import type { AnatomyIllustrationKey, Language } from '../types/clinical';

interface AnatomyIllustrationProps {
  illustration: AnatomyIllustrationKey;
  lang: Language;
}

export const ANATOMY_OPTIONS: Array<{
  key: AnatomyIllustrationKey;
  labelEn: string;
  labelAr: string;
}> = [
  {
    key: 'endocrine_metabolic',
    labelEn: 'Metabolic & Renal System (Diabetes & Blood Pressure)',
    labelAr: 'التمثيل الغذائي والكلى (السكري وضغط الدم)',
  },
  {
    key: 'cardiovascular',
    labelEn: 'Cardiovascular System (Heart & Blood Pressure)',
    labelAr: 'القلب والأوعية الدموية (ضغط الدم)',
  },
  {
    key: 'respiratory',
    labelEn: 'Respiratory Tract (Lungs & Airways)',
    labelAr: 'الجهاز التنفسي (الرئتين والشعب الهوائية)',
  },
  {
    key: 'gastrointestinal',
    labelEn: 'Digestive Tract (Stomach & Esophagus)',
    labelAr: 'الجهاز الهضمي (المريء والمعدة)',
  },
  {
    key: 'neurological',
    labelEn: 'Neurological Screening Reference',
    labelAr: 'مرجع الجهاز العصبي',
  },
];

/**
 * Curated, medically reviewed static SVG schematic diagrams.
 * Per ShifaFlow safety architecture, generative AI is never used to draw anatomy.
 */
export function AnatomyIllustrationCard({
  illustration,
  lang,
}: AnatomyIllustrationProps) {
  const meta =
    ANATOMY_OPTIONS.find((item) => item.key === illustration) ??
    ANATOMY_OPTIONS[0];

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-900/50">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {lang === 'ar' ? meta.labelAr : meta.labelEn}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'ar' ? 'مرجع تشريحي معتمد' : 'Curated Static Reference'}
        </span>
      </div>

      <div className="flex items-center justify-center bg-white dark:bg-slate-950 rounded-lg border border-slate-200/80 dark:border-slate-800 p-4">
        {illustration === 'endocrine_metabolic' && (
          <svg
            viewBox="0 0 320 150"
            className="w-full max-w-[290px] h-auto"
            role="img"
            aria-label="Pancreas and Kidney metabolic diagram"
          >
            {/* Torso outline */}
            <path
              d="M95 16 C95 10, 225 10, 225 16 L236 135 L84 135 Z"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            {/* Pancreas */}
            <path
              d="M118 68 C135 55, 185 52, 204 60 C210 64, 205 74, 192 75 C172 76, 140 82, 122 82 C112 82, 112 72, 118 68 Z"
              fill="#fef3c7"
              stroke="#d97706"
              strokeWidth="2"
            />
            {/* Left & Right Kidneys */}
            <path
              d="M114 92 C102 92, 98 112, 108 122 C116 128, 126 122, 124 108 C122 98, 122 92, 114 92 Z"
              fill="#dbeafe"
              stroke="#1d63ed"
              strokeWidth="2"
            />
            <path
              d="M206 92 C218 92, 222 112, 212 122 C204 128, 194 122, 196 108 C198 98, 198 92, 206 92 Z"
              fill="#dbeafe"
              stroke="#1d63ed"
              strokeWidth="2"
            />
            {/* Labels */}
            <text x="160" y="42" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
              {lang === 'ar' ? 'تنظيم السكر وحماية الكلى' : 'Glucose Regulation & Renal Care'}
            </text>
            <text x="160" y="71" textAnchor="middle" fontSize="9" fill="#92400e" fontWeight="600">
              {lang === 'ar' ? 'البنكرياس' : 'Pancreas'}
            </text>
            <text x="64" y="112" textAnchor="middle" fontSize="9" fill="#1e40af" fontWeight="600">
              {lang === 'ar' ? 'الكلى' : 'Kidneys'}
            </text>
          </svg>
        )}

        {illustration === 'cardiovascular' && (
          <svg
            viewBox="0 0 320 150"
            className="w-full max-w-[290px] h-auto"
            role="img"
            aria-label="Cardiovascular heart and vessel diagram"
          >
            <path
              d="M160 35 C140 18, 112 28, 112 56 C112 86, 146 110, 160 124 C174 110, 208 86, 208 56 C208 28, 180 18, 160 35 Z"
              fill="#fee2e2"
              stroke="#dc2626"
              strokeWidth="2"
            />
            <path d="M160 36 L160 122 M122 65 L198 65" stroke="#ef4444" strokeWidth="1.2" strokeDasharray="3 2" />
            <text x="160" y="142" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
              {lang === 'ar' ? 'القلب وضغط الدم الشرياني' : 'Heart & Arterial Blood Pressure'}
            </text>
          </svg>
        )}

        {illustration === 'respiratory' && (
          <svg
            viewBox="0 0 320 150"
            className="w-full max-w-[290px] h-auto"
            role="img"
            aria-label="Respiratory lungs and trachea diagram"
          >
            <path d="M156 18 L156 54 M164 18 L164 54" stroke="#0d9488" strokeWidth="2.5" />
            <path d="M156 54 L132 72 M164 54 L188 72" stroke="#0d9488" strokeWidth="2.5" />
            <path
              d="M148 48 C118 46, 98 84, 102 118 C104 128, 138 128, 146 112 C150 96, 150 64, 148 48 Z"
              fill="#ccfbf1"
              stroke="#0d9488"
              strokeWidth="2"
            />
            <path
              d="M172 48 C202 46, 222 84, 218 118 C216 128, 182 128, 174 112 C170 96, 170 64, 172 48 Z"
              fill="#ccfbf1"
              stroke="#0d9488"
              strokeWidth="2"
            />
            <text x="160" y="142" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
              {lang === 'ar' ? 'الشعب الهوائية والرئتان' : 'Airways & Lungs'}
            </text>
          </svg>
        )}

        {illustration === 'gastrointestinal' && (
          <svg
            viewBox="0 0 320 150"
            className="w-full max-w-[290px] h-auto"
            role="img"
            aria-label="Stomach and esophagus diagram"
          >
            <path d="M155 16 L155 52" stroke="#0284c7" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M155 52 C185 52, 205 74, 196 100 C188 122, 146 128, 128 108 C116 94, 128 66, 155 52 Z"
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth="2"
            />
            <text x="160" y="142" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
              {lang === 'ar' ? 'المريء والمعدة' : 'Esophagus & Stomach'}
            </text>
          </svg>
        )}

        {illustration === 'neurological' && (
          <svg
            viewBox="0 0 320 150"
            className="w-full max-w-[290px] h-auto"
            role="img"
            aria-label="Neurological brain and spinal pathway diagram"
          >
            <path
              d="M122 65 C112 42, 134 22, 160 22 C186 22, 208 42, 198 65 C202 82, 184 94, 160 92 C136 94, 118 82, 122 65 Z"
              fill="#ede9fe"
              stroke="#6366f1"
              strokeWidth="2"
            />
            <path d="M160 92 L160 128" stroke="#6366f1" strokeWidth="3" />
            <text x="160" y="142" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="600">
              {lang === 'ar' ? 'الجهاز العصبي المركزي' : 'Central Nervous Pathway'}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
