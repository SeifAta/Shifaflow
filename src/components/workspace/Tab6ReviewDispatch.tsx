import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  Smartphone,
} from 'lucide-react';
import type {
  AnatomyIllustrationKey,
  ClinicalNote,
  DischargeDocument,
  Encounter,
  ExaminationFinding,
  Investigation,
  Language,
  MedicationOrder,
  Patient,
} from '../../types/clinical';
import { VerificationBadge } from '../VerificationBadge';
import { ANATOMY_OPTIONS, AnatomyIllustrationCard } from '../AnatomyLibrary';
import {
  downloadDischargePdf,
  downloadFollowUpIcs,
  downloadSoapNotePdf,
} from '../../utils/exportUtils';

interface Tab6ReviewDispatchProps {
  patient: Patient;
  encounter: Encounter;
  note?: ClinicalNote;
  exams: ExaminationFinding[];
  investigations: Investigation[];
  medications: MedicationOrder[];
  dischargeDoc?: DischargeDocument;
  googleFormPrefilledUrl?: string;
  lang: Language;
  onFinalized: () => Promise<void>;
  onOpenPatientPortalDischarge: () => void;
}

export function Tab6ReviewDispatch({
  patient,
  encounter,
  note,
  exams,
  investigations,
  medications,
  dischargeDoc,
  googleFormPrefilledUrl = '',
  lang,
  onFinalized,
  onOpenPatientPortalDischarge,
}: Tab6ReviewDispatchProps) {
  const [anatomyIllustration, setAnatomyIllustration] =
    useState<AnatomyIllustrationKey>(
      dischargeDoc?.anatomyIllustration || 'endocrine_metabolic'
    );
  const [followUpDays, setFollowUpDays] = useState(14);
  const [summaryEn, setSummaryEn] = useState(dischargeDoc?.summaryEn || '');
  const [summaryAr, setSummaryAr] = useState(dischargeDoc?.summaryAr || '');
  const [patientEmail, setPatientEmail] = useState(patient.email || '');
  const [googleFormUrl, setGoogleFormUrl] = useState(googleFormPrefilledUrl);
  const [signing, setSigning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'whatsapp' | 'email'>('whatsapp');

  useEffect(() => {
    setPatientEmail(patient.email || '');
  }, [patient.id, patient.email]);

  useEffect(() => {
    setGoogleFormUrl(googleFormPrefilledUrl);
  }, [googleFormPrefilledUrl]);

  useEffect(() => {
    setSummaryEn(dischargeDoc?.summaryEn || '');
    setSummaryAr(dischargeDoc?.summaryAr || '');
  }, [dischargeDoc?.id, encounter.id]);

  const unresolvedFlags =
    note?.uncertainFlags.filter((f) => !f.resolved).length ?? 0;
  const allergyConflicts = medications.filter((m) => Boolean(m.allergyConflict));
  const assessedExamsCount = exams.filter((e) => e.status !== 'not_assessed').length;

  const handleFinalize = async () => {
    setSigning(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/encounters/${encounter.id}/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          physicianName: 'Dr. Karim Mansour, MD',
          summaryEn,
          summaryAr,
          followUpDays,
          anatomyIllustration,
          dispatchChannels: ['portal', 'whatsapp_preview', 'email'],
          patientEmail: patientEmail.trim(),
          googleFormPrefilledUrl: googleFormUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to finalize encounter');
      setSummaryEn(data.dischargeDocument.summaryEn);
      setSummaryAr(data.dischargeDocument.summaryAr);
      await onFinalized();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Finalization failed');
    } finally {
      setSigning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Audit Checklist Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'المراجعة النهائية، الاعتماد الطبي، وإصدار بطاقة الخروج'
                : 'Encounter Review, Physician Sign-Off & Discharge Dispatch'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'لا تتحول المسودات إلى سجل طبي نهائي إلا بعد الاعتماد الصريح من الطبيب.'
                : 'AI-drafted content never becomes a finalized medical record until explicitly approved by the physician.'}
            </p>
          </div>
          <VerificationBadge
            status={
              encounter.status === 'finalized'
                ? 'clinician_verified'
                : 'ai_drafted'
            }
            lang={lang}
          />
        </div>

        {/* Summary Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs text-slate-500">
              {lang === 'ar' ? 'حالة التوثيق' : 'Clinical Note'}
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {note ? note.verificationStatus.replace('_', ' ') : 'Missing'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs text-slate-500">
              {lang === 'ar' ? 'الفحص الإكلينيكي' : 'Physical Exam'}
            </div>
            <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {assessedExamsCount}/9 {lang === 'ar' ? 'أقسام' : 'systems'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs text-slate-500">
              {lang === 'ar' ? 'بنود تحتاج تأكيد' : 'Amber Flags'}
            </div>
            <div
              className={`text-sm font-semibold font-mono tabular-nums mt-0.5 ${
                unresolvedFlags > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {unresolvedFlags}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs text-slate-500">
              {lang === 'ar' ? 'تعارضات الحساسية' : 'Allergy Conflicts'}
            </div>
            <div
              className={`text-sm font-semibold font-mono tabular-nums mt-0.5 ${
                allergyConflicts.length > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {allergyConflicts.length}
            </div>
          </div>
        </div>

        {allergyConflicts.length > 0 && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'لا يمكن اعتماد الزيارة لوجود دواء متعارض مع الحساسية المسجلة. يرجى إزالته من الخطة العلاجية أولاً.'
                : 'Finalization blocked: remove the conflicting medication in Treatment & Co-Pilot before signing.'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Discharge Card Config & Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'إعداد واعتماد بطاقة الخروج الثنائية اللغة'
              : 'Configure & Approve Bilingual Discharge Card'}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar'
                  ? 'الرسم التشريحي المعتمد'
                  : 'Curated Anatomical Illustration'}
              </label>
              <select
                value={anatomyIllustration}
                onChange={(e) =>
                  setAnatomyIllustration(e.target.value as AnatomyIllustrationKey)
                }
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {ANATOMY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {lang === 'ar' ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'ar' ? 'موعد المتابعة (أيام)' : 'Follow-up Interval (Days)'}
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(Number(e.target.value) || 14)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <AnatomyIllustrationCard illustration={anatomyIllustration} lang={lang} />

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'ar'
                ? 'ملخص للمريض (إنجليزي — يترك فارغاً للتوليد التلقائي عند الاعتماد)'
                : 'Patient Summary (English — auto-drafted on sign-off if blank)'}
            </label>
            <textarea
              rows={2}
              value={summaryEn}
              onChange={(e) => setSummaryEn(e.target.value)}
              className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'ar'
                ? 'ملخص للمريض (عربي)'
                : 'Patient Summary (Arabic)'}
            </label>
            <textarea
              rows={2}
              dir="rtl"
              value={summaryAr}
              onChange={(e) => setSummaryAr(e.target.value)}
              className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'إرسال بطاقة الخروج تلقائياً لبريد المريض (عبر Google Form)'
                : 'Auto-Send Discharge Summary to Patient Email (Google Form)'}
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'البريد الإلكتروني للمريض' : 'Patient Email Address'}
                </label>
                <input
                  type="email"
                  value={patientEmail}
                  onChange={(e) => setPatientEmail(e.target.value)}
                  placeholder="patient@example.com"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar'
                    ? 'رابط التعبئة المسبقة لنموذج جوجل (يرسل جميع أقسام الخروج + p_email تلقائياً)'
                    : 'Pre-filled Google Form Link (auto-maps all 11 discharge sections + p_email)'}
                </label>
                <input
                  type="url"
                  value={googleFormUrl}
                  onChange={(e) => setGoogleFormUrl(e.target.value)}
                  placeholder="https://docs.google.com/forms/d/e/.../viewform?usp=pp_url&entry.2040458171=...&entry.1100514088=..."
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={signing || allergyConflicts.length > 0}
              onClick={handleFinalize}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {signing
                  ? lang === 'ar'
                    ? 'جاري الاعتماد والإرسال...'
                    : 'Signing, Finalizing & Auto-Sending...'
                  : encounter.status === 'finalized'
                  ? lang === 'ar'
                    ? 'تحديث وإعادة اعتماد وإرسال بطاقة الخروج'
                    : 'Update, Re-Approve & Auto-Send Card'
                  : lang === 'ar'
                  ? 'توقيع الطبيب واعتماد الزيارة وإرسال البطاقة'
                  : 'Physician Sign, Finalize & Dispatch Card'}
              </span>
            </button>
          </div>

          {dischargeDoc?.googleFormDispatch && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                dischargeDoc.googleFormDispatch.status === 'sent'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : dischargeDoc.googleFormDispatch.status === 'failed'
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <div className="font-semibold">
                {dischargeDoc.googleFormDispatch.status === 'sent'
                  ? lang === 'ar'
                    ? `تم الإرسال التلقائي إلى نموذج جوجل لبريد المريض: ${dischargeDoc.googleFormDispatch.recipientEmail || ''}`
                    : dischargeDoc.googleFormDispatch.message
                  : dischargeDoc.googleFormDispatch.message}
              </div>
              {dischargeDoc.googleFormDispatch.status === 'failed' &&
                dischargeDoc.googleFormDispatch.prefilledSubmitUrl && (
                  <a
                    href={dischargeDoc.googleFormDispatch.prefilledSubmitUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block underline font-semibold"
                  >
                    {lang === 'ar'
                      ? 'فتح نموذج جوجل مُعبأ مسبقاً'
                      : 'Open Pre-filled Google Form'}
                  </a>
                )}
            </div>
          )}

          {dischargeDoc && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() =>
                  downloadSoapNotePdf({
                    patient,
                    note,
                    exams,
                    investigations,
                    medications,
                    approvedBy: dischargeDoc.approvedByPhysician,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تصدير SOAP PDF' : 'SOAP Note PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadDischargePdf(dischargeDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'بطاقة الخروج PDF' : 'Discharge PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadFollowUpIcs(dischargeDoc)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'دعوة تقويم (.ics)' : 'Calendar (.ics)'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Realistic Smartphone WhatsApp/SMS & Email Simulation Preview */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'معاينة الإرسال للمريض (محاكاة واتساب / بريد إلكتروني)'
                  : 'Simulated Patient Delivery Preview'}
              </h4>
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewMode('whatsapp')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                  previewMode === 'whatsapp'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp / SMS</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('email')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                  previewMode === 'email'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>
            </div>
          </div>

          {!dischargeDoc ? (
            <div className="py-16 text-center text-xs text-slate-500">
              {lang === 'ar'
                ? 'اعتمِد الزيارة أولاً لتوليد بطاقة الخروج ومعاينة رسالة المريض.'
                : 'Sign & finalize the encounter to generate the approved discharge card and smartphone delivery preview.'}
            </div>
          ) : previewMode === 'whatsapp' ? (
            <div className="mx-auto max-w-[340px] rounded-[28px] border-4 border-slate-800 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 overflow-hidden shadow-md">
              <div className="bg-teal-700 text-white px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold">ShifaFlow Clinic</div>
                  <div className="text-[10px] text-teal-100">
                    Simulated WhatsApp Delivery · {patient.phone}
                  </div>
                </div>
                <span className="text-[10px] font-mono bg-teal-800 px-2 py-0.5 rounded">
                  Verified
                </span>
              </div>
              <div className="p-3.5 space-y-2.5 text-xs">
                <div
                  dir="rtl"
                  className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-3 rounded-xl rounded-tr-none border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <p className="font-semibold">
                    أهلاً أستاذ {dischargeDoc.patientNameAr}،
                  </p>
                  <p className="leading-relaxed">{dischargeDoc.summaryAr}</p>
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
                    <div className="font-semibold text-teal-700 dark:text-teal-300">
                      الأدوية المعتمدة:
                    </div>
                    {dischargeDoc.medicationSchedule.map((m, i) => (
                      <div key={i} className="text-[11px] mt-0.5">
                        • {m.name} {m.dose} — {m.frequency}
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500 pt-1">
                    المتابعة: {dischargeDoc.followUpDate}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPatientPortalDischarge}
                    className="w-full py-1.5 px-3 rounded-lg bg-teal-600 text-white font-medium text-[11px]"
                  >
                    فتح بطاقة الخروج في بوابة المريض
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-950 space-y-3 text-xs">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-2 space-y-1">
                <div>
                  <span className="text-slate-500">To:</span>{' '}
                  <span className="font-mono">
                    {patientEmail || patient.email || (lang === 'ar' ? 'غير مسجل' : 'Not set')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Subject:</span>{' '}
                  <span className="font-semibold">
                    ShifaFlow Clinic Visit Summary & Discharge Note ({dischargeDoc.visitDate})
                  </span>
                </div>
              </div>
              {dischargeDoc.structuredSections ? (
                <div className="max-h-72 overflow-y-auto space-y-2.5 pe-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                  {[
                    { title: '1. Patient and Visit Information', body: dischargeDoc.structuredSections.patientAndVisitInfo },
                    { title: '2. Diagnosis and Clinical Summary', body: dischargeDoc.structuredSections.diagnosisAndClinicalSummary },
                    { title: '3. Medications and Prescription', body: dischargeDoc.structuredSections.medicationsAndPrescription },
                    { title: '4. Home Care Instructions', body: dischargeDoc.structuredSections.homeCareInstructions },
                    { title: '5. Warning Signs and When to Seek Medical Help', body: dischargeDoc.structuredSections.warningSignsFormatted },
                    { title: '6. Follow-up Plan', body: dischargeDoc.structuredSections.followUpPlan },
                    { title: '7. Investigations and Pending Results', body: dischargeDoc.structuredSections.investigationsAndPendingResults },
                    { title: '8. Patient-Specific Instructions', body: dischargeDoc.structuredSections.patientSpecificInstructions },
                    { title: '9. Patient Education', body: dischargeDoc.structuredSections.patientEducation },
                    { title: '10. Physician and Clinic Contact Information', body: dischargeDoc.structuredSections.physicianAndClinicContact },
                    { title: '11. Allergies and Medication Safety', body: dischargeDoc.structuredSections.allergiesAndMedicationSafety },
                  ].map((item, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                      <div className="font-bold text-slate-900 dark:text-slate-100 mb-0.5">{item.title}</div>
                      <div className="whitespace-pre-line">{item.body}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {dischargeDoc.summaryEn}
                </p>
              )}
              <div className="text-[11px] text-slate-500">
                Attached: DischargeCard.pdf · FollowUp_{dischargeDoc.followUpDate}.ics
              </div>
              <button
                type="button"
                onClick={onOpenPatientPortalDischarge}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
              >
                {lang === 'ar'
                  ? 'معاينة البطاقة في بوابة المريض'
                  : 'Open Patient Portal Discharge View'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
