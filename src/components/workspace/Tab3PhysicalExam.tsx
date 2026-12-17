import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type {
  Encounter,
  ExamStatusValue,
  ExamSystemKey,
  ExaminationFinding,
  Language,
} from '../../types/clinical';
import { EXAM_SYSTEM_LABELS } from '../../i18n/translations';
import { VerificationBadge } from '../VerificationBadge';

interface Tab3PhysicalExamProps {
  encounter: Encounter;
  findings: ExaminationFinding[];
  lang: Language;
  onUpdated: () => Promise<void>;
}

const ORDERED_SYSTEMS: ExamSystemKey[] = [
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

export function Tab3PhysicalExam({
  encounter,
  findings,
  lang,
  onUpdated,
}: Tab3PhysicalExamProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  const getFinding = (key: ExamSystemKey): ExaminationFinding => {
    const found = findings.find((f) => f.systemKey === key);
    return (
      found ?? {
        id: `tmp_${key}`,
        encounterId: encounter.id,
        systemKey: key,
        status: 'not_assessed',
        notes: '',
        verificationStatus: 'clinician_verified',
        updatedAt: new Date().toISOString(),
      }
    );
  };

  const updateExam = async (
    systemKey: ExamSystemKey,
    status: ExamStatusValue,
    notes: string
  ) => {
    setSavingKey(systemKey);
    try {
      await fetch(`/api/encounters/${encounter.id}/exam`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemKey, status, notes }),
      });
      await onUpdated();
    } finally {
      setSavingKey(null);
    }
  };

  const assessedCount = ORDERED_SYSTEMS.filter(
    (k) => getFinding(k).status !== 'not_assessed'
  ).length;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'الفحص الإكلينيكي — بقيادة الطبيب فقط'
                : 'Physician-Controlled Physical Examination'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'لا يقوم الذكاء الاصطناعي بتأليف نتائج الفحص أو اعتبار الأقسام غير المفحوصة طبيعية تلقائياً.'
                : 'AI never fabricates exam findings or auto-marks unassessed systems as normal. Defaults to Not Assessed.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {assessedCount}/{ORDERED_SYSTEMS.length}{' '}
            {lang === 'ar' ? 'أقسام مفحوصة' : 'assessed'}
          </span>
          <VerificationBadge status="clinician_verified" lang={lang} compact />
        </div>
      </div>

      {/* Vitals Strip */}
      {encounter.vitals && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <div className="text-xs text-slate-500">BP</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {encounter.vitals.bp || '—'} <span className="text-xs font-normal">mmHg</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">HR</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {encounter.vitals.hr ?? '—'} <span className="text-xs font-normal">bpm</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Temp</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {encounter.vitals.tempC ?? '—'} <span className="text-xs font-normal">°C</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">SpO2</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {encounter.vitals.spo2 ?? '—'}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Random Glucose</div>
            <div className="text-base font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
              {encounter.vitals.randomGlucoseMgDl ?? '—'}{' '}
              <span className="text-xs font-normal">mg/dL</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ORDERED_SYSTEMS.map((key) => {
          const item = getFinding(key);
          const currentNote =
            draftNotes[key] !== undefined ? draftNotes[key] : item.notes;
          const isSaving = savingKey === key;

          return (
            <div
              key={key}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {EXAM_SYSTEM_LABELS[key][lang]}
                  </h4>
                  {item.status !== 'not_assessed' &&
                    item.verificationStatus === 'ai_drafted' && (
                      <VerificationBadge status="ai_drafted" lang={lang} compact />
                    )}
                </div>

                <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      {
                        val: 'normal' as const,
                        en: 'Normal',
                        ar: 'طبيعي',
                        activeClass:
                          'bg-emerald-600 text-white',
                      },
                      {
                        val: 'abnormal' as const,
                        en: 'Abnormal',
                        ar: 'غير طبيعي',
                        activeClass:
                          'bg-amber-600 text-white',
                      },
                      {
                        val: 'not_assessed' as const,
                        en: 'Not Assessed',
                        ar: 'لم يُفحص',
                        activeClass:
                          'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm',
                      },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      disabled={isSaving}
                      onClick={() => updateExam(key, opt.val, currentNote)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        item.status === opt.val
                          ? opt.activeClass
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {lang === 'ar' ? opt.ar : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={currentNote}
                  onChange={(e) =>
                    setDraftNotes((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  onBlur={() => {
                    if (currentNote !== item.notes) {
                      updateExam(key, item.status, currentNote);
                    }
                  }}
                  placeholder={
                    lang === 'ar'
                      ? 'أضف ملاحظات الفحص الإكلينيكي...'
                      : 'Enter physician examination findings...'
                  }
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
                {draftNotes[key] !== undefined && draftNotes[key] !== item.notes && (
                  <button
                    type="button"
                    onClick={() => updateExam(key, item.status, currentNote)}
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white rounded-lg"
                  >
                    {lang === 'ar' ? 'حفظ' : 'Save'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
