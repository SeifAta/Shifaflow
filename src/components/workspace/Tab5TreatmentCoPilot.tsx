import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BookOpen,
  CheckCircle2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  Allergy,
  Encounter,
  Language,
  MedicationOrder,
  Patient,
} from '../../types/clinical';
import { VerificationBadge } from '../VerificationBadge';

interface Tab5TreatmentCoPilotProps {
  patient: Patient;
  encounter: Encounter;
  allergies: Allergy[];
  medications: MedicationOrder[];
  geminiConfigured: boolean;
  lang: Language;
  onUpdated: () => Promise<void>;
}

interface CoPilotResponse {
  answer: string;
  reasoning: string;
  citedGuidelines: Array<{ id: string; title: string; source: string }>;
  isGuidelineVerified: boolean;
  uncertaintiesAndCautions: string[];
  modelUsed: string;
}

export function Tab5TreatmentCoPilot({
  patient,
  encounter,
  allergies,
  medications,
  geminiConfigured,
  lang,
  onUpdated,
}: Tab5TreatmentCoPilotProps) {
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [route, setRoute] = useState('Oral');
  const [frequency, setFrequency] = useState('Once daily');
  const [duration, setDuration] = useState('30 days');
  const [instructions, setInstructions] = useState('');
  const [liveConflict, setLiveConflict] = useState<{
    matchedAllergy: string;
    severity: string;
    message: string;
    messageAr: string;
  } | null>(null);
  const [submittingMed, setSubmittingMed] = useState(false);

  // Co-Pilot state
  const [question, setQuestion] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [needsDemoPrompt, setNeedsDemoPrompt] = useState(false);
  const [copilotResponse, setCopilotResponse] = useState<CoPilotResponse | null>(
    null
  );

  useEffect(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      setLiveConflict(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/medications/check-allergy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patientId: patient.id, medicationName: trimmed }),
        });
        const data = await res.json();
        setLiveConflict(data.conflict || null);
      } catch {
        setLiveConflict(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [name, patient.id]);

  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dose.trim()) return;
    setSubmittingMed(true);
    try {
      await fetch('/api/medications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: patient.id,
          encounterId: encounter.id,
          name,
          dose,
          route,
          frequency,
          duration,
          instructions,
          approve: !liveConflict,
        }),
      });
      setName('');
      setDose('');
      setInstructions('');
      await onUpdated();
    } finally {
      setSubmittingMed(false);
    }
  };

  const handleApproveMed = async (medId: string) => {
    await fetch(`/api/medications/${medId}/approve`, { method: 'PUT' });
    await onUpdated();
  };

  const handleDeleteMed = async (medId: string) => {
    await fetch(`/api/medications/${medId}`, { method: 'DELETE' });
    await onUpdated();
  };

  const askCoPilot = async (customQ?: string, useDemoFallback = false) => {
    const q = (customQ ?? question).trim();
    if (!q) return;
    if (customQ) setQuestion(customQ);
    setCopilotLoading(true);
    setCopilotError(null);
    setNeedsDemoPrompt(false);

    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: patient.id,
          encounterId: encounter.id,
          question: q,
          language: lang,
          useDemoFallback,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.geminiMissing) setNeedsDemoPrompt(true);
        throw new Error(data.error || 'Co-Pilot request failed');
      }
      setCopilotResponse(data);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Co-Pilot error');
    } finally {
      setCopilotLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Treatment Plan & Allergy Safety Checker */}
      <div className="lg:col-span-6 space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'خطة العلاج وفحص الحساسية الدوائية'
                  : 'Treatment Plan & Medication-Allergy Safety Check'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? `الحساسيات المسجلة: ${allergies.map((a) => a.substance).join('، ') || 'لا يوجد'}`
                  : `Documented Allergies: ${allergies.map((a) => a.substance).join(', ') || 'None'}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setName('Amoxicillin');
                setDose('500 mg');
                setRoute('Oral');
                setFrequency('Three times daily');
                setDuration('7 days');
              }}
              className="px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              {lang === 'ar'
                ? 'اختبار تعارض البنسلين (Amoxicillin)'
                : 'Demo Penicillin Conflict (Amoxicillin)'}
            </button>
          </div>

          {/* Live Allergy Conflict Warning */}
          {liveConflict && (
            <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 flex items-start gap-2.5">
              <AlertOctagon className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 dark:text-rose-200 space-y-1">
                <div className="font-bold">
                  {lang === 'ar'
                    ? 'تحذير تعارض دوائي مع الحساسية المسجلة'
                    : 'MEDICATION-ALLERGY CONFLICT DETECTED'}
                </div>
                <p>{lang === 'ar' ? liveConflict.messageAr : liveConflict.message}</p>
                <p className="text-[11px] opacity-85">
                  {lang === 'ar'
                    ? 'لن يقوم النظام بتجاوز التعارض تلقائياً أو وصف بديل بشكل مستقل.'
                    : 'System will not silently override this conflict or autonomously prescribe an alternative.'}
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleAddMedication} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'اسم الدواء' : 'Medication Name'}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Empagliflozin"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'الجرعة' : 'Dose'}
                </label>
                <input
                  type="text"
                  value={dose}
                  onChange={(e) => setDose(e.target.value)}
                  placeholder="e.g. 10 mg"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'طريقة الإعطاء' : 'Route'}
                </label>
                <input
                  type="text"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'التكرار' : 'Frequency'}
                </label>
                <input
                  type="text"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'المدة' : 'Duration'}
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'تعليمات إضافية للمريض' : 'Additional Instructions'}
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مثال: يؤخذ صباحاً مع كوب ماء'
                    : 'e.g. Take in the morning with water; monitor hydration'
                }
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={submittingMed || !name.trim() || !dose.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'إضافة للخطة العلاجية'
                    : 'Add Medication Order'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setName('Empagliflozin');
                  setDose('10 mg');
                  setRoute('Oral');
                  setFrequency('Once daily in the morning');
                  setDuration('90 days');
                  setInstructions('Maintain adequate daily hydration');
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {lang === 'ar'
                  ? 'تعبئة Empagliflozin 10mg'
                  : 'Prefill Empagliflozin 10 mg'}
              </button>
            </div>
          </form>

          {/* Medication Orders List */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'ar'
                ? 'الأدوية المسجلة والمعتمدة'
                : 'Patient Medication Orders'}
            </h4>
            {medications.map((med) => (
              <div
                key={med.id}
                className={`p-3 rounded-lg border ${
                  med.allergyConflict
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                    : 'bg-slate-50/70 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {med.name} {med.dose}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({med.route})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {med.frequency} · {med.duration}
                    </div>
                    {med.instructions && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {med.instructions}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <VerificationBadge
                      status={med.verificationStatus}
                      lang={lang}
                      compact
                    />
                    {med.verificationStatus !== 'clinician_verified' &&
                      !med.allergyConflict && (
                        <button
                          type="button"
                          onClick={() => handleApproveMed(med.id)}
                          className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                          title="Approve Order"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => handleDeleteMed(med.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Remove Order"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {med.allergyConflict && (
                  <p className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {lang === 'ar'
                      ? med.allergyConflict.messageAr
                      : med.allergyConflict.message}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Contextual Clinical Co-Pilot */}
      <div className="lg:col-span-6 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'المساعد السريري المرجعي (Clinical Co-Pilot)'
                  : 'Guideline-Grounded Clinical Co-Pilot'}
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              {lang === 'ar' ? 'مرجع إرشادي فقط' : 'Decision Support Only'}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'يجيب اعتماداً على المراجع المعتمدة للعيادة (الضغط، السكري النوع الثاني، التنفس، الجهاز الهضمي) مع مراعاة سياق المريض وحساسياته.'
              : 'Answers using the clinic’s curated internal medicine guidelines (HTN, T2DM, Respiratory, GI, Red Flags). Explicitly flags answers outside verified guidelines.'}
          </p>

          {/* Suggested clinical prompts */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                askCoPilot(
                  lang === 'ar'
                    ? 'مع ارتفاع السكر التراكمي إلى 8.6% وبقاء eGFR عند 79 مع ارتفاع الضغط، ما الخيارات العلاجية المتوافقة مع الإرشادات؟'
                    : 'With HbA1c rising to 8.6%, eGFR 79, and concurrent hypertension, what guideline-aligned intensification options should be considered?',
                  !geminiConfigured
                )
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-start"
            >
              {lang === 'ar'
                ? 'خيارات تكثيف علاج السكري والضغط (HbA1c 8.6%)'
                : 'T2DM + HTN intensification with HbA1c 8.6%'}
            </button>
            <button
              type="button"
              onClick={() =>
                askCoPilot(
                  'What is the rare tropical gene therapy protocol for Fabry disease?',
                  !geminiConfigured
                )
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-start"
            >
              {lang === 'ar'
                ? 'اختبار سؤال خارج المرجع المعتمد'
                : 'Test Out-of-Scope Query (Verify No Hallucinated Citation)'}
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') askCoPilot(undefined, !geminiConfigured);
              }}
              placeholder={
                lang === 'ar'
                  ? 'اسأل المساعد السريري عن الحالة الحالية...'
                  : 'Ask a clinical question about this encounter...'
              }
              className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={copilotLoading || !question.trim()}
              onClick={() => askCoPilot(undefined, !geminiConfigured)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{copilotLoading ? '...' : lang === 'ar' ? 'إرسال' : 'Ask'}</span>
            </button>
          </div>

          {copilotError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-2">
              <p>{copilotError}</p>
              {needsDemoPrompt && (
                <button
                  type="button"
                  onClick={() => askCoPilot(undefined, true)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium"
                >
                  {lang === 'ar'
                    ? 'تشغيل المرجع الإرشادي التجريبي'
                    : 'Run Curated Reference Demo Mode'}
                </button>
              )}
            </div>
          )}

          {copilotResponse && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                    copilotResponse.isGuidelineVerified
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {copilotResponse.isGuidelineVerified
                    ? lang === 'ar'
                      ? 'مدعوم بمراجع العيادة المعتمدة'
                      : 'Curated Guideline-Grounded'
                    : lang === 'ar'
                    ? 'تنبيه: غير موثق بدليل مرجعي بالعيادة'
                    : 'Not Guideline-Verified (Outside Curated Scope)'}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {copilotResponse.modelUsed}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                {copilotResponse.answer}
              </p>

              {copilotResponse.reasoning && (
                <div className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                  <span className="font-semibold">
                    {lang === 'ar' ? 'التعليل السريري:' : 'Reasoning:'}{' '}
                  </span>
                  {copilotResponse.reasoning}
                </div>
              )}

              {copilotResponse.citedGuidelines.length > 0 && (
                <div className="space-y-1.5 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar' ? 'المصادر الإرشادية:' : 'Cited Clinic References:'}
                    </span>
                  </div>
                  {copilotResponse.citedGuidelines.map((g) => (
                    <div
                      key={g.id}
                      className="text-[11px] text-slate-600 dark:text-slate-400 font-mono"
                    >
                      [{g.id}] {g.title} — {g.source}
                    </div>
                  ))}
                </div>
              )}

              {copilotResponse.uncertaintiesAndCautions.length > 0 && (
                <ul className="text-[11px] text-amber-800 dark:text-amber-300 list-disc ps-4 space-y-0.5">
                  {copilotResponse.uncertaintiesAndCautions.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
