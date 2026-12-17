import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileAudio,
  Mic,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  ClinicalNote,
  Encounter,
  Language,
  Patient,
} from '../../types/clinical';
import { VerificationBadge } from '../VerificationBadge';
import { useBilingualVoice } from '../../utils/useBilingualVoice';

interface Tab2AmbientScribeProps {
  patient: Patient;
  encounter: Encounter;
  note?: ClinicalNote;
  geminiConfigured: boolean;
  assemblyAiConfigured: boolean;
  lang: Language;
  onNoteUpdated: () => Promise<void>;
  onJumpToTab?: (tab: 1 | 2 | 3 | 4 | 5 | 6) => void;
}

const SAMPLE_CONSULTATION_TRANSCRIPT = `Doctor: أهلاً يا أستاذ خالد، ألف سلامة عليك. إيه اللي تاعبك النهاردة؟
Patient (Khaled Khamis): الله يسلمك يا دكتور. بقالي حوالي أسبوعين أو تلاتة حاسس بتعب وإرهاق مستمر طول اليوم، وبشرب مية كتير جداً وبصحى بالليل أكتر من ٣ مرات عشان الحمام.
Doctor: السكر والضغط أخبارهم إيه في البيت؟ وبتاخد الجلوكوفاج بانتظام؟
Patient: باخد الجلوكوفاج تقريباً ٥٠٠ أو ١٠٠٠ مش متأكد بس أحياناً بنسى جرعة بالليل لما بتعب. والضغط باخد الراميبريل ٥ مجم الصبح. بس عندي حساسية شديدة من البنسلين من زمان بتعمل لي طفح وتورم.
Doctor (Exam & Plan): On exam today, blood pressure is 146/88 mmHg, bilateral chest clear with normal air entry, alert with no focal neurological deficit. We will review HbA1c and renal panel, and verify Metformin dose before considering Empagliflozin.`;

