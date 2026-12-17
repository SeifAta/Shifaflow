import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Download,
  FileAudio,
  FileText,
  HeartPulse,
  Mic,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useBilingualVoice } from '../utils/useBilingualVoice';
import type {
  Allergy,
  DischargeDocument,
  FollowUp,
  Language,
  MedicationOrder,
  Patient,
  RedFlagResponses,
  TriageAssessment,
} from '../types/clinical';
import { AnatomyIllustrationCard } from './AnatomyLibrary';
import { VerificationBadge } from './VerificationBadge';
import { downloadDischargePdf, downloadFollowUpIcs } from '../utils/exportUtils';
import { TRIAGE_LABELS } from '../i18n/translations';

interface IsolatedPortalData {
  patient: Patient;
  allergies: Allergy[];
  medications: MedicationOrder[];
  encounters: Array<{
    id: string;
    encounterDate: string;
    status: string;
    chiefComplaintPatient: string;
    chiefComplaintPatientAr?: string;
    triage: TriageAssessment;
    visitType: string;
  }>;
  dischargeDocuments: DischargeDocument[];
  followUps: FollowUp[];
  investigations: Array<{
    id: string;
    title: string;
    titleAr: string;
    reportDate: string;
    labSource: string;
  }>;
}

interface PatientPortalProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  initialSection?: 'welcome' | 'intake' | 'discharge' | 'followup';
  activePatientMrn?: string;
  assemblyAiConfigured?: boolean;
  onDataMutated: () => Promise<void>;
  onGenerateDemo: () => Promise<void>;
}

const SAMPLE_KHALED_INTAKE_AR =
  'بقالي حوالي أسبوعين أو تلاتة حاسس بتعب وإرهاق مستمر، وبشرب مية كتير جداً وبصحى بالليل أكتر من ٣ مرات للتبول. باخد الجلوكوفاج بس مش متأكد الجرعة ٥٠٠ ولا ١٠٠٠، وعندي حساسية شديدة من البنسلين.';

