import { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Download,
  FileAudio,
  FileText,
  HeartPulse,
  Mic,
  PhoneCall,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  UserCheck,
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
import { PATIENT_TRIAGE_LABELS } from '../i18n/translations';
import {
  getComplaintRecommendations,
  type QuickItem,
} from '../utils/symptomRecommendations';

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
  geminiConfigured?: boolean;
  assemblyAiConfigured?: boolean;
  onDataMutated: () => Promise<void>;
  onGenerateDemo: () => Promise<void>;
}

const SAMPLE_KHALED_INTAKE_AR =
  'بقالي حوالي أسبوعين أو تلاتة حاسس بتعب وإرهاق مستمر، وبشرب مية كتير جداً وبصحى بالليل أكتر من ٣ مرات للتبول. باخد الجلوكوفاج بس مش متأكد الجرعة ٥٠٠ ولا ١٠٠٠، وعندي حساسية شديدة من البنسلين.';

function appendCommaValue(current: string, addition: string): string {
  const cleanCurrent = current.trim();
  if (!cleanCurrent || cleanCurrent === 'None' || cleanCurrent === 'مفيش') {
    return addition;
  }
  const parts = cleanCurrent.split(',').map((s) => s.trim().toLowerCase());
  if (parts.includes(addition.toLowerCase())) return current;
  return `${cleanCurrent}, ${addition}`;
}