export function Tab2AmbientScribe({
  patient,
  encounter,
  note,
  geminiConfigured,
  assemblyAiConfigured,
  lang,
  onNoteUpdated,
  onJumpToTab,
}: Tab2AmbientScribeProps) {
  const [consentConfirmed, setConsentConfirmed] = useState(true);
  const [transcript, setTranscript] = useState(
    note?.rawTranscript || encounter.intakeVoiceOrText || ''
  );
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsDemoPrompt, setNeedsDemoPrompt] = useState(false);
  const [needsAudioDemoPrompt, setNeedsAudioDemoPrompt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoPopulatedSummary, setAutoPopulatedSummary] = useState<{
    historyAdded: number;
    allergiesAdded: number;
    examFieldsUpdated: number;
    investigationsAdded: number;
    medicationsAdded: number;
  } | null>(null);

  // Editable draft fields
  const [chiefComplaint, setChiefComplaint] = useState(note?.chiefComplaint || '');
  const [hpi, setHpi] = useState(note?.historyOfPresentingIllness || '');
  const [medsSummary, setMedsSummary] = useState(
    note?.medicationsAndAllergiesSummary || ''
  );
  const [assessment, setAssessment] = useState(note?.assessmentDraft || '');
  const [plan, setPlan] = useState(note?.planDraft || '');

  const syncFromNote = (nextNote: ClinicalNote) => {
    setChiefComplaint(nextNote.chiefComplaint);
    setHpi(nextNote.historyOfPresentingIllness);
    setMedsSummary(nextNote.medicationsAndAllergiesSummary);
    setAssessment(nextNote.assessmentDraft);
    setPlan(nextNote.planDraft);
    if (nextNote.rawTranscript) {
      transcriptRef.current = nextNote.rawTranscript;
      setTranscript(nextNote.rawTranscript);
    }
  };

  const processTranscriptWithScribe = async (
    textToProcess: string,
    useDemoFallback = !geminiConfigured,
    audioData?: { audioBase64?: string | null; audioMimeType?: string | null }
  ) => {
    if (!consentConfirmed) {
      setErrorMsg(
        lang === 'ar'
          ? 'موافقة المريض الصريحة مطلوبة قبل التوثيق الذكي.'
          : 'Explicit patient consent is required before running AI Scribe.'
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setNeedsDemoPrompt(false);
    setNeedsAudioDemoPrompt(false);

    try {
      const res = await fetch('/api/ai/scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encounterId: encounter.id,
          patientId: patient.id,
          transcriptText: textToProcess,
          audioBase64: useDemoFallback ? undefined : audioData?.audioBase64,
          audioMimeType: useDemoFallback ? undefined : audioData?.audioMimeType,
          consentConfirmed,
          useDemoFallback,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.geminiMissing) {
          if (!useDemoFallback) {
            return await processTranscriptWithScribe(textToProcess, true, audioData);
          }
          setNeedsDemoPrompt(true);
        }
        if (data.assemblyAiMissing) setNeedsAudioDemoPrompt(true);
        throw new Error(data.error || 'Scribe request failed');
      }
      syncFromNote(data.note);
      if (data.autoPopulated) {
        setAutoPopulatedSummary(data.autoPopulated);
      }
      await onNoteUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Scribe failed');
    } finally {
      setLoading(false);
    }
  };

  const voice = useBilingualVoice(
    (spokenChunk) => {
      const combined = transcriptRef.current.trim()
        ? `${transcriptRef.current.trim()}\n${spokenChunk}`
        : spokenChunk;
      transcriptRef.current = combined;
      setTranscript(combined);
    },
    {
      speakerLabels: true,
      onAutoExtract: async () => {
        if (consentConfirmed) {
          await processTranscriptWithScribe(transcriptRef.current, !geminiConfigured);
        }
      },
    }
  );

  const handleToggleRecording = async () => {
    if (!consentConfirmed) {
      setErrorMsg(
        lang === 'ar'
          ? 'يجب تأكيد موافقة المريض أولاً قبل بدء التسجيل.'
          : 'Explicit patient consent must be confirmed before recording.'
      );
      return;
    }
    setErrorMsg(null);
    if (voice.isRecording) {
      voice.stopCapture();
    } else {
      await voice.startCapture();
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) voice.attachAudioFile(file);
    e.target.value = '';
  };

  const processWithScribe = async (useDemoFallback = false) => {
    await processTranscriptWithScribe(transcript, useDemoFallback, {
      audioBase64: voice.audioBase64,
      audioMimeType: voice.audioMimeType,
    });
  };

  const saveOrApproveNote = async (approve: boolean) => {
    if (!note) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/clinical-notes/${note.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chiefComplaint,
          historyOfPresentingIllness: hpi,
          medicationsAndAllergiesSummary: medsSummary,
          assessmentDraft: assessment,
          planDraft: plan,
          approve,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update note');
      syncFromNote(data);
      await onNoteUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Consent, Bilingual Live Audio Capture & Transcript */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'التسجيل الصوتي الثنائي اللغة (عربي مصري + إنجليزي)'
                  : 'Bilingual Consultation Capture (Arabic & English)'}
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يدعم العربية المصرية والإنجليزية تلقائياً مع استخلاص البيانات فور إيقاف التسجيل'
                  : 'Automatically supports Arabic & English and extracts findings when stopped'}
              </span>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {lang === 'ar'
                ? 'أؤكد الحصول على موافقة المريض الصريحة على تسجيل الحوار الطبي وتوثيقه بمساعدة الذكاء الاصطناعي للمراجعة السريرية.'
                : 'I confirm explicit patient consent was obtained for consultation audio recording and AI-assisted draft documentation.'}
            </span>
          </label>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!voice.isRecording ? (
              <button
                type="button"
                disabled={voice.isTranscribing || loading}
                onClick={handleToggleRecording}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'بدء التسجيل (عربي وإنجليزي)'
                    : 'Start Capture (Arabic & English)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleRecording}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors whitespace-nowrap"
              >
                <Square className="w-4 h-4" />
                <span className="font-mono tabular-nums">
                  {lang === 'ar' ? 'إيقاف' : 'Stop'} ({voice.recordingSeconds}s)
                </span>
              </button>
            )}

            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              <FileAudio className="w-4 h-4" />
              <span>{lang === 'ar' ? 'رفع ملف صوتي' : 'Upload Audio'}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleAudioUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setTranscript(SAMPLE_CONSULTATION_TRANSCRIPT);
                voice.clearAudio();
                setNeedsAudioDemoPrompt(false);
                setErrorMsg(null);
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {lang === 'ar'
                ? 'تحميل حوار خالد خميس التجريبي'
                : 'Load Sample Consultation'}
            </button>
          </div>

          {voice.isTranscribing && (
            <div className="text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2 rounded-lg">
              {lang === 'ar'
                ? 'جاري تحويل التسجيل الصوتي إلى نص وتمييز المتحدثين...'
                : 'Converting consultation audio to text with speaker labels...'}
            </div>
          )}

          {!assemblyAiConfigured && !voice.voiceError && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'يمكنك التحدث أو تحميل ملف صوتي أو استخدام الحوار الجاهز أو الكتابة مباشرة.'
                : 'Speak directly, upload an audio file, load the sample consultation, or type below.'}
            </p>
          )}

          {voice.voiceError && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-2">
              <p>{voice.voiceError}</p>
              {(voice.assemblyAiMissing || needsAudioDemoPrompt) && (
                <button
                  type="button"
                  onClick={async () => {
                    setNeedsAudioDemoPrompt(false);
                    await voice.transcribeAudio(true);
                  }}
                  className="px-3 py-1.5 rounded-md bg-teal-600 text-white text-xs font-semibold"
                >
                  {lang === 'ar'
                    ? 'تجربة مثال صوتي (دكتور ومريض)'
                    : 'Try Sample Audio Consultation'}
                </button>
              )}
            </div>
          )}

          {voice.audioFileName && (
            <div className="text-xs text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <span>
                {lang === 'ar' ? 'ملف صوتي:' : 'Audio clip:'}{' '}
                <span className="font-mono">{voice.audioFileName}</span>
              </span>
              {voice.hasTranscribed && (
                <span className="text-[11px] font-semibold">
                  {lang === 'ar' ? 'تم التفريغ' : 'Transcribed'}
                </span>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {lang === 'ar'
                ? 'نص المحادثة (يدعم العربية المصرية والإنجليزية المختلطة)'
                : 'Consultation Transcript (Egyptian Arabic / English code-switching)'}
            </label>
            <textarea
              rows={8}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'أدخل نص الحوار أو تحدث أو حمل الحوار التجريبي...'
                  : 'Speak, upload audio, or enter bilingual consultation dialogue...'
              }
              className="w-full p-3 text-xs leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 text-slate-900 dark:text-slate-100"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-2">
              <p>{errorMsg}</p>
              {needsDemoPrompt && (
                <button
                  type="button"
                  onClick={() => processWithScribe(true)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium"
                >
                  {lang === 'ar'
                    ? 'تشغيل التوثيق وتعبئة الحقول في الوضع التجريبي'
                    : 'Run Demo Scribe & Auto-Fill'}
                </button>
              )}
              {needsAudioDemoPrompt && (
                <button
                  type="button"
                  onClick={async () => {
                    setNeedsAudioDemoPrompt(false);
                    setErrorMsg(null);
                    await voice.transcribeAudio(true);
                  }}
                  className="px-3 py-1.5 rounded-md bg-teal-600 text-white text-xs font-medium"
                >
                  {lang === 'ar'
                    ? 'تجربة التفريغ الصوتي التجريبي (متحدثين)'
                    : 'Run Demo Audio Transcription'}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={loading || (!transcript.trim() && !voice.audioBase64)}
            onClick={() => processWithScribe(!geminiConfigured)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {loading
                ? lang === 'ar'
                  ? 'جاري استخلاص SOAP وتعبئة الأقسام...'
                  : 'Generating SOAP & Populating Fields...'
                : lang === 'ar'
                ? 'إنشاء مسودة SOAP وتعبئة أقسام الكشف تلقائياً'
                : 'Generate SOAP Note & Auto-Fill Workspace Fields'}
            </span>
          </button>
        </div>
      </div>

      {/* Right: Structured SOAP Output, Auto-Populated Workspace Summary & Verification */}
      <div className="lg:col-span-7 space-y-4">
        {autoPopulatedSummary && (
          <div className="bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-teal-900 dark:text-teal-200">
                {lang === 'ar'
                  ? 'تم استخلاص البيانات وتعبئة الأقسام المرتبطة تلقائياً (تظهر كمسودة للمراجعة)'
                  : 'Auto-Populated Findings Across Workspace (Tagged Amber for Verification)'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => onJumpToTab?.(1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-800 dark:text-slate-200"
              >
                <span>
                  {lang === 'ar' ? 'التاريخ والحساسية:' : 'History & Allergies:'}{' '}
                  +{autoPopulatedSummary.historyAdded + autoPopulatedSummary.allergiesAdded}
                </span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab?.(3)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-800 dark:text-slate-200"
              >
                <span>
                  {lang === 'ar' ? 'الفحص الإكلينيكي:' : 'Exam Fields:'}{' '}
                  +{autoPopulatedSummary.examFieldsUpdated}
                </span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab?.(4)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-800 dark:text-slate-200"
              >
                <span>
                  {lang === 'ar' ? 'التحاليل:' : 'Investigations:'}{' '}
                  +{autoPopulatedSummary.investigationsAdded}
                </span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onJumpToTab?.(5)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-800 dark:text-slate-200"
              >
                <span>
                  {lang === 'ar' ? 'الأدوية والعلاج:' : 'Medications:'}{' '}
                  +{autoPopulatedSummary.medicationsAdded}
                </span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'الملاحظة السريرية المنظمة (SOAP)'
                  : 'Structured Clinical Note (SOAP)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'يتطلب اعتماد الطبيب الصريح قبل اعتباره سجلاً نهائياً'
                  : 'AI draft remains Amber until explicitly verified and approved by physician'}
              </p>
            </div>
            {note ? (
              <VerificationBadge status={note.verificationStatus} lang={lang} />
            ) : (
              <VerificationBadge status="patient_reported" lang={lang} />
            )}
          </div>

          {!note ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {lang === 'ar'
                  ? 'لم يتم إنشاء مسودة توثيق لهذه الزيارة بعد.'
                  : 'No AI-drafted SOAP note generated for this encounter yet.'}
              </p>
              <p className="text-xs text-slate-500">
                {lang === 'ar'
                  ? 'استخدم التسجيل الصوتي الثنائي اللغة أو حمل الحوار التجريبي لإنشاء SOAP وتعبئة الحقول.'
                  : 'Capture bilingual voice or load the sample consultation to generate SOAP and populate History, Exam, Labs, and Medications.'}
              </p>
            </div>
          ) : (
            <>
              {note.uncertainFlags.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? 'تفاصيل غير مؤكدة تتطلب تحقق الطبيب (Amber Flags)'
                        : 'Uncertain Details Flagged for Physician Verification'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {note.uncertainFlags.map((flag) => (
                      <div
                        key={flag.id}
                        className="text-xs bg-white/80 dark:bg-slate-900/80 border border-amber-200/80 dark:border-amber-900 rounded-md p-2.5 flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {flag.field}
                          </div>
                          {flag.excerpt && (
                            <div className="text-slate-600 dark:text-slate-400 italic mt-0.5">
                              {flag.excerpt}
                            </div>
                          )}
                          <div className="text-amber-800 dark:text-amber-300 mt-0.5">
                            {lang === 'ar' ? flag.reasonAr : flag.reason}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded shrink-0 ${
                            flag.resolved
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {flag.resolved
                            ? lang === 'ar'
                              ? 'تم التحقق'
                              : 'Verified'
                            : lang === 'ar'
                            ? 'قيد التحقق'
                            : 'Verify'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'ar' ? 'الشكوى الرئيسية' : 'Chief Complaint (Subjective)'}
                  </label>
                  <input
                    type="text"
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'ar' ? 'تاريخ المرض الحالي (HPI)' : 'History of Presenting Illness (HPI)'}
                  </label>
                  <textarea
                    rows={4}
                    value={hpi}
                    onChange={(e) => setHpi(e.target.value)}
                    className="w-full px-3 py-2 text-xs leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {lang === 'ar'
                      ? 'الأدوية والحساسية المستخلصة'
                      : 'Medications & Allergies Summary'}
                  </label>
                  <textarea
                    rows={2}
                    value={medsSummary}
                    onChange={(e) => setMedsSummary(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {lang === 'ar' ? 'التقييم المبدئي (Assessment)' : 'Assessment Draft'}
                    </label>
                    <textarea
                      rows={3}
                      value={assessment}
                      onChange={(e) => setAssessment(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {lang === 'ar' ? 'خطة العمل المبدئية (Plan)' : 'Plan Draft'}
                    </label>
                    <textarea
                      rows={3}
                      value={plan}
                      onChange={(e) => setPlan(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveOrApproveNote(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {lang === 'ar' ? 'حفظ التعديلات كمسودة' : 'Save Draft Edits'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveOrApproveNote(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? 'اعتماد الملاحظة السريرية (تحويل للأخضر)'
                      : 'Approve & Verify Clinical Note'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