export function PatientPortal({
  lang,
  onChangeLang,
  initialSection = 'welcome',
  activePatientMrn,
  assemblyAiConfigured = false,
  onDataMutated,
  onGenerateDemo,
}: PatientPortalProps) {
  const [section, setSection] = useState<
    'welcome' | 'intake' | 'triage_result' | 'discharge' | 'followup'
  >(initialSection === 'welcome' ? 'welcome' : initialSection);
  const [patientIdOrMrn, setPatientIdOrMrn] = useState(activePatientMrn || '');
  const [portalData, setPortalData] = useState<IsolatedPortalData | null>(null);
  const [loading, setLoading] = useState(false);
  const [generatingDemo, setGeneratingDemo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Registration modal state
  const [showRegister, setShowRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regAge, setRegAge] = useState(40);
  const [regSex, setRegSex] = useState<'male' | 'female'>('male');
  const [regPhone, setRegPhone] = useState('+20 100 555 ');

  // Intake & Consent State
  const [consentData, setConsentData] = useState(false);
  const [consentAudio, setConsentAudio] = useState(false);
  const [symptomText, setSymptomText] = useState('');
  const [medsText, setMedsText] = useState('');
  const [allergyText, setAllergyText] = useState('');
  const [pmhText, setPmhText] = useState('');
  const [contactPref, setContactPref] = useState<'whatsapp' | 'sms' | 'email' | 'portal'>('whatsapp');
  const [redFlags, setRedFlags] = useState<RedFlagResponses>({
    chestPainWithSweatingOrDyspnea: 'unanswered',
    strokeSignsFacialDroopWeaknessSpeech: 'unanswered',
    severeBreathingDifficultyOrCyanosis: 'unanswered',
    alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'unanswered',
    severeHyperglycemiaVomitingConfusion: 'unanswered',
  });
  const [triageResult, setTriageResult] = useState<TriageAssessment | null>(null);
  const [reportFileName, setReportFileName] = useState<string | null>(null);
  const [reportUploadSuccess, setReportUploadSuccess] = useState(false);
  const [scribeExtracting, setScribeExtracting] = useState(false);
  const [needsScribeDemoPrompt, setNeedsScribeDemoPrompt] = useState(false);
  const [needsAudioDemoPrompt, setNeedsAudioDemoPrompt] = useState(false);
  const [extractedSoapPreview, setExtractedSoapPreview] = useState<{
    chiefComplaint: string;
    chiefComplaintAr: string;
    historyOfPresentingIllness: string;
    associatedSymptoms: string[];
    soapSummaryEn: string;
    soapSummaryAr: string;
    uncertainFlags: Array<{
      id: string;
      field: string;
      excerpt: string;
      reason: string;
      reasonAr: string;
      resolved: boolean;
    }>;
    modelUsed: string;
  } | null>(null);

  const voice = useBilingualVoice(
    (spokenChunk) => {
      setSymptomText((prev) => (prev ? `${prev} ${spokenChunk}` : spokenChunk));
    },
    { speakerLabels: false }
  );

  // 48h Follow-up state
  const [fuTrajectory, setFuTrajectory] = useState<'improved' | 'unchanged' | 'worsened'>('worsened');
  const [fuAdherence, setFuAdherence] = useState<'yes' | 'partially' | 'no'>('yes');
  const [fuSideEffects, setFuSideEffects] = useState('');
  const [fuNewSymptoms, setFuNewSymptoms] = useState('');
  const [fuEmergency, setFuEmergency] = useState(false);
  const [fuSubmittedResult, setFuSubmittedResult] = useState<FollowUp | null>(null);

  const loadPatient = async (identifier: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/portal/patient/${encodeURIComponent(identifier.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load patient record');
      setPortalData(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activePatientMrn) {
      setPatientIdOrMrn(activePatientMrn);
      loadPatient(activePatientMrn);
    }
  }, [activePatientMrn]);

  useEffect(() => {
    if (initialSection !== 'welcome') {
      setSection(initialSection);
    }
  }, [initialSection]);

  const handleGenerateExampleDemo = async () => {
    setGeneratingDemo(true);
    setErrorMsg(null);
    try {
      await onGenerateDemo();
      setPatientIdOrMrn('MRN-2026-0104');
      await loadPatient('MRN-2026-0104');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate demo case');
    } finally {
      setGeneratingDemo(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regPhone.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: regName,
          fullNameAr: regName,
          age: regAge,
          sex: regSex,
          phone: regPhone,
          preferredLanguage: lang,
          contactPreference: 'whatsapp',
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || 'Registration failed');
      setPatientIdOrMrn(created.mrn);
      await loadPatient(created.mrn);
      await onDataMutated();
      setShowRegister(false);
      setSection('intake');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration error');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleVoiceCapture = async () => {
    if (!consentAudio) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى الموافقة على التسجيل الصوتي أولاً.'
          : 'Please accept audio recording consent first.'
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

  const handleTransformIntakeToSoap = async (useDemoFallback = false) => {
    if (!symptomText.trim() && !voice.audioBase64) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى تسجيل أو كتابة الأعراض أولاً بالعربية أو الإنجليزية.'
          : 'Please record or type your symptoms in Arabic or English first.'
      );
      return;
    }
    setScribeExtracting(true);
    setErrorMsg(null);
    setNeedsScribeDemoPrompt(false);
    setNeedsAudioDemoPrompt(false);
    try {
      const res = await fetch('/api/portal/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcriptText: symptomText,
          audioBase64: useDemoFallback ? undefined : voice.audioBase64,
          audioMimeType: useDemoFallback ? undefined : voice.audioMimeType,
          useDemoFallback,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.geminiMissing) setNeedsScribeDemoPrompt(true);
        if (data.assemblyAiMissing) setNeedsAudioDemoPrompt(true);
        throw new Error(data.error || 'AI Scribe extraction failed');
      }
      if (data.transcript && !symptomText.trim()) {
        setSymptomText(data.transcript);
      }
      if (data.medicationsText) setMedsText(data.medicationsText);
      if (data.allergiesText) setAllergyText(data.allergiesText);
      if (data.pastMedicalHistoryText) setPmhText(data.pastMedicalHistoryText);
      setExtractedSoapPreview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Extraction error');
    } finally {
      setScribeExtracting(false);
    }
  };

  const handleIntakeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalData) return;
    if (!consentData) {
      setErrorMsg(
        lang === 'ar'
          ? 'الموافقة على جمع البيانات الصحية مطلوبة للمتابعة.'
          : 'Consent to health data collection is required before submitting.'
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/portal/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: portalData.patient.id,
          language: lang,
          consentDataCollection: consentData,
          consentAudioRecording: consentAudio,
          chiefComplaintPatient: extractedSoapPreview?.chiefComplaint || symptomText,
          intakeVoiceOrText: symptomText,
          newMedicationsText: medsText,
          newAllergyText: allergyText,
          pastMedicalHistoryText: pmhText,
          contactPreference: contactPref,
          redFlagResponses: redFlags,
          extractedSoapNote: extractedSoapPreview,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Intake submission failed');
      setTriageResult(data.triage);
      await loadPatient(portalData.patient.mrn);
      await onDataMutated();
      setSection('triage_result');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setLoading(false);
    }
  };

  const handlePortalReportUpload = async (
    e: React.ChangeEvent<HTMLInputElement> | null,
    useSample = false
  ) => {
    if (!portalData) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      let fileBase64: string | undefined;
      let fileMimeType: string | undefined;
      let fileName = 'patient_uploaded_lab_report.pdf';

      if (e?.target?.files?.[0]) {
        const f = e.target.files[0];
        fileName = f.name;
        fileMimeType = f.type || 'application/pdf';
        fileBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            resolve(String(reader.result || '').split(',')[1] || '');
          reader.readAsDataURL(f);
        });
      }

      setReportFileName(fileName);
      const res = await fetch('/api/ai/analyze-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: portalData.patient.id,
          encounterId: portalData.encounters[0]?.id,
          fileBase64: useSample ? undefined : fileBase64,
          fileMimeType: useSample ? undefined : fileMimeType,
          fileName,
          reportText: useSample
            ? 'Al-Mokhtabar Labs | HbA1c: 8.6% | Fasting Glucose: 214 mg/dL | Serum Creatinine: 1.05 mg/dL | eGFR: 79 mL/min/1.73m2'
            : undefined,
          useDemoFallback: useSample,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Report upload failed');
      setReportUploadSuccess(true);
      await loadPatient(portalData.patient.mrn);
      await onDataMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Report upload failed');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalData) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      let targetFu =
        portalData.followUps.find((f) => f.status === 'pending') ||
        portalData.followUps[0];

      if (!targetFu && portalData.encounters[0]) {
        const trigRes = await fetch('/api/follow-ups/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            encounterId: portalData.encounters[0].id,
            patientId: portalData.patient.id,
          }),
        });
        targetFu = await trigRes.json();
      }
      if (!targetFu) {
        throw new Error('No encounter found to attach 48-hour follow-up.');
      }

      const res = await fetch(`/api/follow-ups/${targetFu.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptomTrajectory: fuTrajectory,
          followedInstructions: fuAdherence,
          sideEffects: fuSideEffects,
          newSymptoms: fuNewSymptoms,
          emergencySymptomsReported: fuEmergency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Follow-up submission failed');
      setFuSubmittedResult(data);
      await loadPatient(portalData.patient.mrn);
      await onDataMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setLoading(false);
    }
  };

  const latestDischarge = portalData?.dischargeDocuments[0];

  const redFlagQuestions: Array<{
    key: keyof RedFlagResponses;
    en: string;
    ar: string;
  }> = [
    {
      key: 'chestPainWithSweatingOrDyspnea',
      en: 'Do you have severe or persistent chest pain, especially with sweating or shortness of breath?',
      ar: 'هل تعاني من ألم شديد أو مستمر في الصدر خاصة مع تعرق أو ضيق في التنفس؟',
    },
    {
      key: 'strokeSignsFacialDroopWeaknessSpeech',
      en: 'Have you noticed new facial drooping, weakness/numbness on one side, or sudden difficulty speaking?',
      ar: 'هل لاحظت ميلاً مفاجئاً بالوجه أو ضعفاً في أحد جانبي الجسم أو صعوبة مفاجئة في الكلام؟',
    },
    {
      key: 'severeBreathingDifficultyOrCyanosis',
      en: 'Are you experiencing severe difficulty breathing, bluish lips, or feeling unable to catch your breath?',
      ar: 'هل تعاني من صعوبة شديدة في التنفس أو ازرقاق في الشفتين؟',
    },
    {
      key: 'alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis',
      en: 'Any fainting/confusion, severe allergic swelling, major bleeding, or high fever with rigors?',
      ar: 'هل يوجد إغماء أو تشوش، أو تورم تحسسي شديد، أو نزيف حاد، أو حرارة مرتفعة مع رعشة؟',
    },
    {
      key: 'severeHyperglycemiaVomitingConfusion',
      en: 'If diabetic: persistent vomiting, confusion, or blood sugar above 350 mg/dL?',
      ar: 'لمرضى السكري: هل يوجد قيء مستمر أو تشوش أو ارتفاع السكر فوق ٣٥٠؟',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-24">
      {/* Patient Portal Mobile-Friendly Sub-Nav */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'بوابة المريض المرافقة — شفاء فلو'
                : 'ShifaFlow Patient Companion Portal'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {portalData
                ? `${lang === 'ar' ? portalData.patient.fullNameAr : portalData.patient.fullName} · ${portalData.patient.mrn}`
                : lang === 'ar'
                ? 'وصول آمن ومعزول لملفك الصحي فقط'
                : 'Isolated patient-only access (no clinician internal notes exposed)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'welcome', en: 'ID & Welcome', ar: 'الترحيب والهوية' },
              { id: 'intake', en: 'Intake & Screening', ar: 'التسجيل والفرز' },
              { id: 'discharge', en: 'Discharge Card', ar: 'بطاقة الخروج' },
              { id: 'followup', en: '48h Follow-up', ar: 'متابعة ٤٨ ساعة' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                section === tab.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {lang === 'ar' ? tab.ar : tab.en}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* SECTION 1: Welcome & Patient Identification */}
      {section === 'welcome' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'أهلاً بك في عيادة الباطنة — شفاء فلو'
                  : 'Welcome to ShifaFlow General Internal Medicine'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {lang === 'ar'
                  ? 'اختر لغتك المفضلة وأدخل رقم ملفك التجريبي للبدء في تسجيل الأعراض، رفع التحاليل، أو متابعة خطة علاجك.'
                  : 'Select your preferred language and enter your demo Patient ID to complete intake, upload prior lab reports, or view your approved discharge instructions.'}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold border transition-colors ${
                  lang === 'ar'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                العربية (مصر)
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold border transition-colors ${
                  lang === 'en'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                English
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label
                htmlFor="portal-mrn-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                {lang === 'ar'
                  ? 'الرقم الطبي للمريض (Patient ID / MRN)'
                  : 'Patient ID / MRN'}
              </label>
              <div className="flex gap-2">
                <input
                  id="portal-mrn-input"
                  type="text"
                  value={patientIdOrMrn}
                  onChange={(e) => setPatientIdOrMrn(e.target.value)}
                  placeholder={lang === 'ar' ? 'أدخل رقم الملف أو سجّل مريضاً جديداً' : 'Enter MRN or register below'}
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={loading || !patientIdOrMrn.trim()}
                  onClick={() => loadPatient(patientIdOrMrn)}
                  className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {lang === 'ar' ? 'فتح الملف' : 'Load Record'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRegister((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:opacity-90"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ar' ? 'تسجيل مريض جديد' : 'Register New Patient'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={generatingDemo}
                  onClick={handleGenerateExampleDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {generatingDemo
                      ? '...'
                      : lang === 'ar'
                      ? 'إنشاء حالة تجريبية (خالد خميس)'
                      : 'Generate Example Demo (Khaled Khamis)'}
                  </span>
                </button>
              </div>
            </div>

            {showRegister && (
              <form
                onSubmit={handleRegister}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'ar' ? 'تسجيل ملف مريض افتراضي جديد' : 'New Patient Registration'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      placeholder={lang === 'ar' ? 'مثال: خالد خميس' : 'e.g. Khaled Khamis'}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                    </label>
                    <input
                      id="reg-phone"
                      type="text"
                      required
                      placeholder="+20 100 555 0194"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-age"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'ar' ? 'العمر (بالسنوات)' : 'Age (Years)'}
                    </label>
                    <input
                      id="reg-age"
                      type="number"
                      min={18}
                      max={110}
                      required
                      value={regAge}
                      onChange={(e) => setRegAge(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-sex"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {lang === 'ar' ? 'النوع' : 'Sex'}
                    </label>
                    <select
                      id="reg-sex"
                      value={regSex}
                      onChange={(e) => setRegSex(e.target.value as 'male' | 'female')}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="male">{lang === 'ar' ? 'ذكر' : 'Male'}</option>
                      <option value="female">{lang === 'ar' ? 'أنثى' : 'Female'}</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white"
                >
                  {lang === 'ar' ? 'إنشاء الملف والبدء' : 'Create & Start Intake'}
                </button>
              </form>
            )}
          </div>

          <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
              <ShieldCheck className="w-5 h-5" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'ملخص ملفك الحالي' : 'Your Portal Summary'}
              </h4>
            </div>
            {portalData ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {lang === 'ar'
                      ? portalData.patient.fullNameAr
                      : portalData.patient.fullName}
                  </div>
                  <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                    {portalData.patient.mrn} · {portalData.patient.age}{' '}
                    {lang === 'ar' ? 'سنة' : 'yrs'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">
                    {lang === 'ar' ? 'الحساسيات المسجلة:' : 'Recorded Allergies:'}
                  </span>
                  <div className="font-medium text-rose-700 dark:text-rose-300">
                    {portalData.allergies
                      .map((a) => (lang === 'ar' ? a.substanceAr : a.substance))
                      .join(' · ') || (lang === 'ar' ? 'لا يوجد' : 'None')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('intake')}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                >
                  {lang === 'ar'
                    ? 'بدء تسجيل الأعراض والفحص المبدئي'
                    : 'Start Symptom Intake & Screening'}
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  {lang === 'ar'
                    ? 'لم يتم فتح أي ملف مريض بعد. يمكنك تسجيل مريض جديد، أو إدخال الرقم الطبي، أو إنشاء الحالة التجريبية عند الرغبة.'
                    : 'No patient record loaded yet. Register a new patient, enter an existing MRN, or click "Generate Example Demo" to explore a sample case.'}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                  >
                    {lang === 'ar' ? 'تسجيل مريض جديد الآن' : 'Register New Patient'}
                  </button>
                  <button
                    type="button"
                    disabled={generatingDemo}
                    onClick={handleGenerateExampleDemo}
                    className="w-full py-2.5 px-4 rounded-xl border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                  >
                    {lang === 'ar'
                      ? 'إنشاء حالة تجريبية (خالد خميس)'
                      : 'Generate Example Demo (Khaled Khamis)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'intake' && !portalData && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
            {lang === 'ar'
              ? 'يرجى تسجيل مريض أو تحميل ملف أولاً قبل بدء تسجيل الأعراض.'
              : 'Please register a patient or load/generate a patient record first before starting intake.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setSection('welcome')}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
            >
              {lang === 'ar' ? 'العودة للترحيب والتسجيل' : 'Go to ID & Welcome'}
            </button>
            <button
              type="button"
              disabled={generatingDemo}
              onClick={handleGenerateExampleDemo}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
            >
              {lang === 'ar'
                ? 'إنشاء حالة تجريبية (خالد خميس)'
                : 'Generate Example Demo (Khaled Khamis)'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: Consent, Symptom Intake, Red-Flag Screening & Report Upload */}
      {section === 'intake' && portalData && (
        <form onSubmit={handleIntakeSubmit} className="space-y-6">
          {/* Consent */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? '١. الموافقة المستنيرة على جمع البيانات والتسجيل'
                : '1. Explicit Consent for Data Collection & Voice Intake'}
            </h3>
            <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentData}
                onChange={(e) => setConsentData(e.target.checked)}
                className="mt-1 w-4 h-4 accent-teal-600"
              />
              <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {lang === 'ar'
                  ? 'أوافق على جمع وتخزين الأعراض والتاريخ المرضي والتقارير الطبية المرفوعة لغرض التقييم الطبي ضمن العيادة (نموذج تجريبي يراعي مبادئ قانون حماية البيانات رقم ١٥١ لسنة ٢٠٢٠).'
                  : 'I consent to collection and review of my symptom intake, history, and uploaded reports for outpatient consultation (academic prototype aligned with Egypt PDPL Law No. 151/2020 principles).'}
              </span>
            </label>
            <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAudio}
                onChange={(e) => setConsentAudio(e.target.checked)}
                className="mt-1 w-4 h-4 accent-teal-600"
              />
              <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {lang === 'ar'
                  ? 'أوافق اختيارياً على تسجيل الصوت أو الإملاء الصوتي أثناء وصف الأعراض ومساعدة الطبيب في التوثيق.'
                  : 'Optional: I consent to voice recording/dictation during symptom intake and consultation scribing.'}
              </span>
            </label>
          </div>

          {/* Symptom Intake AI Scribe (Bilingual Egyptian Arabic & English) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'ar'
                    ? '٢. المساعد الصوتي الذكي لتسجيل الأعراض (عربي مصري + إنجليزي)'
                    : '2. Bilingual Symptom Intake AI Scribe (Egyptian Arabic & English)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'تحدث أو اكتب بالعربية المصرية أو الإنجليزية، ثم حوّل الحديث تلقائياً إلى ملخص SOAP مع تعبئة الحقول.'
                    : 'Speak or type in Egyptian Arabic, English, or mixed speech — audio is transcribed via AssemblyAI and auto-filled into SOAP fields.'}
                </p>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mt-0.5">
                  {assemblyAiConfigured
                    ? lang === 'ar'
                      ? 'تفريغ الصوت جاهز عبر AssemblyAI'
                      : 'AssemblyAI Audio Ready'
                    : lang === 'ar'
                    ? 'يلزم إضافة ASSEMBLYAI_API_KEY في Secrets لتفريغ الصوت'
                    : 'ASSEMBLYAI_API_KEY needed in Secrets for live audio'}
                </span>
              </div>
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => voice.setSpeechLang('ar-EG')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                    voice.speechLang === 'ar-EG'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  مصري (ar-EG)
                </button>
                <button
                  type="button"
                  onClick={() => voice.setSpeechLang('en-US')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                    voice.speechLang === 'en-US'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  English (en-US)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!voice.isRecording ? (
                <button
                  type="button"
                  disabled={voice.isTranscribing}
                  onClick={handleToggleVoiceCapture}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Mic className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? `تحدث الآن (${voice.speechLang === 'ar-EG' ? 'عربي مصري' : 'إنجليزي'})`
                      : `Start Voice Input (${voice.speechLang})`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVoiceCapture}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700"
                >
                  <Square className="w-4 h-4" />
                  <span className="font-mono tabular-nums">
                    {lang === 'ar' ? 'إيقاف التسجيل' : 'Stop Voice'} ({voice.recordingSeconds}s)
                  </span>
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <FileAudio className="w-4 h-4" />
                <span>{lang === 'ar' ? 'رفع تسجيل صوتي' : 'Upload Voice Clip'}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) voice.attachAudioFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setSymptomText(SAMPLE_KHALED_INTAKE_AR);
                  voice.clearAudio();
                  setNeedsAudioDemoPrompt(false);
                }}
                className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {lang === 'ar'
                  ? 'تحميل مثال خالد خميس الصوتي'
                  : 'Load Khaled Khamis Bilingual Sample'}
              </button>
            </div>

            {voice.isTranscribing && (
              <div className="text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2 rounded-lg">
                {lang === 'ar'
                  ? 'جاري تفريغ الصوت عبر AssemblyAI...'
                  : 'Transcribing audio via AssemblyAI...'}
              </div>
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
                      ? 'تجربة التفريغ الصوتي التجريبي'
                      : 'Run Demo Audio Transcription'}
                  </button>
                )}
              </div>
            )}

            {voice.audioFileName && (
              <div className="text-xs font-mono text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3 py-1.5 rounded-lg flex flex-wrap items-center justify-between gap-2">
                <span>{voice.audioFileName}</span>
                {voice.transcribedBy && (
                  <span className="text-[11px] font-sans font-semibold">
                    {lang === 'ar'
                      ? `تم التفريغ (${voice.transcribedBy})`
                      : `Transcribed (${voice.transcribedBy})`}
                  </span>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="patient-symptom-transcript"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {lang === 'ar'
                  ? 'نص الأعراض (يمكنك الكتابة أو التعديل بالعربية المصرية والإنجليزية معاً)'
                  : 'Bilingual Symptom Transcript (Egyptian Arabic & English)'}
              </label>
              <textarea
                id="patient-symptom-transcript"
                rows={4}
                required
                value={symptomText}
                onChange={(e) => setSymptomText(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مثال: بقالي أسبوعين حاسس بتعب وعطش شديد وباخد Glucophage...'
                    : 'Example: بقالي أسبوعين حاسس بتعب وباخد Glucophage and Ramipril...'
                }
                className="w-full p-3 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={scribeExtracting || (!symptomText.trim() && !voice.audioBase64)}
                onClick={() => handleTransformIntakeToSoap(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#0F2942] dark:bg-blue-600 text-white hover:opacity-95 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {scribeExtracting
                    ? lang === 'ar'
                      ? 'جاري التحويل لـ SOAP واستخلاص الحقول...'
                      : 'Extracting SOAP & Filling Fields...'
                    : lang === 'ar'
                    ? 'تحويل إلى SOAP وتعبئة الحقول تلقائياً'
                    : 'Transform to SOAP & Auto-Fill Fields'}
                </span>
              </button>

              {needsScribeDemoPrompt && (
                <button
                  type="button"
                  onClick={() => handleTransformIntakeToSoap(true)}
                  className="px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-teal-600 text-white"
                >
                  {lang === 'ar'
                    ? 'تشغيل الاستخلاص الثنائي اللغة التجريبي'
                    : 'Run Bilingual Demo Extraction'}
                </button>
              )}
            </div>

            {extractedSoapPreview && (
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-blue-900 dark:text-blue-200">
                    {lang === 'ar'
                      ? 'مسودة SOAP المستخرجة تلقائياً (تم تعبئة الحقول أدناه)'
                      : 'AI-Extracted SOAP Intake Preview (Fields Auto-Filled Below)'}
                  </span>
                  <VerificationBadge status="patient_reported" lang={lang} compact />
                </div>
                <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                  {lang === 'ar'
                    ? extractedSoapPreview.soapSummaryAr
                    : extractedSoapPreview.soapSummaryEn}
                </p>
                {extractedSoapPreview.uncertainFlags.length > 0 && (
                  <div className="text-amber-800 dark:text-amber-300 font-medium">
                    {lang === 'ar'
                      ? 'ملاحظة للمراجعة: '
                      : 'Flagged for physician confirmation: '}
                    {extractedSoapPreview.uncertainFlags
                      .map((f) => (lang === 'ar' ? f.reasonAr : f.reason))
                      .join(' · ')}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'الأدوية الحالية' : 'Current Medications'}
                </label>
                <input
                  type="text"
                  value={medsText}
                  onChange={(e) => setMedsText(e.target.value)}
                  placeholder="e.g. Glucophage, Ramipril"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'حساسية أدوية أو أطعمة' : 'Medication / Food Allergies'}
                </label>
                <input
                  type="text"
                  value={allergyText}
                  onChange={(e) => setAllergyText(e.target.value)}
                  placeholder="e.g. Penicillin"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'أمراض مزمنة سابقة' : 'Medical History'}
                </label>
                <input
                  type="text"
                  value={pmhText}
                  onChange={(e) => setPmhText(e.target.value)}
                  placeholder="e.g. Type 2 Diabetes, Hypertension"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'ar' ? 'وسيلة التواصل المفضلة' : 'Contact Preference'}
                </label>
                <select
                  value={contactPref}
                  onChange={(e) =>
                    setContactPref(
                      e.target.value as 'whatsapp' | 'sms' | 'email' | 'portal'
                    )
                  }
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                  <option value="email">Email</option>
                  <option value="portal">Patient Portal</option>
                </select>
              </div>
            </div>
          </div>

          {/* Deterministic Red-Flag Screening */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? '٣. فحص علامات الخطورة المبدئي (قواعد أمان ثابتة)'
                  : '3. Preliminary Red-Flag Screening (Rule-Based)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'ar'
                  ? 'هذا فحص أمان مبدئي وليس تشخيصاً. الأسئلة بدون إجابة لا تُعتبر سلبية.'
                  : 'Preliminary safety screen, not diagnosis. Unanswered items are never treated as negative.'}
              </p>
            </div>

            <div className="space-y-3">
              {redFlagQuestions.map((q) => (
                <div
                  key={q.key}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {lang === 'ar' ? q.ar : q.en}
                  </span>
                  <div className="inline-flex p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shrink-0">
                    {(
                      [
                        { v: 'no', en: 'No', ar: 'لا' },
                        { v: 'yes', en: 'Yes', ar: 'نعم' },
                        { v: 'unanswered', en: 'Unsure', ar: 'غير متأكد' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          setRedFlags((prev) => ({ ...prev, [q.key]: opt.v }))
                        }
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                          redFlags[q.key] === opt.v
                            ? opt.v === 'yes'
                              ? 'bg-rose-600 text-white'
                              : opt.v === 'no'
                              ? 'bg-slate-900 dark:bg-blue-600 text-white'
                              : 'bg-amber-500 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'ar' ? opt.ar : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Previous Report Upload */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? '٤. رفع تقارير تحاليل سابقة (اختياري)'
                : '4. Upload Previous Lab / Investigation Report (Optional)'}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{lang === 'ar' ? 'اختيار ملف PDF أو صورة' : 'Choose PDF / Image'}</span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => handlePortalReportUpload(e, false)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => handlePortalReportUpload(null, true)}
                className="px-3.5 py-2.5 text-xs font-medium rounded-xl border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30"
              >
                {lang === 'ar'
                  ? 'رفع تقرير HbA1c ووظائف الكلى التجريبي'
                  : 'Upload Sample HbA1c & Renal Report'}
              </button>
            </div>
            {reportUploadSuccess && (
              <div className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? `تم رفع وتحليل التقرير (${reportFileName}) وإرساله للطبيب للمراجعة.`
                    : `Uploaded & parsed (${reportFileName}) — queued amber for clinician verification.`}
                </span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-6 rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-50 transition-colors"
          >
            {loading
              ? lang === 'ar'
                ? 'جاري تقييم الفرز المبدئي...'
                : 'Evaluating Deterministic Triage...'
              : lang === 'ar'
              ? 'إرسال البيانات وعرض نتيجة الفرز المبدئي'
              : 'Submit Intake & View Preliminary Triage Result'}
          </button>
        </form>
      )}

      {/* SECTION 3: Preliminary Triage Result */}
      {section === 'triage_result' && triageResult && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'نتيجة الفرز المبدئي' : 'Preliminary Screening Result'}
            </h3>
            <VerificationBadge status="patient_reported" lang={lang} />
          </div>

          <div
            className={`p-5 rounded-xl border ${
              triageResult.urgency === 'emergency'
                ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                : triageResult.urgency === 'incomplete'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100'
            }`}
          >
            <div className="flex items-center gap-2 text-base font-bold">
              {triageResult.urgency === 'emergency' ? (
                <AlertOctagon className="w-5 h-5 text-rose-600" />
              ) : (
                <ClipboardList className="w-5 h-5" />
              )}
              <span>{TRIAGE_LABELS[triageResult.urgency][lang]}</span>
            </div>
            <p className="text-xs mt-2 leading-relaxed">
              {lang === 'ar' ? triageResult.disclaimerAr : triageResult.disclaimer}
            </p>
            {triageResult.emergencyInstructions && (
              <p className="text-sm font-bold mt-3">
                {lang === 'ar'
                  ? triageResult.emergencyInstructionsAr
                  : triageResult.emergencyInstructions}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setSection('discharge')}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
            >
              {lang === 'ar' ? 'عرض بطاقات الخروج' : 'View Discharge Cards'}
            </button>
            <button
              type="button"
              onClick={() => setSection('followup')}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
            >
              {lang === 'ar' ? 'متابعة ٤٨ ساعة' : 'Go to 48-Hour Follow-up'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 4: Approved Discharge Card Access */}
      {section === 'discharge' && (
        <div className="space-y-5">
          {!latestDischarge ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'ar'
                  ? 'لا توجد بطاقة خروج معتمدة بعد'
                  : 'No Physician-Approved Discharge Card Available Yet'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'ar'
                  ? 'تظهر بطاقة الخروج هنا فقط بعد أن يراجع الطبيب الخطة ويعتمدها رسمياً.'
                  : 'Discharge cards appear here only after the physician signs and approves the encounter in Tab 6.'}
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'ar'
                      ? 'بطاقة الخروج المعتمدة من الطبيب'
                      : 'Physician-Approved Discharge Card'}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {lang === 'ar'
                      ? latestDischarge.patientNameAr
                      : latestDischarge.patientName}{' '}
                    · {latestDischarge.visitDate} · {latestDischarge.approvedByPhysician}
                  </p>
                </div>
                <VerificationBadge status="clinician_verified" lang={lang} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-7 space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 mb-1">
                      {lang === 'ar' ? 'ملخص الزيارة' : 'Visit Summary'}
                    </h4>
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {lang === 'ar'
                        ? latestDischarge.summaryAr
                        : latestDischarge.summaryEn}
                    </p>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 mb-2">
                      {lang === 'ar' ? 'جدول الأدوية المعتمد' : 'Medication Schedule'}
                    </h4>
                    <div className="space-y-2">
                      {latestDischarge.medicationSchedule.map((med, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs"
                        >
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {med.name} — {med.dose}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {med.frequency} · {med.duration}
                          </div>
                          <div className="text-slate-500 mt-0.5">{med.instructions}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-5 space-y-4">
                  <AnatomyIllustrationCard
                    illustration={latestDischarge.anatomyIllustration}
                    lang={lang}
                  />
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-1.5">
                    <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                      {lang === 'ar'
                        ? 'علامات تستدعي التوجه للطوارئ فوراً:'
                        : 'Warning Signs — Seek Immediate Care:'}
                    </div>
                    <ul className="text-[11px] text-rose-800 dark:text-rose-300 list-disc ps-4 space-y-1">
                      {(lang === 'ar'
                        ? latestDischarge.warningSignsAr
                        : latestDischarge.warningSignsEn
                      ).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'ar'
                    ? latestDischarge.followUpInstructionsAr
                    : latestDischarge.followUpInstructionsEn}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDischargePdf(latestDischarge)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تحميل PDF' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFollowUpIcs(latestDischarge)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حفظ الموعد (.ics)' : 'Add to Calendar'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: Simulated 48-Hour Follow-up Check-in */}
      {section === 'followup' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {!portalData ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                {lang === 'ar'
                  ? 'يرجى تسجيل مريض أو تحميل ملف أولاً لتقديم متابعة ٤٨ ساعة.'
                  : 'Please register, load an MRN, or generate the example demo case first to submit a 48-hour follow-up.'}
              </p>
              <button
                type="button"
                onClick={() => setSection('welcome')}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
              >
                {lang === 'ar' ? 'العودة للترحيب والهوية' : 'Go to ID & Welcome'}
              </button>
            </div>
          ) : (
            <>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'متابعة الحالة بعد ٤٨ ساعة من الزيارة'
                : '48-Hour Post-Visit Follow-up Check-in'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'يتم حفظ إجابتك في السجل الزمني وإرسال تنبيه فوري لفريق العيادة عند وجود أعراض متفاقمة أو خطيرة.'
                : 'Updates your longitudinal timeline and triggers immediate staff alerts or emergency instructions if worsening/red-flag symptoms are reported.'}
            </p>
          </div>

          <form onSubmit={handleFollowUpSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'ar'
                  ? '١. هل تحسنت الأعراض أم بقيت كما هي أم ساءت؟'
                  : '1. Have your symptoms improved, remained unchanged, or worsened?'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { v: 'improved', en: 'Improved', ar: 'تحسنت' },
                    { v: 'unchanged', en: 'Unchanged', ar: 'كما هي' },
                    { v: 'worsened', en: 'Worsened', ar: 'ساءت / تدهورت' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setFuTrajectory(opt.v)}
                    className={`py-2.5 px-3 text-xs font-semibold rounded-xl border transition-colors ${
                      fuTrajectory === opt.v
                        ? opt.v === 'worsened'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-teal-600 text-white border-teal-600'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {lang === 'ar' ? opt.ar : opt.en}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {lang === 'ar'
                  ? '٢. هل التزمت بتعليمات العلاج والأدوية؟'
                  : '2. Have you followed the treatment instructions?'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { v: 'yes', en: 'Yes', ar: 'نعم' },
                    { v: 'partially', en: 'Partially', ar: 'جزئياً' },
                    { v: 'no', en: 'No', ar: 'لا' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setFuAdherence(opt.v)}
                    className={`py-2 px-3 text-xs font-medium rounded-xl border ${
                      fuAdherence === opt.v
                        ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {lang === 'ar' ? opt.ar : opt.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'ar'
                    ? '٣. هل لاحظت أي آثار جانبية للأدوية؟'
                    : '3. Have you experienced any side effects?'}
                </label>
                <input
                  type="text"
                  value={fuSideEffects}
                  onChange={(e) => setFuSideEffects(e.target.value)}
                  placeholder={lang === 'ar' ? 'لا يوجد / اذكرها...' : 'None / describe...'}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'ar'
                    ? '٤. هل ترغب في الإبلاغ عن أي أعراض جديدة؟'
                    : '4. Would you like to report any new symptoms?'}
                </label>
                <input
                  type="text"
                  value={fuNewSymptoms}
                  onChange={(e) => setFuNewSymptoms(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: دوخة متزايدة أو ضيق تنفس...'
                      : 'e.g. worsening dizziness or chest tightness...'
                  }
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 cursor-pointer">
              <input
                type="checkbox"
                checked={fuEmergency}
                onChange={(e) => setFuEmergency(e.target.checked)}
                className="w-4 h-4 accent-rose-600"
              />
              <span className="text-xs font-medium text-rose-900 dark:text-rose-200">
                {lang === 'ar'
                  ? 'أعاني من أعراض طارئة (ألم صدر / ضيق تنفس / دوخة شديدة أو تشوش)'
                  : 'I am experiencing urgent warning symptoms (chest pain, breathing difficulty, or severe dizziness/confusion)'}
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-blue-500"
            >
              {loading
                ? '...'
                : lang === 'ar'
                ? 'إرسال متابعة ٤٨ ساعة'
                : 'Submit 48-Hour Check-in'}
            </button>
          </form>

          {fuSubmittedResult && (
            <div
              className={`p-4 rounded-xl border ${
                fuSubmittedResult.status === 'escalated'
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
              }`}
            >
              <div className="text-sm font-bold">
                {fuSubmittedResult.status === 'escalated'
                  ? lang === 'ar'
                    ? 'تم تفعيل بروتوكول التصعيد الطبي!'
                    : 'Clinical Escalation Triggered!'
                  : lang === 'ar'
                  ? 'تم تسجيل متابعتك بنجاح'
                  : 'Follow-up Recorded'}
              </div>
              {fuSubmittedResult.escalationGuidance && (
                <p className="text-xs mt-1.5 leading-relaxed font-medium">
                  {lang === 'ar'
                    ? fuSubmittedResult.escalationGuidanceAr
                    : fuSubmittedResult.escalationGuidance}
                </p>
              )}
            </div>
          )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