export function PatientPortal({
  lang,
  onChangeLang,
  initialSection = 'welcome',
  activePatientMrn,
  geminiConfigured = false,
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

  // Registration state
  const [showRegister, setShowRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regAge, setRegAge] = useState(40);
  const [regSex, setRegSex] = useState<'male' | 'female'>('male');
  const [regPhone, setRegPhone] = useState('+20 100 555 ');
  const [regEmail, setRegEmail] = useState('');

  // Intake & Consent State
  const [consentData, setConsentData] = useState(false);
  const [consentAudio, setConsentAudio] = useState(false);
  const [symptomText, setSymptomText] = useState('');
  const symptomTextRef = useRef('');
  symptomTextRef.current = symptomText;
  const [medsText, setMedsText] = useState('');
  const [allergyText, setAllergyText] = useState('');
  const [pmhText, setPmhText] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [contactPref, setContactPref] = useState<
    'whatsapp' | 'sms' | 'email' | 'portal'
  >('whatsapp');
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
    recommendedSymptoms?: QuickItem[];
    recommendedMeds?: QuickItem[];
    recommendedConditions?: QuickItem[];
  } | null>(null);
  const [aiRecommendations, setAiRecommendations] = useState<{
    symptoms: QuickItem[];
    meds: QuickItem[];
    allergies: QuickItem[];
    conditions: QuickItem[];
  } | null>(null);

  const recommendations = getComplaintRecommendations({
    text: symptomText,
    conditionsText: pmhText,
    patientHistory: portalData?.patient.pastMedicalHistory,
    aiSuggestions: aiRecommendations,
  });

  useEffect(() => {
    if (section !== 'intake') return;
    const trimmed = symptomText.trim();
    if (!trimmed) {
      setAiRecommendations(null);
      return;
    }
    if (!geminiConfigured || trimmed.length < 6) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/portal/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            complaintText: trimmed,
            conditionsText: pmhText,
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setAiRecommendations({
            symptoms: Array.isArray(data.symptoms) ? data.symptoms : [],
            meds: Array.isArray(data.meds) ? data.meds : [],
            allergies: Array.isArray(data.allergies) ? data.allergies : [],
            conditions: Array.isArray(data.conditions) ? data.conditions : [],
          });
        }
      } catch {
        // Non-fatal; instant cluster recommendations remain active
      }
    }, 650);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [section, symptomText, pmhText, geminiConfigured]);

  const runPatientExtract = async (
    textToExtract: string,
    useDemoFallback = !geminiConfigured,
    audioData?: { audioBase64?: string | null; audioMimeType?: string | null }
  ) => {
    if (!textToExtract.trim() && !audioData?.audioBase64) {
      setErrorMsg(
        lang === 'ar'
          ? 'احكيلنا أو اكتب الأعراض الأول، وبعدين دوس هنا.'
          : 'Please speak or type how you feel first.'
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
          transcriptText: textToExtract,
          audioBase64: useDemoFallback ? undefined : audioData?.audioBase64,
          audioMimeType: useDemoFallback ? undefined : audioData?.audioMimeType,
          useDemoFallback,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.geminiMissing) {
          // Seamless fallback so auto-extraction never interrupts the patient
          if (!useDemoFallback) {
            return await runPatientExtract(textToExtract, true, audioData);
          }
          setNeedsScribeDemoPrompt(true);
        }
        if (data.assemblyAiMissing) setNeedsAudioDemoPrompt(true);
        throw new Error(data.error || 'Could not organize notes');
      }
      if (data.transcript && !symptomTextRef.current.trim()) {
        setSymptomText(data.transcript);
      }
      if (data.medicationsText) setMedsText(data.medicationsText);
      if (data.allergiesText) setAllergyText(data.allergiesText);
      if (data.pastMedicalHistoryText) setPmhText(data.pastMedicalHistoryText);
      if (
        Array.isArray(data.recommendedSymptoms) ||
        Array.isArray(data.recommendedMeds) ||
        Array.isArray(data.recommendedConditions)
      ) {
        setAiRecommendations({
          symptoms: data.recommendedSymptoms || [],
          meds: data.recommendedMeds || [],
          allergies: [],
          conditions: data.recommendedConditions || [],
        });
      }
      setExtractedSoapPreview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Extraction error');
    } finally {
      setScribeExtracting(false);
    }
  };

  const voice = useBilingualVoice(
    (spokenChunk) => {
      const combined = symptomTextRef.current.trim()
        ? `${symptomTextRef.current.trim()} ${spokenChunk}`
        : spokenChunk;
      symptomTextRef.current = combined;
      setSymptomText(combined);
    },
    {
      speakerLabels: false,
      onAutoExtract: async () => {
        // Automatically extract symptoms, meds, allergies & history right after recording stops
        await runPatientExtract(symptomTextRef.current, !geminiConfigured);
      },
    }
  );

  // 48h Follow-up state
  const [fuTrajectory, setFuTrajectory] = useState<
    'improved' | 'unchanged' | 'worsened'
  >('improved');
  const [fuAdherence, setFuAdherence] = useState<'yes' | 'partially' | 'no'>('yes');
  const [fuSideEffects, setFuSideEffects] = useState('');
  const [fuNewSymptoms, setFuNewSymptoms] = useState('');
  const [fuEmergency, setFuEmergency] = useState(false);
  const [fuSubmittedResult, setFuSubmittedResult] = useState<FollowUp | null>(null);

  const loadPatient = async (identifier: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/portal/patient/${encodeURIComponent(identifier.trim())}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          lang === 'ar'
            ? 'ملقيناش ملف بالرقم ده. اتأكد من الرقم أو افتح ملف جديد.'
            : data.error || 'Could not find a file with that number.'
        );
      }
      setPortalData(data);
      setPatientEmail(data.patient?.email || '');
      if (data.patient?.contactPreference) {
        setContactPref(data.patient.contactPreference);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'حصلت مشكلة في فتح الملف.'
          : 'Could not open patient file.'
      );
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'معرفناش نحمّل المثال التجريبي.'
          : 'Unable to load sample patient.'
      );
    } finally {
      setGeneratingDemo(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regPhone.trim()) return;
    setLoading(true);
    setErrorMsg(null);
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
          email: regEmail.trim(),
          preferredLanguage: lang,
          contactPreference: regEmail.trim() ? 'email' : 'whatsapp',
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'حصلت مشكلة أثناء فتح الملف.'
          : 'Registration error'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleToggleVoiceCapture = async () => {
    if (!consentAudio) {
      setConsentAudio(true);
    }
    setErrorMsg(null);
    if (voice.isRecording) {
      voice.stopCapture();
    } else {
      await voice.startCapture();
    }
  };

  const handleTransformIntakeToSoap = async (useDemoFallback = !geminiConfigured) => {
    await runPatientExtract(symptomText, useDemoFallback, {
      audioBase64: voice.audioBase64,
      audioMimeType: voice.audioMimeType,
    });
  };

  const handleIntakeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalData) return;
    if (!consentData) {
      setErrorMsg(
        lang === 'ar'
          ? 'من فضلك علّم صح على خانة الموافقة في خطوة ١ عشان نقدر نبعت بياناتك للدكتور.'
          : 'Please check the permission box in Step 1 so we can share your intake with your doctor.'
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      if (patientEmail.trim() !== (portalData.patient.email || '').trim()) {
        await fetch(`/api/patients/${portalData.patient.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: patientEmail.trim(),
            contactPreference: contactPref,
          }),
        });
      }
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'حصلت مشكلة واحنا بنبعت بياناتك. جرب تاني.'
          : 'Submission error'
      );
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
      if (!res.ok) {
        if (data.geminiMissing) {
          throw new Error(
            lang === 'ar'
              ? 'قراءة الملفات المرفوعة بالذكاء الاصطناعي مش مفعلة دلوقتي — تقدر تجرب "ارفع تحليل تجريبي" أو تجيب الورق معاك للدكتور.'
              : 'Automatic file reading is not active right now — you can try the sample lab report or bring your paper copy to the clinic.'
          );
        }
        throw new Error(data.error || 'Report upload failed');
      }
      setReportUploadSuccess(true);
      await loadPatient(portalData.patient.mrn);
      await onDataMutated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'معرفناش نرفع التقرير. جرب تاني.'
          : 'Report upload failed'
      );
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
        throw new Error(
          lang === 'ar'
            ? 'لازم يكون عندك زيارة متسجلة الأول عشان نربط بيها المتابعة.'
            : 'Please submit an intake or visit first before sending a 48-hour check-in.'
        );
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'حصلت مشكلة واحنا بنبعت المتابعة.'
          : 'Submission error'
      );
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
      en: 'Do you have severe chest pain right now, especially with sweating or trouble breathing?',
      ar: 'هل حاسس بوجع جامد أو مستمر في صدرك دلوقتي، خصوصاً مع عرق كتير أو كتمة نفس؟',
    },
    {
      key: 'strokeSignsFacialDroopWeaknessSpeech',
      en: 'Did you suddenly notice a crooked smile/face, weakness or numbness on one side, or trouble speaking?',
      ar: 'هل لاحظت فجأة عوجة في البوق أو الوش، أو تنميل وضعف في نص جسمك، أو تلخبطة وثقل في الكلام؟',
    },
    {
      key: 'severeBreathingDifficultyOrCyanosis',
      en: 'Is it very hard to catch your breath, or do your lips look bluish?',
      ar: 'هل في نهجان شديد وصعوبة جامدة تاخد نفسك، أو الشفايف لونها أزرق؟',
    },
    {
      key: 'alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis',
      en: 'Did you faint, feel very confused, have sudden face/lip swelling, heavy bleeding, or high fever with chills?',
      ar: 'هل حصل إغماء أو توهان، أو ورم مفاجئ في الوش والشفايف، أو نزيف جامد، أو سخونية عالية برعشة؟',
    },
    {
      key: 'severeHyperglycemiaVomitingConfusion',
      en: 'If you have diabetes: are you throwing up repeatedly, feeling confused, or is your blood sugar over 350?',
      ar: 'لو عندك سكر: هل في ترجيع مستمر أو توهان أو السكر عالي فوق ٣٥٠؟',
    },
  ];

  const answeredRedFlagsCount = Object.values(redFlags).filter(
    (v) => v !== 'unanswered'
  ).length;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-24">
      {/* Patient Portal Mobile-Friendly Header & Navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'بوابة المريض — شفاء فلو'
                : 'ShifaFlow Patient Portal'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {portalData
                ? lang === 'ar'
                  ? `أهلاً يا ${portalData.patient.fullNameAr} · ملف ${portalData.patient.mrn}`
                  : `${portalData.patient.fullName} · File ${portalData.patient.mrn}`
                : lang === 'ar'
                ? 'سجّل أعراضك قبل الكشف وشوف تعليمات الدكتور بسهولة'
                : 'Share how you feel before your visit & view your doctor’s plan'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'welcome', en: 'Start / My File', ar: 'ابدأ / ملفي' },
              { id: 'intake', en: 'Tell Us Symptoms', ar: 'قولنا حاسس بإيه' },
              { id: 'discharge', en: 'Visit Summary & Meds', ar: 'ملخص الزيارة والأدوية' },
              { id: 'followup', en: '48h Check-in', ar: 'طمنّا عليك' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 min-h-[42px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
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
        <div className="mb-5 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
          <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SECTION 1: Welcome & Easy Patient Access */}
      {section === 'welcome' && (
        <div className="space-y-6">
          {/* Top Greeting & Language Choice */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="max-w-xl">
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'أهلاً بيك في عيادة الباطنة — شفاء فلو'
                  : 'Welcome to ShifaFlow Internal Medicine Clinic'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {lang === 'ar'
                  ? 'هنا تقدر تحكي للدكتور حاسس بإيه قبل ما تدخل الكشف، ترفع تحاليلك القديمة، أو تشوف مواعيد أدويتك بعد الزيارة.'
                  : 'Use this simple portal to tell your doctor how you feel before your appointment, upload past lab results, or view your medication plan after your visit.'}
              </p>
            </div>

            <div className="flex gap-2 shrink-0 min-w-[240px]">
              <button
                type="button"
                onClick={() => onChangeLang('ar')}
                className={`flex-1 py-3 px-4 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap ${
                  lang === 'ar'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                العربية (مصري)
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`flex-1 py-3 px-4 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {portalData ? (
            /* Logged-in Patient Action Hub */
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
                      <UserCheck className="w-5 h-5" />
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'ar' ? 'ملفك المفتوح حالياً' : 'Your Active File'}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPortalData(null);
                        setPatientIdOrMrn('');
                      }}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline"
                    >
                      {lang === 'ar' ? 'تغيير المريض' : 'Switch Patient'}
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <div className="font-bold text-base text-slate-900 dark:text-slate-100">
                      {lang === 'ar'
                        ? portalData.patient.fullNameAr
                        : portalData.patient.fullName}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {lang === 'ar' ? 'رقم الملف:' : 'File:'} {portalData.patient.mrn} ·{' '}
                      {portalData.patient.age} {lang === 'ar' ? 'سنة' : 'yrs'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-xs">
                    <span className="font-semibold text-rose-900 dark:text-rose-200 block mb-0.5">
                      {lang === 'ar'
                        ? 'الحساسية المسجلة في ملفك:'
                        : 'Allergies on your file:'}
                    </span>
                    <span className="font-medium text-rose-800 dark:text-rose-300">
                      {portalData.allergies
                        .map((a) => (lang === 'ar' ? a.substanceAr : a.substance))
                        .join(' · ') ||
                        (lang === 'ar' ? 'مفيش حساسية مسجلة' : 'None recorded')}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'بياناتك سرية ومحدش بيشوفها غير دكتورك والطاقم الطبي.'
                      : 'Your info is private and only shared with your clinic care team.'}
                  </span>
                </div>
              </div>

              <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                  {lang === 'ar' ? 'تحب تعمل إيه دلوقتي؟' : 'What would you like to do today?'}
                </h4>

                <button
                  type="button"
                  onClick={() => setSection('intake')}
                  className="w-full text-start p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 hover:bg-teal-100/70 dark:hover:bg-teal-950/50 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                      <Mic className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'ar'
                          ? '١. احكي للدكتور حاسس بإيه قبل الكشف'
                          : '1. Tell Your Doctor How You Feel (Before Visit)'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {lang === 'ar'
                          ? 'اتكلم بصوتك أو اكتب أعراضك، قولنا على أدويتك، وجاوب ٥ أسئلة أمان سريعة.'
                          : 'Speak or type your symptoms, list your medicines, and answer 5 quick safety questions.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0 rtl:rotate-180" />
                </button>

                <button
                  type="button"
                  onClick={() => setSection('discharge')}
                  className="w-full text-start p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Pill className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'ar'
                          ? '٢. شوف ملخص الزيارة ومواعيد الأدوية'
                          : '2. View Visit Summary & Medication Schedule'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {lang === 'ar'
                          ? 'اقرأ تعليمات الدكتور الموصوفة ليك، مواعيد العلاج، وحمّلها PDF.'
                          : 'Read your doctor-approved instructions, pill timings, and save a PDF copy.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 rtl:rotate-180" />
                </button>

                <button
                  type="button"
                  onClick={() => setSection('followup')}
                  className="w-full text-start p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <PhoneCall className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'ar'
                          ? '٣. طمنّا على صحتك بعد ٤٨ ساعة'
                          : '3. 48-Hour Follow-up Check-in (After Visit)'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {lang === 'ar'
                          ? 'قولنا اتحسنت مع العلاج ولا محتاج الدكتور يتصل بيك.'
                          : 'Let us know if you feel better or if a doctor should call you.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 rtl:rotate-180" />
                </button>
              </div>
            </div>
          ) : (
            /* Returning Patient Lookup vs New Patient Registration */
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
              {/* Card A: Returning Patient */}
              <div className="md:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'ar'
                        ? 'عندك ملف معانا قبل كده؟'
                        : 'Already Have a Clinic File?'}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {lang === 'ar'
                        ? 'اكتب رقم ملفك الطبي عشان تفتح صفحتك. (لو مش فاكره اسأل الاستقبال)'
                        : 'Enter your File Number (MRN) to open your portal. Ask reception if you need it.'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="portal-mrn-input"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {lang === 'ar' ? 'رقم الملف الطبي (MRN)' : 'Your File Number (MRN)'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="portal-mrn-input"
                        type="text"
                        value={patientIdOrMrn}
                        onChange={(e) => setPatientIdOrMrn(e.target.value)}
                        placeholder={lang === 'ar' ? 'مثال: MRN-2026-0104' : 'Example: MRN-2026-0104'}
                        className="flex-1 px-3.5 py-2.5 min-h-[44px] text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={loading || !patientIdOrMrn.trim()}
                        onClick={() => loadPatient(patientIdOrMrn)}
                        className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                      >
                        {lang === 'ar' ? 'افتح ملفي' : 'Open File'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'عايز تجرب البوابة الأول بمثال جاهز؟'
                      : 'Want to try the portal first with a sample patient?'}
                  </p>
                  <button
                    type="button"
                    disabled={generatingDemo}
                    onClick={handleGenerateExampleDemo}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/50"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {generatingDemo
                        ? lang === 'ar'
                          ? 'بنجهز المثال...'
                          : 'Loading sample...'
                        : lang === 'ar'
                        ? 'جرّب بمثال جاهز (أ. خالد خميس)'
                        : 'Try Sample Patient (Khaled Khamis)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Card B: New Patient Quick Registration */}
              <div className="md:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'ar'
                        ? 'أول مرة تزورنا؟ افتح ملف جديد'
                        : 'First Visit? Create Your File'}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {lang === 'ar'
                        ? 'مش هياخد منك ٣٠ ثانية وبعدها تبدأ تسجل أعراضك للدكتور.'
                        : 'Takes 30 seconds — then you can share how you feel right away.'}
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  </div>
                </div>

                {!showRegister && (
                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="reg-fullname"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'ar' ? 'اسمك بالكامل' : 'Your Full Name'}
                        </label>
                        <input
                          id="reg-fullname"
                          type="text"
                          required
                          placeholder={lang === 'ar' ? 'مثال: محمود أحمد' : 'e.g. Mahmoud Ahmed'}
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-phone"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'ar' ? 'رقم الموبايل' : 'Mobile Number'}
                        </label>
                        <input
                          id="reg-phone"
                          type="text"
                          required
                          placeholder="+20 100 555 0194"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-age"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'ar' ? 'السن (بالسنة)' : 'Age (Years)'}
                        </label>
                        <input
                          id="reg-age"
                          type="number"
                          min={18}
                          max={110}
                          required
                          value={regAge}
                          onChange={(e) => setRegAge(Number(e.target.value))}
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-sex"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'ar' ? 'النوع' : 'Sex'}
                        </label>
                        <select
                          id="reg-sex"
                          value={regSex}
                          onChange={(e) => setRegSex(e.target.value as 'male' | 'female')}
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        >
                          <option value="male">{lang === 'ar' ? 'ذكر' : 'Male'}</option>
                          <option value="female">{lang === 'ar' ? 'أنثى' : 'Female'}</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="reg-email"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'ar'
                            ? 'البريد الإلكتروني (عشان نبعثلك عليه ملخص الزيارة)'
                            : 'Email Address (to receive your discharge summary)'}
                        </label>
                        <input
                          id="reg-email"
                          type="email"
                          placeholder="name@example.com"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          className="w-full px-3 py-2.5 min-h-[42px] text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 min-h-[44px] text-sm font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white hover:opacity-95 disabled:opacity-50"
                    >
                      {lang === 'ar' ? 'افتح ملفي وكمل' : 'Create My File & Continue'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'intake' && !portalData && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
            {lang === 'ar'
              ? 'الأول افتح ملفك أو سجّل مريض جديد، وبعدين تقدر تكتب الأعراض.'
              : 'Please open your file or create a new patient profile first before sharing your symptoms.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setSection('welcome')}
              className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
            >
              {lang === 'ar' ? 'ارجع لفتح الملف' : 'Go to Start / My File'}
            </button>
            <button
              type="button"
              disabled={generatingDemo}
              onClick={handleGenerateExampleDemo}
              className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
            >
              {lang === 'ar'
                ? 'جرّب بمثال جاهز (خالد خميس)'
                : 'Try Sample Patient (Khaled Khamis)'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: Easy Step-by-Step Pre-Visit Intake */}
      {section === 'intake' && portalData && (
        <form onSubmit={handleIntakeSubmit} className="space-y-6">
          {/* Quick Guide Banner */}
          <div className="bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-teal-950 dark:text-teal-100">
                {lang === 'ar'
                  ? 'تجهيز كشفك في ٤ خطوات بسيطة'
                  : 'Prepare for Your Doctor Visit in 4 Simple Steps'}
              </h3>
              <p className="text-xs text-teal-800 dark:text-teal-300 mt-0.5">
                {lang === 'ar'
                  ? 'اتكلم أو اكتب براحتك بالعامية المصرية — مش محتاج تكتب أي مصطلحات طبية.'
                  : 'Just describe how you feel in everyday words — no medical terms needed.'}
              </p>
            </div>
            <div className="text-xs font-semibold text-teal-900 dark:text-teal-200 tabular-nums">
              {lang === 'ar'
                ? `أسئلة الأمان: ${answeredRedFlagsCount} من ٥`
                : `Safety questions: ${answeredRedFlagsCount} of 5`}
            </div>
          </div>

          {/* Step 1: Consent */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? '١. موافقتك على حفظ بياناتك'
                  : '1. Your Permission'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'ar'
                  ? 'عشان نقدر نبعت أعراضك وتحاليلك للدكتور قبل ما تدخل.'
                  : 'So we can safely share your symptoms and reports with your doctor.'}
              </p>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentData}
                onChange={(e) => setConsentData(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-teal-600 shrink-0"
              />
              <span className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 font-medium">
                {lang === 'ar'
                  ? 'بوافق إن العيادة تحفظ الأعراض والتاريخ المرضي والتحاليل اللي هرفعها عشان الدكتور يقيّم حالتي (بياناتك محمية ومش بتتشاف غير للطاقم الطبي).'
                  : 'I agree for the clinic to save my symptoms, health history, and uploaded reports so my doctor can review them.'}
              </span>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAudio}
                onChange={(e) => setConsentAudio(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-teal-600 shrink-0"
              />
              <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {lang === 'ar'
                  ? 'اختياري: بوافق أسجّل صوتي وأنا بوصف اللي حاسس بيه عشان يتكتب للدكتور بسهولة.'
                  : 'Optional: I agree to record my voice so my symptoms can be typed out for the doctor.'}
              </span>
            </label>
          </div>

          {/* Step 2: Symptoms, Medications, Allergies & History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'ar'
                    ? '٢. احكيلنا حاسس بإيه وبتاخد أدوية إيه'
                    : '2. Tell Us How You Feel & What You Take'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'ar'
                    ? 'اتكلم بالمصري أو الإنجليزي (أو الاتنين مع بعض) — لما توقف التسجيل هنكتب كلامك ونرتب الأعراض تلقائياً.'
                    : 'Speak naturally in Arabic, English, or both — as soon as you stop recording, we’ll automatically organize your symptoms.'}
                </p>
              </div>
            </div>

            {/* Voice Action Row */}
            <div className="flex flex-wrap items-center gap-2">
              {!voice.isRecording ? (
                <button
                  type="button"
                  disabled={voice.isTranscribing || scribeExtracting}
                  onClick={handleToggleVoiceCapture}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Mic className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? 'دوس واتكلم (عربي مصري أو إنجليزي)'
                      : 'Tap to Speak (Arabic & English)'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVoiceCapture}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700"
                >
                  <Square className="w-4 h-4" />
                  <span className="font-mono tabular-nums">
                    {lang === 'ar' ? 'وقّف واستخلص الأعراض' : 'Stop & Extract'} ({voice.recordingSeconds}s)
                  </span>
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <FileAudio className="w-4 h-4" />
                <span>{lang === 'ar' ? 'ارفع تسجيل صوتي' : 'Upload Voice Clip'}</span>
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
                className="px-3.5 py-2.5 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {lang === 'ar'
                  ? 'اكتب مثال جاهز (خالد خميس)'
                  : 'Fill Sample Story (Khaled)'}
              </button>
            </div>

            {(voice.isTranscribing || scribeExtracting) && (
              <div className="text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3 py-2.5 rounded-xl">
                {voice.isTranscribing
                  ? lang === 'ar'
                    ? 'ثواني، بنكتب الكلام اللي قلته...'
                    : 'Turning your voice into text...'
                  : lang === 'ar'
                  ? 'بنستخلص الأعراض والأدوية تلقائياً...'
                  : 'Extracting symptoms and medications automatically...'}
              </div>
            )}

            {voice.voiceError && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <p>
                  {voice.assemblyAiMissing || needsAudioDemoPrompt
                    ? lang === 'ar'
                      ? 'التسجيل الصوتي المباشر في الوضع التجريبي دلوقتي — تقدر تكتب الأعراض تحت أو تجرب المثال الصوتي.'
                      : 'Live voice capture is in preview mode right now — you can type below or try the sample voice clip.'
                    : voice.voiceError}
                </p>
                {(voice.assemblyAiMissing || needsAudioDemoPrompt) && (
                  <button
                    type="button"
                    onClick={async () => {
                      setNeedsAudioDemoPrompt(false);
                      await voice.transcribeAudio(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold"
                  >
                    {lang === 'ar'
                      ? 'جرّب تسجيل صوتي تجريبي'
                      : 'Try Sample Voice Clip'}
                  </button>
                )}
              </div>
            )}

            {!assemblyAiConfigured && !voice.voiceError && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'لو المايك مش شغال على جهازك، تقدر تكتب تحت أو تستخدم الاختيارات السريعة.'
                  : 'Prefer typing? Just pick quick symptoms below or type in the box.'}
              </p>
            )}

            {voice.audioFileName && (
              <div className="text-xs font-mono text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2">
                <span>{voice.audioFileName}</span>
                {voice.hasTranscribed && (
                  <span className="text-[11px] font-sans font-semibold">
                    {lang === 'ar' ? 'اتكتب واستخلصنا الأعراض' : 'Transcribed & extracted'}
                  </span>
                )}
              </div>
            )}

            {/* Complaint-Relevant Quick-Tap Symptoms */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {recommendations.matchedComplaint
                  ? lang === 'ar'
                    ? 'أعراض ليها علاقة باللي وصفته — دوس لو حاسس بأي حاجة منهم:'
                    : 'Related to your complaint — tap any other symptom you have:'
                  : lang === 'ar'
                  ? 'دوس على أي عرض حاسس بيه عشان يتضاف لوحده:'
                  : 'Tap any symptom you have to add it:'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {recommendations.symptoms.map((item) => {
                  const text = lang === 'ar' ? item.ar : item.en;
                  const alreadyAdded = symptomText
                    .toLowerCase()
                    .includes(text.toLowerCase());
                  return (
                    <button
                      key={item.en}
                      type="button"
                      onClick={() =>
                        setSymptomText((prev) =>
                          alreadyAdded
                            ? prev
                            : prev.trim()
                            ? `${prev.trim()}، ${text}`
                            : text
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors ${
                        alreadyAdded
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>{text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="patient-symptom-transcript"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {lang === 'ar'
                  ? 'اوصف اللي تاعبك من إمتى وإيه اللي مزود التعب'
                  : 'Describe what bothers you, since when, and anything else helpful'}
              </label>
              <textarea
                id="patient-symptom-transcript"
                rows={4}
                required
                value={symptomText}
                onChange={(e) => setSymptomText(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مثال: بقالي أسبوعين حاسس بتعب وعطش شديد وبصحى بالليل كتير، وباخد جلوكوفاج...'
                    : 'Example: Feeling very tired and thirsty for 2 weeks, waking up at night to pee, taking Glucophage...'
                }
                className="w-full p-3.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={scribeExtracting || (!symptomText.trim() && !voice.audioBase64)}
                onClick={() => handleTransformIntakeToSoap(!geminiConfigured)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-xl bg-[#0F2942] dark:bg-blue-600 text-white hover:opacity-95 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {scribeExtracting
                    ? lang === 'ar'
                      ? 'بنرتب كلامك ونملى الخانات...'
                      : 'Organizing your notes...'
                    : lang === 'ar'
                    ? 'رتّب كلامي واملى الخانات اللي تحت لوحدك'
                    : 'Organize My Notes & Fill Fields Below'}
                </span>
              </button>

              {needsScribeDemoPrompt && (
                <button
                  type="button"
                  onClick={() => handleTransformIntakeToSoap(true)}
                  className="px-3.5 py-2.5 min-h-[42px] text-xs font-semibold rounded-xl bg-teal-600 text-white"
                >
                  {lang === 'ar'
                    ? 'جرّب الترتيب التلقائي (تجريبي)'
                    : 'Try Smart Auto-Fill (Demo)'}
                </button>
              )}
            </div>

            {extractedSoapPreview && (
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-blue-900 dark:text-blue-200">
                    {lang === 'ar'
                      ? 'ملخص كلامك اللي هيتبعت للدكتور'
                      : 'Summary Ready for Your Doctor'}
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
                      ? 'نقطة هيأكدها معاك الدكتور: '
                      : 'Your doctor will double-check: '}
                    {extractedSoapPreview.uncertainFlags
                      .map((f) => (lang === 'ar' ? f.reasonAr : f.reason))
                      .join(' · ')}
                  </div>
                )}
              </div>
            )}

            {/* Easy Structured Inputs with Quick-Tap Helpers */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Medications */}
              <div className="space-y-1.5">
                <label
                  htmlFor="patient-meds-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {lang === 'ar'
                    ? 'الأدوية اللي بتاخدها في البيت دلوقتي'
                    : 'Medicines You Take at Home'}
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'اكتب أي برشام أو بخاخة أو حقن — ولو مش فاكر الجرعة بالظبط مفيش مشكلة.'
                    : 'List any pills, inhalers, or injections — even if you’re unsure of the dose.'}
                </p>
                <input
                  id="patient-meds-input"
                  type="text"
                  value={medsText}
                  onChange={(e) => setMedsText(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: جلوكوفاج ١٠٠٠، دواء ضغط...'
                      : 'e.g. Glucophage, Ramipril, or None'
                  }
                  className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
                <div className="flex flex-wrap gap-1.5">
                  {recommendations.meds.map((m) => (
                    <button
                      key={m.en}
                      type="button"
                      onClick={() =>
                        setMedsText((prev) =>
                          appendCommaValue(prev, lang === 'ar' ? m.ar : m.en)
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {lang === 'ar' ? m.ar : m.en}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMedsText(lang === 'ar' ? 'مفيش' : 'None')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {lang === 'ar' ? 'مفيش أدوية' : 'None'}
                  </button>
                </div>
              </div>

              {/* Allergies */}
              <div className="space-y-1.5">
                <label
                  htmlFor="patient-allergy-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {lang === 'ar'
                    ? 'عندك حساسية من أي دواء أو أكل؟'
                    : 'Any Medicine or Food Allergies?'}
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'مهم جداً لسلامتك عشان الدكتور مايكتبلكش حاجة تتعبك.'
                    : 'Very important so your doctor only prescribes safe medicines.'}
                </p>
                <input
                  id="patient-allergy-input"
                  type="text"
                  value={allergyText}
                  onChange={(e) => setAllergyText(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: بنسلين، أسبرين، أو مفيش'
                      : 'e.g. Penicillin, Sulfa, or None'
                  }
                  className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
                <div className="flex flex-wrap gap-1.5">
                  {recommendations.allergies.map((a) => (
                    <button
                      key={a.en}
                      type="button"
                      onClick={() =>
                        setAllergyText((prev) =>
                          appendCommaValue(prev, lang === 'ar' ? a.ar : a.en)
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-200 hover:bg-rose-100/60"
                    >
                      + {lang === 'ar' ? a.ar : a.en}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAllergyText(lang === 'ar' ? 'مفيش' : 'None')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {lang === 'ar' ? 'مفيش حساسية' : 'No allergies'}
                  </button>
                </div>
              </div>

              {/* Chronic Conditions */}
              <div className="space-y-1.5">
                <label
                  htmlFor="patient-pmh-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {lang === 'ar'
                    ? 'عندك أمراض مزمنة من قبل كده؟'
                    : 'Any Long-Term Health Conditions?'}
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'زي السكر، الضغط، حساسية الصدر، أو مشاكل القلب.'
                    : 'Such as diabetes, high blood pressure, asthma, or heart issues.'}
                </p>
                <input
                  id="patient-pmh-input"
                  type="text"
                  value={pmhText}
                  onChange={(e) => setPmhText(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: السكر، الضغط العالي، أو مفيش'
                      : 'e.g. Diabetes, High blood pressure, or None'
                  }
                  className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                />
                <div className="flex flex-wrap gap-1.5">
                  {recommendations.conditions.map((c) => (
                    <button
                      key={c.en}
                      type="button"
                      onClick={() =>
                        setPmhText((prev) =>
                          appendCommaValue(prev, lang === 'ar' ? c.ar : c.en)
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + {lang === 'ar' ? c.ar : c.en}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPmhText(lang === 'ar' ? 'مفيش' : 'None')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {lang === 'ar' ? 'مفيش' : 'None'}
                  </button>
                </div>
              </div>

              {/* Contact Preference */}
              <div className="space-y-1.5">
                <label
                  htmlFor="patient-contact-pref"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {lang === 'ar'
                    ? 'تحب نبعتلك ملخص الزيارة والمتابعة على إيه؟'
                    : 'Best Way to Send Your Summary & Follow-up'}
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'اختار الطريقة الأسهل ليك عشان نطمن عليك بعد الزيارة.'
                    : 'Pick whichever channel is easiest for you to check.'}
                </p>
                <select
                  id="patient-contact-pref"
                  value={contactPref}
                  onChange={(e) =>
                    setContactPref(
                      e.target.value as 'whatsapp' | 'sms' | 'email' | 'portal'
                    )
                  }
                  className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <option value="whatsapp">
                    {lang === 'ar' ? 'واتساب (WhatsApp)' : 'WhatsApp'}
                  </option>
                  <option value="sms">
                    {lang === 'ar' ? 'رسالة على الموبايل (SMS)' : 'Text Message (SMS)'}
                  </option>
                  <option value="email">
                    {lang === 'ar' ? 'البريد الإلكتروني (Email)' : 'Email'}
                  </option>
                  <option value="portal">
                    {lang === 'ar' ? 'من البوابة هنا مباشرة' : 'Here on Patient Portal'}
                  </option>
                </select>
                <div className="pt-2">
                  <label
                    htmlFor="patient-email-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {lang === 'ar'
                      ? 'بريدك الإلكتروني (عشان نبعثلك ملخص الخروج عليه تلقائياً)'
                      : 'Your Email Address (for automatic discharge summary delivery)'}
                  </label>
                  <input
                    id="patient-email-input"
                    type="email"
                    value={patientEmail}
                    onChange={(e) => setPatientEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: 5 Quick Safety Questions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? '٣. خمس أسئلة أمان سريعة'
                      : '3. Five Quick Safety Questions'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'ar'
                    ? 'جاوب بصراحة عشان نطمن عليك ونعرف لو محتاج دكتور طوارئ فوراً. لو مش متأكد اختار "مش متأكد".'
                    : 'Please answer honestly so we know if you need urgent care right away. Pick "Not sure" if uncertain.'}
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                {lang === 'ar'
                  ? `جاوبت ${answeredRedFlagsCount} / ٥`
                  : `${answeredRedFlagsCount} / 5 answered`}
              </span>
            </div>

            <div className="space-y-3">
              {redFlagQuestions.map((q, index) => (
                <div
                  key={q.key}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                    <span className="font-bold text-slate-500 me-1.5 tabular-nums">
                      {index + 1}.
                    </span>
                    {lang === 'ar' ? q.ar : q.en}
                  </span>
                  <div className="inline-flex p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shrink-0">
                    {(
                      [
                        { v: 'no', en: 'No', ar: 'لأ' },
                        { v: 'yes', en: 'Yes', ar: 'آه، عندي' },
                        { v: 'unanswered', en: 'Not sure', ar: 'مش متأكد' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() =>
                          setRedFlags((prev) => ({ ...prev, [q.key]: opt.v }))
                        }
                        className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          redFlags[q.key] === opt.v
                            ? opt.v === 'yes'
                              ? 'bg-rose-600 text-white'
                              : opt.v === 'no'
                              ? 'bg-slate-900 dark:bg-blue-600 text-white'
                              : 'bg-amber-500 text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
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

          {/* Step 4: Previous Report Upload */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? '٤. عندك تحاليل أو تقارير أشعة قديمة؟ (اختياري)'
                  : '4. Got Past Lab Results or Reports? (Optional)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'ar'
                  ? 'لو معاك صور تحاليل أو ملف PDF على موبايلك ارفعه هنا عشان الدكتور يشوفه قبل الكشف.'
                  : 'Upload a photo or PDF of recent lab results so your doctor can review them before your visit.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>
                  {lang === 'ar' ? 'اختار صورة أو ملف PDF' : 'Choose Photo or PDF'}
                </span>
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
                className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30"
              >
                {lang === 'ar'
                  ? 'جرّب برفع تحليل سكر وكلى جاهز'
                  : 'Try Sample Lab Report (HbA1c & Kidney)'}
              </button>
            </div>
            {reportUploadSuccess && (
              <div className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `تمام! التحليل (${reportFileName}) وصل وهيتراجع مع الدكتور.`
                    : `Got it! (${reportFileName}) was sent for your doctor to review.`}
                </span>
              </div>
            )}
          </div>

          {!consentData && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200">
              {lang === 'ar'
                ? 'ماتنساش تعلم صح على خانة الموافقة في خطوة ١ فوق قبل ما تبعت بياناتك.'
                : 'Reminder: Please check the permission box in Step 1 above before sending.'}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 px-6 min-h-[50px] rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-50 transition-colors"
          >
            {loading
              ? lang === 'ar'
                ? 'ثواني، بنبعت بياناتك...'
                : 'Sending your details...'
              : lang === 'ar'
              ? 'ابعت بياناتك للعيادة وشوف الخطوة الجاية'
              : 'Send to Clinic & See Next Step'}
          </button>
        </form>
      )}

      {/* SECTION 3: Clear Next-Step Result */}
      {section === 'triage_result' && triageResult && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'الخطوة الجاية ليك' : 'Your Next Step'}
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
                <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
              ) : (
                <ClipboardList className="w-5 h-5 shrink-0" />
              )}
              <span>{PATIENT_TRIAGE_LABELS[triageResult.urgency][lang]}</span>
            </div>

            {triageResult.triggeredFlags.length > 0 && (
              <ul className="mt-2.5 text-xs list-disc ps-5 space-y-1">
                {(lang === 'ar'
                  ? triageResult.triggeredFlagsAr
                  : triageResult.triggeredFlags
                ).map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            )}

            <p className="text-xs sm:text-sm mt-2.5 leading-relaxed">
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
              className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {lang === 'ar' ? 'شوف ملخص الزيارة والأدوية' : 'View Visit Summary & Meds'}
            </button>
            <button
              type="button"
              onClick={() => setSection('followup')}
              className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white hover:opacity-95"
            >
              {lang === 'ar' ? 'طمنّا عليك بعد ٤٨ ساعة' : 'Go to 48-Hour Check-in'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 4: Approved Visit Summary & Medication Plan */}
      {section === 'discharge' && (
        <div className="space-y-5">
          {!latestDischarge ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2.5">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {lang === 'ar'
                  ? 'لسه مفيش ملخص زيارة معتمد'
                  : 'Your Visit Summary Isn’t Ready Yet'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {lang === 'ar'
                  ? 'ملخص الزيارة وجدول الأدوية هيظهروا هنا أول ما الدكتور يخلص مراجعة كشفك ويعتمدهم.'
                  : 'Your visit summary and medication schedule will appear here as soon as your doctor finishes reviewing and approving your visit.'}
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'ar'
                      ? 'ملخص زيارتك وتعليمات الدكتور'
                      : 'Your Doctor-Approved Visit Summary'}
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

              {latestDischarge.googleFormDispatch?.status === 'sent' && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? `اتّبعت نسخة من ملخص الزيارة لبريدك الإلكتروني${latestDischarge.googleFormDispatch.recipientEmail ? ` (${latestDischarge.googleFormDispatch.recipientEmail})` : ''}.`
                      : `A copy of your discharge card was automatically sent to your email${latestDischarge.googleFormDispatch.recipientEmail ? ` (${latestDischarge.googleFormDispatch.recipientEmail})` : ''}.`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                <div className="md:col-span-7 space-y-4">
                  {(() => {
                    const sec =
                      lang === 'ar'
                        ? latestDischarge.structuredSectionsAr || latestDischarge.structuredSections
                        : latestDischarge.structuredSections;

                    return (
                      <>
                        {sec?.patientAndVisitInfo && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? '١. بياناتك وتفاصيل الزيارة' : '1. Patient and Visit Information'}
                            </h4>
                            <p className="text-xs whitespace-pre-line text-slate-600 dark:text-slate-300 leading-relaxed">
                              {sec.patientAndVisitInfo}
                            </p>
                          </div>
                        )}

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {lang === 'ar' ? '٢. التشخيص وملخص حالتك' : '2. Diagnosis and Clinical Summary'}
                          </h4>
                          <p className="text-xs sm:text-sm whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                            {sec?.diagnosisAndClinicalSummary ||
                              (lang === 'ar' ? latestDischarge.summaryAr : latestDischarge.summaryEn)}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {lang === 'ar' ? '٣. الأدوية والروشتة' : '3. Medications and Prescription'}
                          </h4>
                          {latestDischarge.medicationSchedule.length > 0 ? (
                            <div className="space-y-2">
                              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                <table className="w-full text-xs text-start">
                                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    <tr>
                                      <th className="px-2.5 py-2 font-semibold">{lang === 'ar' ? 'الدواء' : 'Medication'}</th>
                                      <th className="px-2.5 py-2 font-semibold">{lang === 'ar' ? 'الجرعة' : 'Dose'}</th>
                                      <th className="px-2.5 py-2 font-semibold">{lang === 'ar' ? 'المواعيد' : 'Frequency'}</th>
                                      <th className="px-2.5 py-2 font-semibold">{lang === 'ar' ? 'المدة' : 'Duration'}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {latestDischarge.medicationSchedule.map((med, i) => (
                                      <tr key={i}>
                                        <td className="px-2.5 py-2 font-semibold text-slate-900 dark:text-slate-100">
                                          <div>{med.name}</div>
                                          {med.instructions && (
                                            <div className="text-[11px] font-normal text-slate-500">
                                              {med.instructions}
                                            </div>
                                          )}
                                        </td>
                                        <td className="px-2.5 py-2 text-slate-700 dark:text-slate-300">{med.dose || '-'}</td>
                                        <td className="px-2.5 py-2 text-slate-700 dark:text-slate-300">{med.frequency || '-'}</td>
                                        <td className="px-2.5 py-2 text-slate-700 dark:text-slate-300">{med.duration || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {sec?.medicationsAndPrescription ||
                                (lang === 'ar' ? 'لا توجد أدوية موصوفة في هذه الزيارة.' : 'No relevant findings.')}
                            </p>
                          )}
                        </div>

                        {sec?.homeCareInstructions && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? '٤. تعليمات العناية في البيت' : '4. Home Care Instructions'}
                            </h4>
                            <p className="text-xs whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">
                              {sec.homeCareInstructions}
                            </p>
                          </div>
                        )}

                        {sec?.investigationsAndPendingResults && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? '٧. التحاليل والأشعة والنتائج المنتظرة' : '7. Investigations and Pending Results'}
                            </h4>
                            <p className="text-xs whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">
                              {sec.investigationsAndPendingResults}
                            </p>
                          </div>
                        )}

                        {sec?.patientSpecificInstructions && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? '٨. تعليمات خاصة لحالتك' : '8. Patient-Specific Instructions'}
                            </h4>
                            <p className="text-xs whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">
                              {sec.patientSpecificInstructions}
                            </p>
                          </div>
                        )}

                        {sec?.patientEducation && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {lang === 'ar' ? '٩. معلومات مبسطة عن حالتك' : '9. Patient Education'}
                            </h4>
                            <p className="text-xs whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">
                              {sec.patientEducation}
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="md:col-span-5 space-y-4">
                  <AnatomyIllustrationCard
                    illustration={latestDischarge.anatomyIllustration}
                    lang={lang}
                  />

                  {(() => {
                    const sec =
                      lang === 'ar'
                        ? latestDischarge.structuredSectionsAr || latestDischarge.structuredSections
                        : latestDischarge.structuredSections;
                    const emergencyList =
                      sec?.warningSignsEmergency && sec.warningSignsEmergency.length > 0
                        ? sec.warningSignsEmergency
                        : lang === 'ar'
                        ? latestDischarge.warningSignsAr
                        : latestDischarge.warningSignsEn;
                    const doctorList = sec?.warningSignsContactDoctor || [];

                    return (
                      <>
                        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-2.5">
                          <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                            {lang === 'ar'
                              ? '٥. علامات الخطر وامتى تطلب مساعدة طبية'
                              : '5. Warning Signs and When to Seek Medical Help'}
                          </div>
                          <div>
                            <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300 mb-1">
                              {lang === 'ar'
                                ? 'توجّه للطوارئ فوراً لو ظهر:'
                                : 'Seek emergency medical attention right away:'}
                            </div>
                            <ul className="text-xs text-rose-800 dark:text-rose-300 list-disc ps-4 space-y-1 leading-relaxed">
                              {emergencyList.map((w, idx) => (
                                <li key={idx}>{w}</li>
                              ))}
                            </ul>
                          </div>
                          {doctorList.length > 0 && (
                            <div className="pt-2 border-t border-rose-200/70 dark:border-rose-900/70">
                              <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200 mb-1">
                                {lang === 'ar'
                                  ? 'تواصل مع طبيبك لو لاحظت:'
                                  : 'Contact your physician if you notice:'}
                              </div>
                              <ul className="text-xs text-amber-900 dark:text-amber-200 list-disc ps-4 space-y-1 leading-relaxed">
                                {doctorList.map((w, idx) => (
                                  <li key={idx}>{w}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        {sec?.allergiesAndMedicationSafety && (
                          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 space-y-1">
                            <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                              {lang === 'ar' ? '١١. الحساسية وأمان الأدوية' : '11. Allergies and Medication Safety'}
                            </h4>
                            <p className="text-xs whitespace-pre-line text-amber-900 dark:text-amber-200 leading-relaxed">
                              {sec.allergiesAndMedicationSafety}
                            </p>
                          </div>
                        )}

                        {sec?.followUpPlan && (
                          <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900 space-y-1">
                            <h4 className="text-xs font-bold text-teal-900 dark:text-teal-200">
                              {lang === 'ar' ? '٦. خطة المتابعة' : '6. Follow-up Plan'}
                            </h4>
                            <p className="text-xs whitespace-pre-line text-teal-900 dark:text-teal-200 leading-relaxed">
                              {sec.followUpPlan}
                            </p>
                          </div>
                        )}

                        {sec?.physicianAndClinicContact && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {lang === 'ar' ? '١٠. بيانات الطبيب والعيادة' : '10. Physician and Clinic Contact'}
                            </h4>
                            <p className="text-xs whitespace-pre-line text-slate-600 dark:text-slate-300 leading-relaxed">
                              {sec.physicianAndClinicContact}
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'ar' ? `موعد المتابعة: ${latestDischarge.followUpDate}` : `Follow-up Date: ${latestDischarge.followUpDate}`}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDischargePdf(latestDischarge)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حمّل الروشتة PDF' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFollowUpIcs(latestDischarge)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar' ? 'احفظ ميعاد المتابعة' : 'Add Follow-up to Calendar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: 48-Hour Follow-up Check-in */}
      {section === 'followup' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          {!portalData ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                {lang === 'ar'
                  ? 'الأول افتح ملفك أو سجّل مريض جديد عشان نقدر نبعت متابعتك للدكتور.'
                  : 'Please open your file or try the sample patient first before sending a 48-hour check-in.'}
              </p>
              <button
                type="button"
                onClick={() => setSection('welcome')}
                className="px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-slate-900 dark:bg-blue-600 text-white"
              >
                {lang === 'ar' ? 'ارجع لفتح الملف' : 'Go to Start / My File'}
              </button>
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'ar'
                    ? 'طمنّا عليك بعد ٤٨ ساعة من الزيارة'
                    : '48-Hour Check-in: How Are You Feeling?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'ar'
                    ? 'جاوب على ٤ أسئلة سريعة عشان الدكتور يطمن عليك — ولو الأعراض زادت هنبلغ العيادة فوراً.'
                    : 'Answer 4 quick questions so your doctor knows how you’re doing — we alert the clinic right away if anything gets worse.'}
                </p>
              </div>

              <form onSubmit={handleFollowUpSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    {lang === 'ar'
                      ? '١. أخبار الأعراض عندك إيه دلوقتي؟'
                      : '1. How are your symptoms compared to your visit?'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { v: 'improved', en: 'Feeling Better', ar: 'الحمد لله اتحسنت' },
                        { v: 'unchanged', en: 'About the Same', ar: 'لسه زي ما هي' },
                        { v: 'worsened', en: 'Feeling Worse', ar: 'للأسف زادت / ساءت' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => setFuTrajectory(opt.v)}
                        className={`py-3 px-3 min-h-[44px] text-xs font-semibold rounded-xl border transition-colors ${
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
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    {lang === 'ar'
                      ? '٢. قدرت تاخد الأدوية وتمشي على التعليمات؟'
                      : '2. Were you able to take your medicines as instructed?'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { v: 'yes', en: 'Yes, all of them', ar: 'آه، التزمت بيها' },
                        { v: 'partially', en: 'Partially / missed some', ar: 'نوعاً ما / نسيت شوية' },
                        { v: 'no', en: 'No, couldn’t take them', ar: 'لأ، مقدرتش' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => setFuAdherence(opt.v)}
                        className={`py-3 px-3 min-h-[44px] text-xs font-semibold rounded-xl border ${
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="fu-side-effects"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {lang === 'ar'
                          ? '٣. الدواء عملك أي تعب أو آثار جانبية؟'
                          : '3. Any side effects from your medicines?'}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setFuSideEffects(lang === 'ar' ? 'مفيش' : 'None')
                        }
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0"
                      >
                        {lang === 'ar' ? 'مفيش' : 'None'}
                      </button>
                    </div>
                    <input
                      id="fu-side-effects"
                      type="text"
                      value={fuSideEffects}
                      onChange={(e) => setFuSideEffects(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: وجع معدة، دوخة، أو اكتب مفيش...'
                          : 'e.g. stomach upset, mild dizziness, or None...'
                      }
                      className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="fu-new-symptoms"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        {lang === 'ar'
                          ? '٤. ظهرت عليك أي أعراض جديدة؟'
                          : '4. Any new symptoms since your visit?'}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setFuNewSymptoms(lang === 'ar' ? 'مفيش' : 'None')
                        }
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0"
                      >
                        {lang === 'ar' ? 'مفيش' : 'None'}
                      </button>
                    </div>
                    <input
                      id="fu-new-symptoms"
                      type="text"
                      value={fuNewSymptoms}
                      onChange={(e) => setFuNewSymptoms(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: دوخة زيادة أو ضيق نفس، أو مفيش...'
                          : 'e.g. worsening dizziness, rash, or None...'
                      }
                      className="w-full px-3 py-2.5 min-h-[42px] text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fuEmergency}
                    onChange={(e) => setFuEmergency(e.target.checked)}
                    className="w-5 h-5 accent-rose-600 shrink-0"
                  />
                  <span className="text-xs font-semibold text-rose-900 dark:text-rose-200 leading-relaxed">
                    {lang === 'ar'
                      ? 'عندي دلوقتي أعراض خطيرة (وجع جامد في الصدر / نهجان شديد / دوخة شديدة أو توهان)'
                      : 'I have urgent warning symptoms right now (chest pain, trouble breathing, or severe dizziness/confusion)'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 px-5 min-h-[48px] rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50"
                >
                  {loading
                    ? lang === 'ar'
                      ? 'ثواني، بنبعت ردك...'
                      : 'Sending...'
                    : lang === 'ar'
                    ? 'ابعت المتابعة للدكتور'
                    : 'Send 48-Hour Check-in'}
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
                        ? 'بلغنا العيادة فوراً!'
                        : 'Clinic Team Alerted!'
                      : lang === 'ar'
                      ? 'شكراً لك، وصلنا ردك وبقينا مطمنين عليك'
                      : 'Thank you — your check-in was saved'}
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
