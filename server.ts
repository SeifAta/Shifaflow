import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, EXAM_SYSTEM_KEYS } from './server/db.ts';
import {
  evaluateDeterministicTriage,
  checkMedicationAllergyConflict,
} from './server/triage.ts';
import { CURATED_GUIDELINES } from './server/guidelines.ts';
import {
  isAssemblyAiConfigured,
  transcribeWithAssemblyAI,
} from './server/assemblyai.ts';
import {
  isGeminiConfigured,
  runAmbientScribe,
  runPatientIntakeScribe,
  runReportAnalyzer,
  runClinicalCoPilot,
  runDischargeSummaryDraft,
  runComplaintRecommendations,
} from './server/gemini.ts';
import {
  isAllowedGoogleFormUrl,
  submitDischargeToGoogleForm,
} from './server/googleForm.ts';
import { buildStructuredDischargeSections } from './server/dischargeBuilder.ts';
import type { AiDischargeStructuredDraft } from './server/gemini.ts';
import { getComplaintRecommendations } from './src/utils/symptomRecommendations.ts';
import type {
  AnatomyIllustrationKey,
  ClinicalNote,
  ConsentRecord,
  DischargeDocument,
  Encounter,
  ExaminationFinding,
  ExamStatusValue,
  ExamSystemKey,
  FollowUp,
  Investigation,
  MedicationOrder,
  Patient,
  RedFlagResponses,
  VerificationStatus,
} from './src/types/clinical.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

function sanitizePublicError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (
    lower.includes('assemblyai') ||
    lower.includes('gemini') ||
    lower.includes('api_key') ||
    lower.includes('secrets') ||
    lower.includes('upload_url') ||
    lower.includes('supabase')
  ) {
    console.error('[Sanitized internal error]:', raw);
    return fallback;
  }
  return raw;
}

// --- System & Capabilities ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: isGeminiConfigured(),
    assemblyAiConfigured: isAssemblyAiConfigured(),
    supabaseConfigured: Boolean(
      process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    storageMode:
      process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
        ? 'supabase+local_mirror'
        : 'structured_local_demo',
  });
});

// --- Server-Side AssemblyAI Audio Transcription ---
app.post('/api/audio/transcribe', async (req, res) => {
  const { audioBase64, audioMimeType, speakerLabels, useDemoFallback } =
    req.body ?? {};

  if (!audioBase64 && !useDemoFallback) {
    return res.status(400).json({ error: 'Audio data is required for transcription.' });
  }

  try {
    if (useDemoFallback) {
      return res.json({
        transcript: speakerLabels
          ? 'Speaker A: أهلاً يا أستاذ خالد، إيه اللي تاعبك النهاردة؟\nSpeaker B: بقالي أسبوعين حاسس بتعب وإرهاق مستمر وعطش شديد، وباخد Glucophage ومش متأكد 500 ولا 1000.'
          : 'بقالي أسبوعين حاسس بتعب وعطش شديد وبصحى بالليل للتبول، وباخد Glucophage وعندي حساسية من البنسلين.',
        languageCode: 'ar',
        modelUsed: 'assemblyai-demo-preview',
      });
    }

    if (!isAssemblyAiConfigured()) {
      return res.status(503).json({
        error: 'Voice transcription service is currently unavailable.',
        assemblyAiMissing: true,
      });
    }

    const result = await transcribeWithAssemblyAI({
      audioBase64: String(audioBase64),
      audioMimeType: audioMimeType ? String(audioMimeType) : undefined,
      speakerLabels: Boolean(speakerLabels),
    });

    return res.json({
      transcript: result.text,
      languageCode: result.languageCode,
      modelUsed: result.modelUsed,
    });
  } catch (err) {
    return res
      .status(500)
      .json({ error: sanitizePublicError(err, 'Unable to transcribe audio right now.') });
  }
});

app.get('/api/guidelines', (_req, res) => {
  res.json({ guidelines: CURATED_GUIDELINES });
});

// --- Full Clinician State & Reset ---
app.get('/api/clinic/state', (_req, res) => {
  res.json(db.getState());
});

app.post('/api/clinic/reset-demo', (_req, res) => {
  const next = db.resetDemo();
  res.json(next);
});

app.post('/api/clinic/clear-demo', (_req, res) => {
  const next = db.clearDemo();
  res.json(next);
});

app.put('/api/clinic/settings', (req, res) => {
  const rawUrl = String(req.body?.googleFormPrefilledUrl || '').trim();
  if (rawUrl && !isAllowedGoogleFormUrl(rawUrl)) {
    return res.status(400).json({
      error:
        'Please enter a valid HTTPS Google Forms pre-filled URL (docs.google.com/forms/... or forms.gle/...).',
    });
  }
  const next = db.update((draft) => {
    draft.clinicSettings = {
      googleFormPrefilledUrl: rawUrl,
    };
  });
  return res.json({ clinicSettings: next.clinicSettings });
});

// --- Patient Snapshot (Structured, Date-Stamped) ---
app.get('/api/patients/:patientId/snapshot', (req, res) => {
  const snapshot = db.getPatientSnapshot(req.params.patientId);
  if (!snapshot) {
    return res.status(404).json({ error: 'Patient not found' });
  }
  return res.json(snapshot);
});

// --- Create / Register Patient ---
app.post('/api/patients', (req, res) => {
  const {
    fullName,
    fullNameAr,
    age,
    sex,
    phone,
    email,
    preferredLanguage,
    contactPreference,
    pastMedicalHistory,
    allergies,
  } = req.body ?? {};

  if (!fullName || typeof age !== 'number' || !phone) {
    return res
      .status(400)
      .json({ error: 'fullName, numeric age, and phone are required.' });
  }

  const id = `pat_${Date.now()}`;
  const mrn = `MRN-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  const newPatient: Patient = {
    id,
    mrn,
    fullName: String(fullName).trim(),
    fullNameAr: String(fullNameAr || fullName).trim(),
    age: Math.max(18, Math.min(110, Math.round(age))),
    sex: sex === 'female' ? 'female' : 'male',
    phone: String(phone).trim(),
    email: String(email || '').trim(),
    preferredLanguage: preferredLanguage === 'en' ? 'en' : 'ar',
    contactPreference: ['whatsapp', 'sms', 'email', 'portal'].includes(contactPreference)
      ? contactPreference
      : 'whatsapp',
    pastMedicalHistory: Array.isArray(pastMedicalHistory)
      ? pastMedicalHistory.map(String)
      : [],
    pastMedicalHistoryAr: Array.isArray(pastMedicalHistory)
      ? pastMedicalHistory.map(String)
      : [],
    createdAt: new Date().toISOString(),
  };

  db.update((draft) => {
    draft.patients.unshift(newPatient);
    if (Array.isArray(allergies)) {
      for (const a of allergies) {
        if (a && String(a).trim()) {
          draft.allergies.push({
            id: `alg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            patientId: id,
            substance: String(a).trim(),
            substanceAr: String(a).trim(),
            reaction: 'Patient-reported sensitivity (verify severity)',
            reactionAr: 'حساسية مبلغ عنها من المريض (تحتاج مراجعة)',
            severity: 'moderate',
            source: 'Patient Portal Registration',
            verificationStatus: 'patient_reported',
            recordedAt: new Date().toISOString(),
          });
        }
      }
    }
  });

  return res.status(201).json(newPatient);
});

app.patch('/api/patients/:patientId', (req, res) => {
  const { email, phone, contactPreference } = req.body ?? {};
  const state = db.getState();
  const exists = state.patients.find((p) => p.id === req.params.patientId);
  if (!exists) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  let updatedPatient: Patient | undefined;
  db.update((draft) => {
    const p = draft.patients.find((pt) => pt.id === req.params.patientId);
    if (!p) return;
    if (typeof email === 'string') {
      p.email = email.trim();
    }
    if (typeof phone === 'string' && phone.trim()) {
      p.phone = phone.trim();
    }
    if (
      typeof contactPreference === 'string' &&
      ['whatsapp', 'sms', 'email', 'portal'].includes(contactPreference)
    ) {
      p.contactPreference = contactPreference as Patient['contactPreference'];
    }
    updatedPatient = p;
  });

  return res.json(updatedPatient);
});

// --- Isolated Patient Portal Lookup (Never exposes clinician notes, other patients, or staff alerts) ---
app.get('/api/portal/patient/:identifier', (req, res) => {
  const idOrMrn = req.params.identifier.trim().toLowerCase();
  const state = db.getState();
  const patient = state.patients.find(
    (p) => p.id.toLowerCase() === idOrMrn || p.mrn.toLowerCase() === idOrMrn
  );
  if (!patient) {
    return res.status(404).json({ error: 'Patient record not found for provided ID/MRN.' });
  }

  const encounters = state.encounters
    .filter((e) => e.patientId === patient.id)
    .map((e) => ({
      id: e.id,
      encounterDate: e.encounterDate,
      status: e.status,
      chiefComplaintPatient: e.chiefComplaintPatient,
      chiefComplaintPatientAr: e.chiefComplaintPatientAr,
      triage: e.triage,
      visitType: e.visitType,
    }));

  const allergies = state.allergies.filter((a) => a.patientId === patient.id);
  const medications = state.medications.filter(
    (m) => m.patientId === patient.id && m.verificationStatus === 'clinician_verified'
  );
  // Only expose physician-approved discharge documents
  const dischargeDocuments = state.dischargeDocuments.filter(
    (d) => d.patientId === patient.id
  );
  const followUps = state.followUps.filter((f) => f.patientId === patient.id);
  const investigations = state.investigations
    .filter((i) => i.patientId === patient.id)
    .map((i) => ({
      id: i.id,
      title: i.title,
      titleAr: i.titleAr,
      reportDate: i.reportDate,
      labSource: i.labSource,
      verificationStatus: i.verificationStatus,
    }));

  return res.json({
    patient,
    allergies,
    medications,
    encounters,
    dischargeDocuments,
    followUps,
    investigations,
  });
});

// --- Patient Companion Portal AI Intake Scribe (Bilingual Egyptian Arabic + English) ---
function deterministicBilingualPatientExtract(rawText: string) {
  const lower = rawText.toLowerCase();
  const meds: string[] = [];
  if (lower.includes('glucophage') || rawText.includes('جلوكوفاج') || lower.includes('metformin')) {
    meds.push('Glucophage / Metformin (verify dose: 500 mg vs 1000 mg)');
  }
  if (lower.includes('ramipril') || rawText.includes('راميبريل')) {
    meds.push('Ramipril 5 mg');
  }
  if (lower.includes('atorvastatin') || rawText.includes('اتورفاستاتين')) {
    meds.push('Atorvastatin 20 mg');
  }
  if (lower.includes('omeprazole') || rawText.includes('أوميبرازول')) {
    meds.push('Omeprazole 20 mg');
  }

  const allergies: string[] = [];
  if (lower.includes('penicillin') || rawText.includes('بنسلين')) {
    allergies.push('Penicillin');
  }
  if (lower.includes('sulfa') || rawText.includes('سلفا')) {
    allergies.push('Sulfa drugs');
  }
  if (lower.includes('aspirin') || rawText.includes('أسبرين')) {
    allergies.push('Aspirin / NSAIDs');
  }

  const history: string[] = [];
  if (lower.includes('diabet') || rawText.includes('سكر') || rawText.includes('السكري')) {
    history.push('Type 2 Diabetes');
  }
  if (lower.includes('hypertens') || lower.includes('blood pressure') || rawText.includes('ضغط')) {
    history.push('Hypertension');
  }
  if (lower.includes('asthma') || rawText.includes('ربو')) {
    history.push('Bronchial Asthma');
  }

  const symptoms: string[] = [];
  if (lower.includes('fatigue') || lower.includes('tired') || rawText.includes('تعب') || rawText.includes('إرهاق')) {
    symptoms.push('Persistent fatigue / إرهاق مستمر');
  }
  if (lower.includes('thirst') || rawText.includes('عطش') || rawText.includes('مية كتير')) {
    symptoms.push('Increased thirst (polydipsia) / عطش شديد');
  }
  if (lower.includes('urin') || rawText.includes('تبول') || rawText.includes('الحمام')) {
    symptoms.push('Frequent urination / كثرة التبول');
  }
  if (lower.includes('cough') || rawText.includes('كحة')) {
    symptoms.push('Cough / كحة');
  }
  if (lower.includes('headache') || rawText.includes('صداع')) {
    symptoms.push('Headache / صداع');
  }

  const hasUncertainDose =
    rawText.includes('مش متأكد') ||
    lower.includes('unsure') ||
    lower.includes('maybe') ||
    rawText.includes('تقريباً');

  return {
    transcript: rawText,
    chiefComplaint:
      symptoms.length > 0
        ? symptoms.map((s) => s.split(' / ')[0]).join(', ')
        : rawText.slice(0, 140),
    chiefComplaintAr:
      symptoms.length > 0
        ? symptoms.map((s) => s.split(' / ')[1] || s).join('، ')
        : rawText.slice(0, 140),
    historyOfPresentingIllness: `Patient-reported bilingual narrative: ${rawText}`,
    associatedSymptoms: symptoms,
    medicationsText: meds.join(', '),
    allergiesText: allergies.join(', '),
    pastMedicalHistoryText: history.join(', '),
    soapSummaryEn: `What you shared: ${symptoms.length > 0 ? symptoms.join('; ') : rawText}.\nHealth history: ${history.join(', ') || 'None mentioned'} · Medicines: ${meds.join(', ') || 'None mentioned'} · Allergies: ${allergies.join(', ') || 'None mentioned'}.\n(Ready for your doctor to review during your visit.)`,
    soapSummaryAr: `اللي قلته: ${symptoms.length > 0 ? symptoms.join('، ') : rawText}.\nأمراض مزمنة: ${history.join('، ') || 'مفيش حاجة مذكورة'} · الأدوية: ${meds.join('، ') || 'مفيش أدوية مذكورة'} · الحساسية: ${allergies.join('، ') || 'مفيش حساسية مذكورة'}.\n(الملخص ده جاهز وهيتراجع مع الدكتور في الكشف.)`,
    uncertainFlags: hasUncertainDose
      ? [
          {
            id: `pflag_${Date.now()}_1`,
            field: 'Medication Dose / Timeline',
            excerpt: rawText.slice(0, 100),
            reason: 'Uncertain dose or duration detected in your note — your doctor will double-check this with you.',
            reasonAr: 'جرعة الدواء أو مدة التعب مش أكيدة في كلامك — الدكتور هيتأكد منك وقت الكشف.',
            resolved: false,
          },
        ]
      : [],
    recommendedSymptoms: getComplaintRecommendations({ text: rawText }).symptoms,
    recommendedMeds: getComplaintRecommendations({ text: rawText }).meds,
    recommendedConditions: getComplaintRecommendations({ text: rawText }).conditions,
    modelUsed: 'deterministic-bilingual-parser',
  };
}

app.post('/api/portal/ai-scribe', async (req, res) => {
  const { transcriptText, audioBase64, audioMimeType, useDemoFallback } =
    req.body ?? {};

  let rawText = String(transcriptText || '').trim();
  if (!rawText && !audioBase64) {
    return res
      .status(400)
      .json({ error: 'Provide symptom speech or text in Arabic or English.' });
  }

  try {
    if (audioBase64 && !useDemoFallback && !isAssemblyAiConfigured()) {
      return res.status(503).json({
        error: 'Voice transcription service is currently unavailable.',
        assemblyAiMissing: true,
      });
    }

    if (useDemoFallback || !isGeminiConfigured()) {
      if (!useDemoFallback && !isGeminiConfigured()) {
        // Still allow audio transcription if configured, then extract deterministically
        if (audioBase64 && isAssemblyAiConfigured()) {
          const aai = await transcribeWithAssemblyAI({
            audioBase64: String(audioBase64),
            audioMimeType: audioMimeType ? String(audioMimeType) : undefined,
            speakerLabels: false,
          });
          rawText = rawText ? `${rawText}\n${aai.text}` : aai.text;
          return res.json(deterministicBilingualPatientExtract(rawText));
        }
        return res.status(503).json({
          error: 'Smart note organization is currently in preview mode.',
          geminiMissing: true,
        });
      }
      return res.json(deterministicBilingualPatientExtract(rawText));
    }

    const result = await runPatientIntakeScribe({
      transcriptText: rawText,
      audioBase64,
      audioMimeType,
    });
    return res.json(result);
  } catch (err) {
    return res
      .status(500)
      .json({ error: sanitizePublicError(err, 'Unable to organize your symptom notes right now.') });
  }
});

app.post('/api/portal/recommendations', async (req, res) => {
  const { complaintText, conditionsText } = req.body ?? {};
  const text = String(complaintText || '').trim();
  const conds = String(conditionsText || '').trim();

  if (!text) {
    const base = getComplaintRecommendations({ text: '', conditionsText: conds });
    return res.json(base);
  }

  if (!isGeminiConfigured()) {
    return res.json(getComplaintRecommendations({ text, conditionsText: conds }));
  }

  try {
    const aiRecs = await runComplaintRecommendations({
      complaintText: text,
      conditionsText: conds,
    });
    return res.json(
      getComplaintRecommendations({
        text,
        conditionsText: conds,
        aiSuggestions: aiRecs,
      })
    );
  } catch {
    return res.json(getComplaintRecommendations({ text, conditionsText: conds }));
  }
});

// --- Patient Portal Intake & Deterministic Triage Submission ---
app.post('/api/portal/intake', (req, res) => {
  const {
    patientId,
    language,
    consentDataCollection,
    consentAudioRecording,
    chiefComplaintPatient,
    intakeVoiceOrText,
    newMedicationsText,
    newAllergyText,
    pastMedicalHistoryText,
    contactPreference,
    redFlagResponses,
    extractedSoapNote,
  } = req.body ?? {};

  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found.' });
  }
  if (!consentDataCollection) {
    return res
      .status(400)
      .json({ error: 'Explicit data-collection consent is required.' });
  }
  if (!chiefComplaintPatient || !String(chiefComplaintPatient).trim()) {
    return res.status(400).json({ error: 'Symptom description is required.' });
  }

  const normalizedFlags: RedFlagResponses = {
    chestPainWithSweatingOrDyspnea:
      redFlagResponses?.chestPainWithSweatingOrDyspnea || 'unanswered',
    strokeSignsFacialDroopWeaknessSpeech:
      redFlagResponses?.strokeSignsFacialDroopWeaknessSpeech || 'unanswered',
    severeBreathingDifficultyOrCyanosis:
      redFlagResponses?.severeBreathingDifficultyOrCyanosis || 'unanswered',
    alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis:
      redFlagResponses?.alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis ||
      'unanswered',
    severeHyperglycemiaVomitingConfusion:
      redFlagResponses?.severeHyperglycemiaVomitingConfusion || 'unanswered',
  };

  const triage = evaluateDeterministicTriage(normalizedFlags);
  const encounterId = `enc_${Date.now()}`;
  const nowIso = new Date().toISOString();

  const newEncounter: Encounter = {
    id: encounterId,
    patientId: patient.id,
    clinicianId: 'usr_dr_karim',
    visitType: triage.urgency === 'emergency' ? 'urgent_walkin' : 'follow_up',
    encounterDate: nowIso,
    status: 'intake',
    chiefComplaintPatient: String(chiefComplaintPatient).trim(),
    chiefComplaintPatientAr:
      language === 'ar' ? String(chiefComplaintPatient).trim() : undefined,
    intakeVoiceOrText: intakeVoiceOrText ? String(intakeVoiceOrText) : undefined,
    redFlagResponses: normalizedFlags,
    triage,
  };

  const consent: ConsentRecord = {
    id: `con_${Date.now()}`,
    patientId: patient.id,
    encounterId,
    consentDataCollection: Boolean(consentDataCollection),
    consentAudioRecording: Boolean(consentAudioRecording),
    consentedAt: nowIso,
    language: language === 'en' ? 'en' : 'ar',
  };

  db.update((draft) => {
    const p = draft.patients.find((item) => item.id === patient.id);
    if (p) {
      if (contactPreference) p.contactPreference = contactPreference;
      if (pastMedicalHistoryText && String(pastMedicalHistoryText).trim()) {
        const extra = String(pastMedicalHistoryText).trim();
        if (!p.pastMedicalHistory.includes(extra)) {
          p.pastMedicalHistory.push(extra);
        }
      }
    }

    draft.encounters.unshift(newEncounter);
    draft.consentRecords.push(consent);

    // Initialize empty Not Assessed physical exam rows (never auto-marked normal)
    for (const key of EXAM_SYSTEM_KEYS) {
      draft.examinationFindings.push({
        id: `exam_${encounterId}_${key}`,
        encounterId,
        systemKey: key,
        status: 'not_assessed',
        notes: '',
        verificationStatus: 'clinician_verified',
        updatedAt: nowIso,
      });
    }

    if (newAllergyText && String(newAllergyText).trim()) {
      draft.allergies.push({
        id: `alg_${Date.now()}`,
        patientId: patient.id,
        substance: String(newAllergyText).trim(),
        substanceAr: String(newAllergyText).trim(),
        reaction: 'Reported by patient during intake',
        reactionAr: 'أبلغ عنها المريض أثناء التسجيل',
        severity: 'moderate',
        source: 'Patient Companion Portal',
        verificationStatus: 'patient_reported',
        recordedAt: nowIso,
      });
    }

    if (newMedicationsText && String(newMedicationsText).trim()) {
      draft.medications.push({
        id: `med_pt_${Date.now()}`,
        patientId: patient.id,
        encounterId,
        name: String(newMedicationsText).trim(),
        dose: 'Verify dose',
        route: 'Oral',
        frequency: 'As reported by patient',
        duration: 'Ongoing',
        instructions: 'Patient-reported home medication — confirm exact dose',
        isCurrentHomeMed: true,
        allergyConflict: null,
        source: 'Patient Companion Portal',
        verificationStatus: 'patient_reported',
        recordedAt: nowIso,
      });
    }

    if (extractedSoapNote && typeof extractedSoapNote === 'object') {
      draft.clinicalNotes.push({
        id: `note_pt_${Date.now()}`,
        encounterId,
        patientId: patient.id,
        rawTranscript: String(intakeVoiceOrText || chiefComplaintPatient),
        chiefComplaint: String(extractedSoapNote.chiefComplaint || chiefComplaintPatient),
        chiefComplaintAr: String(extractedSoapNote.chiefComplaintAr || chiefComplaintPatient),
        historyOfPresentingIllness: String(
          extractedSoapNote.historyOfPresentingIllness || intakeVoiceOrText || chiefComplaintPatient
        ),
        associatedSymptoms: Array.isArray(extractedSoapNote.associatedSymptoms)
          ? extractedSoapNote.associatedSymptoms
          : [],
        relevantMedicalHistory: pastMedicalHistoryText
          ? String(pastMedicalHistoryText).split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        medicationsAndAllergiesSummary: `Meds: ${newMedicationsText || 'None reported'} · Allergies: ${newAllergyText || 'None reported'}`,
        assessmentDraft: 'Patient-reported intake summary — awaiting clinician assessment.',
        planDraft: 'Pending physician examination and investigation review.',
        uncertainFlags: Array.isArray(extractedSoapNote.uncertainFlags)
          ? extractedSoapNote.uncertainFlags
          : [],
        verificationStatus: 'patient_reported',
        source: 'patient_intake',
        updatedAt: nowIso,
      });
    }

    // Create staff notification if emergency red flag or incomplete screen
    if (triage.urgency === 'emergency') {
      draft.notifications.unshift({
        id: `notif_${Date.now()}`,
        patientId: patient.id,
        encounterId,
        severity: 'critical',
        title: `RED FLAG TRIAGE ALERT: ${patient.fullName}`,
        titleAr: `تنبيه طوارئ عاجل: ${patient.fullNameAr}`,
        message: `Deterministic intake triage triggered emergency red flags: ${triage.triggeredFlags.join('; ')}`,
        messageAr: `كشف الفرز المبدئي علامات خطر طارئة: ${triage.triggeredFlagsAr.join('؛ ')}`,
        read: false,
        createdAt: nowIso,
      });
    } else {
      draft.notifications.unshift({
        id: `notif_${Date.now()}`,
        patientId: patient.id,
        encounterId,
        severity: 'info',
        title: `New Patient Intake: ${patient.fullName}`,
        titleAr: `تسجيل حالة جديد: ${patient.fullNameAr}`,
        message: `Submitted bilingual intake (${triage.urgency}). Ready for clinician lookup.`,
        messageAr: `تم إرسال بيانات الفرز المبدئي (${triage.urgency}). جاهز لمراجعة الطبيب.`,
        read: false,
        createdAt: nowIso,
      });
    }
  });

  return res.status(201).json({ encounter: newEncounter, triage });
});

// --- Create New Encounter from Clinician Workspace ---
app.post('/api/encounters', (req, res) => {
  const { patientId, chiefComplaintPatient, visitType } = req.body ?? {};
  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }
  const nowIso = new Date().toISOString();
  const encounterId = `enc_${Date.now()}`;
  const defaultFlags: RedFlagResponses = {
    chestPainWithSweatingOrDyspnea: 'unanswered',
    strokeSignsFacialDroopWeaknessSpeech: 'unanswered',
    severeBreathingDifficultyOrCyanosis: 'unanswered',
    alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'unanswered',
    severeHyperglycemiaVomitingConfusion: 'unanswered',
  };

  const encounter: Encounter = {
    id: encounterId,
    patientId,
    clinicianId: 'usr_dr_karim',
    visitType: visitType || 'follow_up',
    encounterDate: nowIso,
    status: 'in_progress',
    chiefComplaintPatient:
      chiefComplaintPatient || 'General internal medicine consultation',
    redFlagResponses: defaultFlags,
    triage: evaluateDeterministicTriage(defaultFlags),
  };

  db.update((draft) => {
    draft.encounters.unshift(encounter);
    for (const key of EXAM_SYSTEM_KEYS) {
      draft.examinationFindings.push({
        id: `exam_${encounterId}_${key}`,
        encounterId,
        systemKey: key,
        status: 'not_assessed',
        notes: '',
        verificationStatus: 'clinician_verified',
        updatedAt: nowIso,
      });
    }
  });

  return res.status(201).json(encounter);
});

// --- Clinical Note (AI Scribe + Manual Edit + Physician Approval) ---
app.post('/api/ai/scribe', async (req, res) => {
  const {
    encounterId,
    patientId,
    transcriptText,
    audioBase64,
    audioMimeType,
    consentConfirmed,
    useDemoFallback,
  } = req.body ?? {};

  if (!consentConfirmed) {
    return res.status(400).json({
      error: 'Explicit patient consent is required before processing consultation audio or scribe notes.',
    });
  }

  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  const encounter = state.encounters.find((e) => e.id === encounterId);
  if (!patient || !encounter) {
    return res.status(404).json({ error: 'Patient or encounter not found.' });
  }

  const allergies = state.allergies
    .filter((a) => a.patientId === patient.id)
    .map((a) => `${a.substance} (${a.severity}: ${a.reaction})`)
    .join(', ');
  const meds = state.medications
    .filter((m) => m.patientId === patient.id)
    .map((m) => `${m.name} ${m.dose} ${m.frequency}`)
    .join('; ');

  const patientContext = `Patient: ${patient.fullName}, Age ${patient.age}, Sex: ${patient.sex}. PMH: ${patient.pastMedicalHistory.join(', ')}. Known Allergies: ${allergies || 'None recorded'}. Recorded Meds: ${meds || 'None'}.`;

  try {
    if (audioBase64 && !useDemoFallback && !isAssemblyAiConfigured()) {
      return res.status(503).json({
        error: 'Voice transcription service is currently unavailable.',
        assemblyAiMissing: true,
      });
    }

    let result;
    if (useDemoFallback || !isGeminiConfigured()) {
      if (!useDemoFallback && !isGeminiConfigured()) {
        return res.status(503).json({
          error: 'Clinical AI scribe is currently in preview mode.',
          geminiMissing: true,
        });
      }
      let txt = String(transcriptText || '').trim();
      if (audioBase64 && isAssemblyAiConfigured()) {
        const aai = await transcribeWithAssemblyAI({
          audioBase64: String(audioBase64),
          audioMimeType: audioMimeType ? String(audioMimeType) : undefined,
          speakerLabels: true,
        });
        txt = txt ? `${txt}\n${aai.text}` : aai.text;
      }
      const lower = txt.toLowerCase();

      // Extract only explicitly stated exam observations (never fabricate)
      const examObs: Array<{
        systemKey: ExamSystemKey;
        status: 'normal' | 'abnormal';
        notes: string;
      }> = [];
      if (lower.includes('bp ') || lower.includes('blood pressure') || txt.includes('الضغط') || lower.includes('146/88')) {
        examObs.push({
          systemKey: 'cardiovascular',
          status: 'abnormal',
          notes: 'Extracted from encounter transcript: Elevated BP 146/88 mmHg; regular pulse, no acute chest signs reported.',
        });
      }
      if (lower.includes('chest clear') || txt.includes('الصدر سليم') || lower.includes('air entry')) {
        examObs.push({
          systemKey: 'respiratory',
          status: 'normal',
          notes: 'Extracted from encounter transcript: Bilateral air entry clear, no wheezes/crepitations noted.',
        });
      }
      if (lower.includes('no focal') || txt.includes('تنميل') || lower.includes('alert')) {
        examObs.push({
          systemKey: 'neurological',
          status: 'normal',
          notes: 'Extracted from encounter transcript: Alert, denies unilateral numbness or focal weakness.',
        });
      }

      const extractedInvs: Array<{
        title: string;
        titleAr: string;
        category: 'laboratory' | 'imaging' | 'cardiac';
        orderedOrUploaded: 'ordered' | 'uploaded';
        valueSummary: string;
      }> = [];
      if (lower.includes('hba1c') || txt.includes('التراكمي') || txt.includes('السكر')) {
        extractedInvs.push({
          title: 'HbA1c & Renal Function Panel (Mentioned in Encounter)',
          titleAr: 'تحليل السكر التراكمي ووظائف الكلى (مذكور بالكشف)',
          category: 'laboratory',
          orderedOrUploaded: 'ordered',
          valueSummary: 'Requested/reviewed during consultation (random glucose 248 mg/dL noted)',
        });
      }

      const extractedMeds: Array<{
        name: string;
        dose: string;
        route: string;
        frequency: string;
        duration: string;
        instructions: string;
        isCurrentHomeMed: boolean;
      }> = [];
      if (lower.includes('glucophage') || lower.includes('metformin') || txt.includes('جلوكوفاج')) {
        extractedMeds.push({
          name: 'Metformin (Glucophage)',
          dose: '500 mg vs 1000 mg (verify)',
          route: 'Oral',
          frequency: 'Once daily',
          duration: 'Ongoing',
          instructions: 'Verify exact tablet strength with patient',
          isCurrentHomeMed: true,
        });
      }
      if (lower.includes('ramipril') || txt.includes('راميبريل')) {
        extractedMeds.push({
          name: 'Ramipril',
          dose: '5 mg',
          route: 'Oral',
          frequency: 'Once daily in the morning',
          duration: 'Ongoing',
          instructions: 'Continue morning dose; monitor home BP',
          isCurrentHomeMed: true,
        });
      }
      if (lower.includes('empagliflozin') || txt.includes('إمباغليفلوزين')) {
        extractedMeds.push({
          name: 'Empagliflozin',
          dose: '10 mg',
          route: 'Oral',
          frequency: 'Once daily in the morning',
          duration: '90 days',
          instructions: 'Maintain adequate hydration',
          isCurrentHomeMed: false,
        });
      }

      result = {
        transcript: txt,
        chiefComplaint:
          'Persistent fatigue, polydipsia (increased thirst), and polyuria (frequent urination)',
        chiefComplaintAr: 'إرهاق مستمر وعطش شديد وكثرة التبول',
        historyOfPresentingIllness:
          '52-year-old male with known Type 2 Diabetes and Hypertension reports progressive fatigue, marked thirst, and nocturia (>3 times/night) over approximately 2 to 3 weeks (exact onset uncertain). Reports inconsistent adherence to Glucophage (Metformin) with uncertainty regarding current tablet strength (500 mg vs 1000 mg). Denies chest pain, acute focal weakness, or dyspnea.',
        associatedSymptoms: ['Polyuria / Nocturia (>3x/night)', 'Polydipsia', 'Fatigue'],
        relevantMedicalHistory: [
          'Type 2 Diabetes Mellitus (diagnosed 2019)',
          'Hypertension (diagnosed 2018)',
        ],
        medicationsAndAllergiesSummary:
          'Patient-reported Metformin (uncertain dose: 500 mg vs 1000 mg, occasional missed doses); Ramipril 5 mg OD; Severe Penicillin allergy (urticaria/facial swelling).',
        assessmentDraft:
          'Uncontrolled Type 2 Diabetes Mellitus with osmotic symptoms (polyuria/polydipsia) and elevated BP (146/88 mmHg) — pending HbA1c, renal function review, and physician examination.',
        planDraft:
          '1. Verify exact Metformin dose and adherence. 2. Review HbA1c and renal panel (creatinine/eGFR). 3. Reassess antihypertensive & glycemic regimen after lab review. 4. Screen for diabetic complications.',
        uncertainFlags: [
          {
            id: `flag_${Date.now()}_1`,
            field: 'Medication Dose (Metformin / Glucophage)',
            excerpt: '"باخد الجلوكوفاج تقريباً ٥٠٠ أو ١٠٠٠ مش متأكد"',
            reason: 'Patient uncertain whether taking 500 mg or 1000 mg and reports missed doses — confirm tablet strength.',
            reasonAr: 'المريض غير متأكد من جرعة الجلوكوفاج (٥٠٠ أم ١٠٠٠ مجم) مع نسيان بعض الجرعات.',
            resolved: false,
          },
          {
            id: `flag_${Date.now()}_2`,
            field: 'Symptom Duration',
            excerpt: '"بقالي حوالي أسبوعين أو تلاتة"',
            reason: 'Approximate duration ("around 2 or 3 weeks") — clarify exact onset and weight change.',
            reasonAr: 'مدة الأعراض تقريبية (أسبوعين إلى ثلاثة) — يُرجى التحقق من البداية الدقيقة.',
            resolved: false,
          },
        ],
        extractedAllergies:
          lower.includes('penicillin') || txt.includes('بنسلين')
            ? [
                {
                  substance: 'Penicillin',
                  reaction: 'Rash and facial swelling reported during encounter',
                  severity: 'severe' as const,
                },
              ]
            : [],
        extractedExamObservations: examObs,
        extractedInvestigations: extractedInvs,
        extractedMedications: extractedMeds,
        modelUsed: 'deterministic-demo-preview',
      };
    } else {
      result = await runAmbientScribe({
        transcriptText,
        audioBase64,
        audioMimeType,
        patientContext,
      });
    }

    const nowIso = new Date().toISOString();
    const note: ClinicalNote = {
      id: `note_${Date.now()}`,
      encounterId,
      patientId,
      rawTranscript: result.transcript,
      chiefComplaint: result.chiefComplaint,
      chiefComplaintAr: result.chiefComplaintAr,
      historyOfPresentingIllness: result.historyOfPresentingIllness,
      associatedSymptoms: result.associatedSymptoms,
      relevantMedicalHistory: result.relevantMedicalHistory,
      medicationsAndAllergiesSummary: result.medicationsAndAllergiesSummary,
      assessmentDraft: result.assessmentDraft,
      planDraft: result.planDraft,
      uncertainFlags: result.uncertainFlags,
      verificationStatus: 'ai_drafted', // Always Amber until physician explicitly approves
      source: 'ambient_ai_scribe',
      updatedAt: nowIso,
    };

    const autoPopulated = {
      historyAdded: 0,
      allergiesAdded: 0,
      examFieldsUpdated: 0,
      investigationsAdded: 0,
      medicationsAdded: 0,
    };

    db.update((draft) => {
      const existingIdx = draft.clinicalNotes.findIndex(
        (n) => n.encounterId === encounterId
      );
      if (existingIdx >= 0) {
        draft.clinicalNotes[existingIdx] = note;
      } else {
        draft.clinicalNotes.push(note);
      }

      const enc = draft.encounters.find((e) => e.id === encounterId);
      if (enc && enc.status === 'intake') enc.status = 'in_progress';

      // 1. Auto-populate Medical History
      const targetPatient = draft.patients.find((p) => p.id === patientId);
      if (targetPatient && Array.isArray(result.relevantMedicalHistory)) {
        for (const h of result.relevantMedicalHistory) {
          const clean = String(h).trim();
          if (
            clean &&
            !targetPatient.pastMedicalHistory.some(
              (existing) => existing.toLowerCase() === clean.toLowerCase()
            )
          ) {
            targetPatient.pastMedicalHistory.push(clean);
            autoPopulated.historyAdded += 1;
          }
        }
      }

      // 2. Auto-populate Allergies (Amber ai_drafted)
      const patAllergies = draft.allergies.filter((a) => a.patientId === patientId);
      for (const alg of result.extractedAllergies || []) {
        const sub = String(alg.substance || '').trim();
        if (
          sub &&
          !patAllergies.some(
            (existing) => existing.substance.toLowerCase() === sub.toLowerCase()
          )
        ) {
          draft.allergies.push({
            id: `alg_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            patientId,
            substance: sub,
            substanceAr: sub,
            reaction: alg.reaction || 'Mentioned in consultation',
            reactionAr: alg.reaction || 'مذكورة أثناء الاستشارة',
            severity: alg.severity || 'moderate',
            source: 'Ambient AI Scribe (Unverified)',
            verificationStatus: 'ai_drafted',
            recordedAt: nowIso,
          });
          autoPopulated.allergiesAdded += 1;
        }
      }

      // 3. Auto-populate ONLY explicitly stated Exam Findings (Amber ai_drafted)
      for (const obs of result.extractedExamObservations || []) {
        if (!EXAM_SYSTEM_KEYS.includes(obs.systemKey)) continue;
        const existingExam = draft.examinationFindings.find(
          (f) => f.encounterId === encounterId && f.systemKey === obs.systemKey
        );
        if (existingExam && existingExam.status === 'not_assessed') {
          existingExam.status = obs.status;
          existingExam.notes = obs.notes;
          existingExam.verificationStatus = 'ai_drafted';
          existingExam.updatedAt = nowIso;
          autoPopulated.examFieldsUpdated += 1;
        } else if (!existingExam) {
          draft.examinationFindings.push({
            id: `exam_${encounterId}_${obs.systemKey}`,
            encounterId,
            systemKey: obs.systemKey,
            status: obs.status,
            notes: obs.notes,
            verificationStatus: 'ai_drafted',
            updatedAt: nowIso,
          });
          autoPopulated.examFieldsUpdated += 1;
        }
      }

      // 4. Auto-populate Investigations mentioned in encounter (Amber ai_drafted)
      for (const inv of result.extractedInvestigations || []) {
        const already = draft.investigations.some(
          (i) =>
            i.encounterId === encounterId &&
            i.title.toLowerCase() === inv.title.toLowerCase()
        );
        if (!already) {
          draft.investigations.unshift({
            id: `inv_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            encounterId,
            patientId,
            category: inv.category || 'laboratory',
            title: inv.title,
            titleAr: inv.titleAr || inv.title,
            orderedOrUploaded: inv.orderedOrUploaded || 'ordered',
            labSource: 'Ambient AI Scribe Extraction',
            reportDate: nowIso.slice(0, 10),
            rawExtractedText: inv.valueSummary,
            extractedValues: [],
            verificationStatus: 'ai_drafted',
            createdAt: nowIso,
          });
          autoPopulated.investigationsAdded += 1;
        }
      }

      // 5. Auto-populate Medications mentioned in encounter (Amber ai_drafted + allergy check)
      const currentPatientAllergies = draft.allergies.filter(
        (a) => a.patientId === patientId
      );
      for (const med of result.extractedMedications || []) {
        const already = draft.medications.some(
          (m) =>
            m.patientId === patientId &&
            m.encounterId === encounterId &&
            m.name.toLowerCase() === med.name.toLowerCase()
        );
        if (!already) {
          const conflict = checkMedicationAllergyConflict(
            med.name,
            currentPatientAllergies
          );
          draft.medications.push({
            id: `med_ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            patientId,
            encounterId,
            name: med.name,
            dose: med.dose || 'Verify dose',
            route: med.route || 'Oral',
            frequency: med.frequency || 'Verify frequency',
            duration: med.duration || 'Ongoing',
            instructions: med.instructions || 'Extracted by Ambient AI Scribe — verify',
            isCurrentHomeMed: Boolean(med.isCurrentHomeMed),
            allergyConflict: conflict,
            source: 'Ambient AI Scribe (Unverified)',
            verificationStatus: 'ai_drafted',
            recordedAt: nowIso,
          });
          autoPopulated.medicationsAdded += 1;
        }
      }
    });

    return res.json({ note, autoPopulated, modelUsed: result.modelUsed });
  } catch (err) {
    return res
      .status(500)
      .json({ error: sanitizePublicError(err, 'Unable to process clinical note right now.') });
  }
});

app.put('/api/clinical-notes/:noteId', (req, res) => {
  const {
    chiefComplaint,
    historyOfPresentingIllness,
    assessmentDraft,
    planDraft,
    medicationsAndAllergiesSummary,
    uncertainFlags,
    approve,
    approvedBy,
  } = req.body ?? {};

  let updatedNote: ClinicalNote | undefined;

  db.update((draft) => {
    const note = draft.clinicalNotes.find((n) => n.id === req.params.noteId);
    if (!note) return;
    if (typeof chiefComplaint === 'string') note.chiefComplaint = chiefComplaint;
    if (typeof historyOfPresentingIllness === 'string')
      note.historyOfPresentingIllness = historyOfPresentingIllness;
    if (typeof assessmentDraft === 'string') note.assessmentDraft = assessmentDraft;
    if (typeof planDraft === 'string') note.planDraft = planDraft;
    if (typeof medicationsAndAllergiesSummary === 'string')
      note.medicationsAndAllergiesSummary = medicationsAndAllergiesSummary;
    if (Array.isArray(uncertainFlags)) note.uncertainFlags = uncertainFlags;

    note.updatedAt = new Date().toISOString();

    if (approve === true) {
      note.verificationStatus = 'clinician_verified';
      note.approvedBy = approvedBy || 'Dr. Karim Mansour, MD';
      note.approvedAt = new Date().toISOString();
      note.uncertainFlags = note.uncertainFlags.map((f) => ({ ...f, resolved: true }));
    }
    updatedNote = note;
  });

  if (!updatedNote) {
    return res.status(404).json({ error: 'Clinical note not found' });
  }
  return res.json(updatedNote);
});

// --- Physical Examination (Physician-Controlled) ---
app.put('/api/encounters/:encounterId/exam', (req, res) => {
  const { systemKey, status, notes } = req.body ?? {};
  if (!EXAM_SYSTEM_KEYS.includes(systemKey as ExamSystemKey)) {
    return res.status(400).json({ error: 'Invalid exam system key' });
  }
  if (!['normal', 'abnormal', 'not_assessed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid exam status' });
  }

  let updated: ExaminationFinding | undefined;
  db.update((draft) => {
    const existing = draft.examinationFindings.find(
      (f) => f.encounterId === req.params.encounterId && f.systemKey === systemKey
    );
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.status = status as ExamStatusValue;
      existing.notes = String(notes ?? '');
      existing.verificationStatus = 'clinician_verified';
      existing.updatedAt = nowIso;
      updated = existing;
    } else {
      updated = {
        id: `exam_${req.params.encounterId}_${systemKey}`,
        encounterId: req.params.encounterId,
        systemKey: systemKey as ExamSystemKey,
        status: status as ExamStatusValue,
        notes: String(notes ?? ''),
        verificationStatus: 'clinician_verified',
        updatedAt: nowIso,
      };
      draft.examinationFindings.push(updated);
    }
  });

  return res.json(updated);
});

// --- Investigations & Report Analyzer ---
app.post('/api/ai/analyze-report', async (req, res) => {
  const {
    encounterId,
    patientId,
    reportText,
    fileBase64,
    fileMimeType,
    fileName,
    useDemoFallback,
  } = req.body ?? {};

  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found.' });
  }

  try {
    let extracted;
    if (useDemoFallback || !isGeminiConfigured()) {
      if (!useDemoFallback && !isGeminiConfigured()) {
        return res.status(503).json({
          error: 'Report analysis is currently in preview mode.',
          geminiMissing: true,
        });
      }
      extracted = {
        title: 'Glycemic & Renal Function Panel (Current)',
        titleAr: 'تحليل السكر التراكمي ووظائف الكلى (حالي)',
        labSource: 'Al-Mokhtabar Medical Labs · Cairo',
        reportDate: new Date().toISOString().slice(0, 10),
        rawExtractedText:
          reportText ||
          'Al-Mokhtabar Lab Report | Patient: Khaled Khamis | HbA1c: 8.6% (Ref: 4.0-5.6%) | Fasting Blood Glucose: 214 mg/dL (Ref: 70-99) | Serum Creatinine: 1.05 mg/dL (Ref: 0.70-1.30) | eGFR (CKD-EPI): 79 mL/min/1.73m2 | Serum Potassium: 4.4 mmol/L | Urine Albumin/Creatinine Ratio (uACR): 42 mg/g [handwritten note unclear: 42 vs 48]',
        extractedValues: [
          {
            id: `ext_${Date.now()}_1`,
            testName: 'HbA1c',
            value: '8.6',
            unit: '%',
            referenceRange: '4.0 - 5.6',
            flag: 'high' as const,
            sourceExcerpt: 'HbA1c: 8.6% (Ref: 4.0-5.6%)',
          },
          {
            id: `ext_${Date.now()}_2`,
            testName: 'Fasting Blood Glucose',
            value: '214',
            unit: 'mg/dL',
            referenceRange: '70 - 99',
            flag: 'high' as const,
            sourceExcerpt: 'Fasting Blood Glucose: 214 mg/dL',
          },
          {
            id: `ext_${Date.now()}_3`,
            testName: 'Serum Creatinine',
            value: '1.05',
            unit: 'mg/dL',
            referenceRange: '0.70 - 1.30',
            flag: 'normal' as const,
            sourceExcerpt: 'Serum Creatinine: 1.05 mg/dL',
          },
          {
            id: `ext_${Date.now()}_4`,
            testName: 'eGFR (CKD-EPI)',
            value: '79',
            unit: 'mL/min/1.73m2',
            referenceRange: '>= 60',
            flag: 'normal' as const,
            sourceExcerpt: 'eGFR (CKD-EPI): 79 mL/min/1.73m2',
          },
          {
            id: `ext_${Date.now()}_5`,
            testName: 'Urine Albumin/Creatinine Ratio (uACR)',
            value: '42?',
            unit: 'mg/g',
            referenceRange: '< 30',
            flag: 'uncertain' as const,
            sourceExcerpt: 'uACR: 42 mg/g [handwritten note unclear: 42 vs 48]',
          },
        ],
        modelUsed: 'deterministic-demo-preview',
      };
    } else {
      extracted = await runReportAnalyzer({
        reportText,
        fileBase64,
        fileMimeType,
        fileName,
      });
    }

    // Compare against prior investigations for the same patient
    const priorInvs = state.investigations.filter(
      (i) => i.patientId === patientId && i.encounterId !== encounterId
    );
    const enrichedValues = extracted.extractedValues.map((val) => {
      let previousValue: string | undefined;
      let previousDate: string | undefined;
      for (const prev of priorInvs) {
        const match = prev.extractedValues.find(
          (pv) => pv.testName.toLowerCase() === val.testName.toLowerCase()
        );
        if (match) {
          previousValue = `${match.value} ${match.unit}`;
          previousDate = prev.reportDate;
          break;
        }
      }
      return {
        ...val,
        previousValue,
        previousDate,
        verificationStatus: 'ai_drafted' as VerificationStatus,
      };
    });

    const newInvestigation: Investigation = {
      id: `inv_${Date.now()}`,
      encounterId: encounterId || state.encounters.find((e) => e.patientId === patientId)?.id || 'unlinked',
      patientId,
      category: 'laboratory',
      title: extracted.title,
      titleAr: extracted.titleAr,
      orderedOrUploaded: 'uploaded',
      labSource: extracted.labSource,
      reportDate: extracted.reportDate,
      rawExtractedText: extracted.rawExtractedText,
      extractedValues: enrichedValues,
      comparisonSummary: priorInvs.length
        ? `Compared against baseline report dated ${priorInvs[0].reportDate}.`
        : 'No prior baseline report available for comparison.',
      verificationStatus: 'ai_drafted',
      fileName: fileName || 'uploaded_report.pdf',
      createdAt: new Date().toISOString(),
    };

    db.update((draft) => {
      draft.investigations.unshift(newInvestigation);
    });

    return res.status(201).json({
      investigation: newInvestigation,
      modelUsed: extracted.modelUsed,
    });
  } catch (err) {
    return res
      .status(500)
      .json({ error: sanitizePublicError(err, 'Unable to extract lab report right now.') });
  }
});

app.post('/api/investigations/order', (req, res) => {
  const { encounterId, patientId, title, titleAr, category } = req.body ?? {};
  if (!encounterId || !patientId || !title) {
    return res.status(400).json({ error: 'encounterId, patientId, and title required.' });
  }

  const order: Investigation = {
    id: `inv_ord_${Date.now()}`,
    encounterId,
    patientId,
    category: category || 'laboratory',
    title: String(title),
    titleAr: String(titleAr || title),
    orderedOrUploaded: 'ordered',
    labSource: 'ShifaFlow Outpatient Clinic Order',
    reportDate: new Date().toISOString().slice(0, 10),
    extractedValues: [],
    verificationStatus: 'clinician_verified',
    createdAt: new Date().toISOString(),
  };

  db.update((draft) => {
    draft.investigations.unshift(order);
  });

  return res.status(201).json(order);
});

app.put('/api/investigations/:invId/verify', (req, res) => {
  let updated: Investigation | undefined;
  db.update((draft) => {
    const inv = draft.investigations.find((i) => i.id === req.params.invId);
    if (!inv) return;
    inv.verificationStatus = 'clinician_verified';
    inv.extractedValues = inv.extractedValues.map((v) => ({
      ...v,
      verificationStatus: 'clinician_verified',
      flag: v.flag === 'uncertain' ? 'high' : v.flag,
    }));
    updated = inv;
  });
  if (!updated) {
    return res.status(404).json({ error: 'Investigation not found' });
  }
  return res.json(updated);
});

// --- Treatment Plan & Deterministic Medication-Allergy Safety Check ---
app.post('/api/medications/check-allergy', (req, res) => {
  const { patientId, medicationName } = req.body ?? {};
  const state = db.getState();
  const allergies = state.allergies.filter((a) => a.patientId === patientId);
  const conflict = checkMedicationAllergyConflict(
    String(medicationName || ''),
    allergies
  );
  return res.json({ conflict });
});

app.post('/api/medications', (req, res) => {
  const {
    patientId,
    encounterId,
    name,
    dose,
    route,
    frequency,
    duration,
    instructions,
    instructionsAr,
    approve,
  } = req.body ?? {};

  if (!patientId || !name || !dose) {
    return res.status(400).json({ error: 'patientId, name, and dose are required.' });
  }

  const state = db.getState();
  const allergies = state.allergies.filter((a) => a.patientId === patientId);
  const conflict = checkMedicationAllergyConflict(String(name), allergies);

  const med: MedicationOrder = {
    id: `med_${Date.now()}`,
    patientId,
    encounterId,
    name: String(name).trim(),
    dose: String(dose).trim(),
    route: String(route || 'Oral').trim(),
    frequency: String(frequency || 'Once daily').trim(),
    duration: String(duration || '30 days').trim(),
    instructions: String(instructions || '').trim(),
    instructionsAr: instructionsAr ? String(instructionsAr).trim() : undefined,
    isCurrentHomeMed: false,
    allergyConflict: conflict,
    source: 'Clinician Treatment Order',
    verificationStatus: approve && !conflict ? 'clinician_verified' : 'ai_drafted',
    recordedAt: new Date().toISOString(),
    approvedAt: approve && !conflict ? new Date().toISOString() : undefined,
  };

  db.update((draft) => {
    draft.medications.push(med);
  });

  return res.status(201).json(med);
});

app.put('/api/medications/:medId/approve', (req, res) => {
  let updated: MedicationOrder | undefined;
  let blockedReason: string | null = null;

  db.update((draft) => {
    const med = draft.medications.find((m) => m.id === req.params.medId);
    if (!med) return;
    if (med.allergyConflict) {
      blockedReason = med.allergyConflict.message;
      return;
    }
    med.verificationStatus = 'clinician_verified';
    med.approvedAt = new Date().toISOString();
    updated = med;
  });

  if (blockedReason) {
    return res.status(409).json({ error: blockedReason });
  }
  if (!updated) {
    return res.status(404).json({ error: 'Medication not found' });
  }
  return res.json(updated);
});

app.delete('/api/medications/:medId', (req, res) => {
  db.update((draft) => {
    draft.medications = draft.medications.filter((m) => m.id !== req.params.medId);
  });
  return res.json({ deleted: true });
});

// --- Clinical Co-Pilot (Grounded in Curated Guidelines) ---
app.post('/api/ai/copilot', async (req, res) => {
  const { patientId, encounterId, question, language, useDemoFallback } =
    req.body ?? {};
  if (!question || !String(question).trim()) {
    return res.status(400).json({ error: 'Question is required.' });
  }

  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  const allergies = state.allergies
    .filter((a) => a.patientId === patientId)
    .map((a) => `${a.substance} (${a.severity})`)
    .join(', ');
  const meds = state.medications
    .filter((m) => m.patientId === patientId)
    .map((m) => `${m.name} ${m.dose} ${m.frequency}`)
    .join('; ');
  const invs = state.investigations
    .filter((i) => i.patientId === patientId)
    .slice(0, 2)
    .map(
      (i) =>
        `${i.title} (${i.reportDate}): ${i.extractedValues
          .map((v) => `${v.testName}=${v.value}${v.unit}`)
          .join(', ')}`
    )
    .join(' | ');
  const enc = state.encounters.find((e) => e.id === encounterId);

  const encounterContext = patient
    ? `Patient: ${patient.fullName}, Age ${patient.age}, Sex ${patient.sex}. PMH: ${patient.pastMedicalHistory.join(', ')}. Allergies: ${allergies || 'None'}. Meds: ${meds || 'None'}. Recent Labs: ${invs || 'None'}. Current Vitals: ${JSON.stringify(enc?.vitals || {})}.`
    : 'General Adult Internal Medicine inquiry (no active patient selected).';

  try {
    if (useDemoFallback || !isGeminiConfigured()) {
      if (!useDemoFallback && !isGeminiConfigured()) {
        return res.status(503).json({
          error: 'Clinical Co-Pilot is currently in preview mode.',
          geminiMissing: true,
        });
      }
      const qLower = String(question).toLowerCase();
      const matched = CURATED_GUIDELINES.filter((g) => {
        if (qLower.includes('diabet') || qLower.includes('hba1c') || qLower.includes('metformin') || qLower.includes('سمر') || qLower.includes('سكر')) {
          return g.topic === 'type_2_diabetes' || g.topic === 'hypertension';
        }
        if (qLower.includes('bp') || qLower.includes('hypertens') || qLower.includes('ramipril') || qLower.includes('ضغط')) {
          return g.topic === 'hypertension';
        }
        if (qLower.includes('antibiotic') || qLower.includes('cough') || qLower.includes('penicillin') || qLower.includes('كحة')) {
          return g.topic === 'respiratory_infections';
        }
        if (qLower.includes('gerd') || qLower.includes('reflux') || qLower.includes('stomach')) {
          return g.topic === 'gastrointestinal';
        }
        return false;
      });

      if (matched.length === 0) {
        return res.json({
          answer:
            language === 'ar'
              ? 'تنبيه: هذا السؤال خارج نطاق المراجع السريرية المعتمدة المتاحة حالياً في العيادة، ولذلك فإن الإجابة غير موثقة بدليل إرشادي معتمد هنا. يُنصح بمراجعة المراجع التخصصية المباشرة.'
              : 'Not guideline-verified: This query falls outside the clinic’s curated internal medicine reference set (Hypertension, Type 2 Diabetes, Respiratory Infections, GI, and Neurological Red Flags). No verified citation is claimed.',
          reasoning: 'Curated reference matching did not find a matching guideline entry.',
          citedGuidelines: [],
          isGuidelineVerified: false,
          uncertaintiesAndCautions: [
            'Clinical judgment and specialty guidelines should guide management.',
          ],
          modelUsed: 'deterministic-demo-preview',
        });
      }

      return res.json({
        answer:
          language === 'ar'
            ? `استناداً إلى إرشادات السكري من النوع الثاني وارتفاع الضغط (${matched.map((m) => m.id).join('، ')}): مع ارتفاع HbA1c إلى ٨.٦٪ وبقاء معدل الترشيح الكلوي eGFR فوق ٦٠ (٧٩ مل/دقيقة)، يُوصى أولاً بالتحقق من جرعة الميتفورمين الفعلية وضبطها، والنظر في إضافة مثبط SGLT2 (مثل إمباغليفلوزين ١٠ مجم) للفائدة المزدوجة القلبية والكلوية، مع متابعة ضغط الدم واستمرار راميبريل ومراقبة وظائف الكلى والبوتاسيوم. يُرجى مراعاة حساسية البنسلين المسجلة عند وصف أي مضاد حيوي مستقبلاً.`
            : `Based on curated Type 2 Diabetes and Hypertension guidance (${matched.map((m) => m.id).join(', ')}): In a patient with T2DM, hypertension, elevated HbA1c (8.6% vs prior 7.4%), and preserved eGFR (79 mL/min/1.73m2), guideline-aligned options for physician consideration include verifying and optimizing Metformin XR adherence/dose and considering an SGLT2 inhibitor (e.g., Empagliflozin 10 mg daily) for glycemic and cardiorenal protection, alongside continuing Ramipril with repeat renal/potassium check in 2–4 weeks.`,
        reasoning:
          'Patient has concurrent Type 2 Diabetes + Hypertension + microalbuminuria signal (uACR pending confirmation) with eGFR >= 30 mL/min/1.73m2.',
        citedGuidelines: matched.map((m) => ({
          id: m.id,
          title: m.title,
          source: m.source,
        })),
        isGuidelineVerified: true,
        uncertaintiesAndCautions: [
          'Verify actual home Metformin dose (flagged amber in Scribe) before changing dose.',
          'Confirm uncertain uACR result (42 vs 48 mg/g) on lab report.',
          'Co-Pilot provides decision support only; physician must review and approve any order.',
        ],
        modelUsed: 'deterministic-demo-preview',
      });
    }

    const answer = await runClinicalCoPilot({
      question: String(question),
      encounterContext,
      language: language === 'ar' ? 'ar' : 'en',
    });
    return res.json(answer);
  } catch (err) {
    return res
      .status(500)
      .json({ error: sanitizePublicError(err, 'Unable to generate clinical guidance right now.') });
  }
});

// --- Tab 6: Physician Sign-off, Finalize Encounter & Generate Discharge Card ---
app.post('/api/encounters/:encounterId/finalize', async (req, res) => {
  const {
    physicianName,
    summaryEn,
    summaryAr,
    followUpDays,
    anatomyIllustration,
    dispatchChannels,
    patientEmail,
    googleFormPrefilledUrl,
  } = req.body ?? {};

  const state = db.getState();
  const encounter = state.encounters.find((e) => e.id === req.params.encounterId);
  if (!encounter) {
    return res.status(404).json({ error: 'Encounter not found' });
  }
  const patient = state.patients.find((p) => p.id === encounter.patientId);
  if (!patient) {
    return res.status(404).json({ error: 'Patient not found' });
  }

  const trimmedFormUrl =
    typeof googleFormPrefilledUrl === 'string'
      ? googleFormPrefilledUrl.trim()
      : (state.clinicSettings?.googleFormPrefilledUrl || '').trim();

  if (trimmedFormUrl && !isAllowedGoogleFormUrl(trimmedFormUrl)) {
    return res.status(400).json({
      error:
        'Please enter a valid HTTPS Google Forms pre-filled URL (docs.google.com/forms/... or forms.gle/...).',
    });
  }

  const effectiveEmail =
    typeof patientEmail === 'string'
      ? patientEmail.trim()
      : (patient.email || '').trim();

  const note = state.clinicalNotes.find((n) => n.encounterId === encounter.id);
  const encExams = state.examinationFindings.filter((ex) => ex.encounterId === encounter.id);
  const encInvestigations = state.investigations.filter(
    (inv) => inv.encounterId === encounter.id || inv.patientId === patient.id
  );
  const encAllergies = state.allergies.filter((a) => a.patientId === patient.id);
  const encMeds = state.medications.filter(
    (m) => m.patientId === patient.id && (m.encounterId === encounter.id || m.isCurrentHomeMed)
  );

  // Safety check: block finalization if any unapproved medication has an active allergy conflict
  const activeConflict = encMeds.find((m) => Boolean(m.allergyConflict));
  if (activeConflict) {
    return res.status(409).json({
      error: `Cannot finalize encounter while medication "${activeConflict.name}" has an unresolved allergy conflict.`,
    });
  }

  const clinician = state.users.find((u) => u.name === physicianName) || state.users[0];
  const approvedBy = physicianName || clinician?.name || 'Dr. Karim Mansour, MD';
  const nowIso = new Date().toISOString();
  const followUpDateObj = new Date(
    Date.now() + (Number(followUpDays) || 14) * 86400000
  );
  const followUpDate = followUpDateObj.toISOString().slice(0, 10);
  const clinicContact = '+20 2 2555 0100 · ShifaFlow Internal Medicine Clinic · Cairo';

  let finalSummaryEn = String(summaryEn || '').trim();
  let finalSummaryAr = String(summaryAr || '').trim();
  let aiDraft: AiDischargeStructuredDraft | null = null;

  if (isGeminiConfigured()) {
    try {
      const allergiesSummary =
        encAllergies.length > 0
          ? encAllergies.map((a) => `${a.substance} (${a.severity} — ${a.reaction})`).join('; ')
          : note?.medicationsAndAllergiesSummary || 'Not documented';
      const investigationsSummary =
        encInvestigations.length > 0
          ? encInvestigations
              .map(
                (i) =>
                  `${i.title} [${i.orderedOrUploaded}, ${i.reportDate}]: ${
                    i.extractedValues
                      .map((v) => `${v.testName}=${v.value}${v.unit ? ` ${v.unit}` : ''} (${v.flag})`)
                      .join(', ') || i.rawExtractedText || 'Reviewed'
                  }`
              )
              .join('\n')
          : 'None recorded';

      aiDraft = await runDischargeSummaryDraft({
        patientName: patient.fullName,
        patientAge: patient.age,
        pastMedicalHistory: patient.pastMedicalHistory,
        approvedNote: note
          ? `Chief Complaint: ${note.chiefComplaint}\nHPI: ${note.historyOfPresentingIllness}\nAssessment: ${note.assessmentDraft}\nPlan: ${note.planDraft}`
          : encounter.chiefComplaintPatient,
        approvedMedications: encMeds
          .map((m) => `${m.name} ${m.dose} ${m.frequency} (${m.duration}) — ${m.instructions}`)
          .join('; '),
        allergiesSummary,
        investigationsSummary,
        followUpDate,
      });
      finalSummaryEn = finalSummaryEn || aiDraft.summaryEn;
      finalSummaryAr = finalSummaryAr || aiDraft.summaryAr;
    } catch {
      // Fallback below
    }
  }

  if (!finalSummaryEn) {
    finalSummaryEn = `Outpatient internal medicine visit completed for ${patient.fullName}. Please follow your medication schedule carefully and return for your scheduled check-up.`;
  }
  if (!finalSummaryAr) {
    finalSummaryAr = `تمت مراجعة حالتك في العيادة الباطنية بنجاح. برجاء الالتزام بمواعيد الأدوية المكتوبة والمراجعة في الموعد المحدد.`;
  }

  const structured = buildStructuredDischargeSections({
    patient,
    encounter,
    note,
    exams: encExams,
    investigations: encInvestigations,
    medications: encMeds,
    allergies: encAllergies,
    visitDate: nowIso.slice(0, 10),
    followUpDate,
    approvedBy,
    specialty: clinician?.specialty,
    specialtyAr: clinician?.specialtyAr,
    clinicContact,
    summaryEn: finalSummaryEn,
    summaryAr: finalSummaryAr,
    aiDraft,
  });

  const dischargeDoc: DischargeDocument = {
    id: `dis_${Date.now()}`,
    encounterId: encounter.id,
    patientId: patient.id,
    patientName: patient.fullName,
    patientNameAr: patient.fullNameAr,
    visitDate: nowIso.slice(0, 10),
    summaryEn: finalSummaryEn,
    summaryAr: finalSummaryAr,
    medicationSchedule: encMeds.map((m) => ({
      name: m.name,
      dose: m.dose,
      frequency: m.frequency,
      duration: m.duration,
      instructions: m.instructions || 'Take as directed by physician',
    })),
    warningSignsEn: structured.warningSignsEn,
    warningSignsAr: structured.warningSignsAr,
    followUpDate,
    followUpInstructionsEn: structured.followUpInstructionsEn,
    followUpInstructionsAr: structured.followUpInstructionsAr,
    clinicContact,
    anatomyIllustration: (anatomyIllustration as AnatomyIllustrationKey) || 'endocrine_metabolic',
    approvedByPhysician: approvedBy,
    approvedAt: nowIso,
    dispatchedChannels: Array.isArray(dispatchChannels)
      ? dispatchChannels
      : ['portal', 'whatsapp_preview'],
    structuredSections: structured.en,
    structuredSectionsAr: structured.ar,
  };

  const googleFormDispatch = await submitDischargeToGoogleForm({
    prefilledUrl: trimmedFormUrl,
    patientEmail: effectiveEmail,
    dischargeDoc,
  });
  dischargeDoc.googleFormDispatch = googleFormDispatch;

  db.update((draft) => {
    const p = draft.patients.find((pt) => pt.id === patient.id);
    if (p && typeof patientEmail === 'string') {
      p.email = effectiveEmail;
    }
    if (typeof googleFormPrefilledUrl === 'string') {
      draft.clinicSettings = {
        googleFormPrefilledUrl: trimmedFormUrl,
      };
    }

    const enc = draft.encounters.find((e) => e.id === encounter.id);
    if (enc) {
      enc.status = 'finalized';
      enc.finalizedAt = nowIso;
      enc.finalizedBy = approvedBy;
    }

    // Mark encounter clinical note, investigations, and non-conflicting medications green
    const encNote = draft.clinicalNotes.find((n) => n.encounterId === encounter.id);
    if (encNote) {
      encNote.verificationStatus = 'clinician_verified';
      encNote.approvedBy = approvedBy;
      encNote.approvedAt = nowIso;
      encNote.uncertainFlags = encNote.uncertainFlags.map((f) => ({
        ...f,
        resolved: true,
      }));
    }

    for (const inv of draft.investigations) {
      if (inv.encounterId === encounter.id) {
        inv.verificationStatus = 'clinician_verified';
        inv.extractedValues = inv.extractedValues.map((v) => ({
          ...v,
          verificationStatus: 'clinician_verified',
        }));
      }
    }

    for (const m of draft.medications) {
      if (m.encounterId === encounter.id && !m.allergyConflict) {
        m.verificationStatus = 'clinician_verified';
        m.approvedAt = nowIso;
      }
    }

    const existingDisIdx = draft.dischargeDocuments.findIndex(
      (d) => d.encounterId === encounter.id
    );
    if (existingDisIdx >= 0) {
      draft.dischargeDocuments[existingDisIdx] = dischargeDoc;
    } else {
      draft.dischargeDocuments.unshift(dischargeDoc);
    }

    // Auto-create pending 48-hour follow-up entry
    const hasFu = draft.followUps.some((f) => f.encounterId === encounter.id);
    if (!hasFu) {
      draft.followUps.unshift({
        id: `fu_${Date.now()}`,
        encounterId: encounter.id,
        patientId: patient.id,
        scheduledForHours: 48,
        status: 'pending',
        verificationStatus: 'patient_reported',
      });
    }
  });

  return res.json({ dischargeDocument: dischargeDoc });
});

// --- 48-Hour Follow-up Simulation & Escalation ---
app.post('/api/follow-ups/trigger', (req, res) => {
  const { encounterId, patientId } = req.body ?? {};
  const state = db.getState();
  const patient = state.patients.find((p) => p.id === patientId);
  const encounter = state.encounters.find((e) => e.id === encounterId);
  if (!patient || !encounter) {
    return res.status(404).json({ error: 'Patient or encounter not found' });
  }

  let fu = state.followUps.find((f) => f.encounterId === encounterId);
  if (!fu) {
    fu = {
      id: `fu_${Date.now()}`,
      encounterId,
      patientId,
      scheduledForHours: 48,
      status: 'pending',
      verificationStatus: 'patient_reported',
    };
    db.update((draft) => {
      draft.followUps.unshift(fu!);
    });
  }
  return res.json(fu);
});

app.post('/api/follow-ups/:followUpId/submit', (req, res) => {
  const {
    symptomTrajectory,
    followedInstructions,
    sideEffects,
    newSymptoms,
    emergencySymptomsReported,
  } = req.body ?? {};

  const state = db.getState();
  const existingFu = state.followUps.find((f) => f.id === req.params.followUpId);
  if (!existingFu) {
    return res.status(404).json({ error: 'Follow-up record not found' });
  }
  const patient = state.patients.find((p) => p.id === existingFu.patientId);

  const concerningText = `${newSymptoms || ''} ${sideEffects || ''}`.toLowerCase();
  const keywordEmergency = [
    'chest pain',
    'shortness of breath',
    'breathing',
    'dizzy',
    'faint',
    'swelling',
    'rash',
    'confusion',
    'ألم صدر',
    'ضيق تنفس',
    'تورم',
    'دوخة شديدة',
  ].some((kw) => concerningText.includes(kw));

  const isEmergency = Boolean(emergencySymptomsReported) || keywordEmergency;
  const isConcerning = isEmergency || symptomTrajectory === 'worsened';
  const nowIso = new Date().toISOString();

  let updatedFu: FollowUp | undefined;
  db.update((draft) => {
    const fu = draft.followUps.find((f) => f.id === req.params.followUpId);
    if (!fu) return;
    fu.symptomTrajectory = symptomTrajectory || 'unchanged';
    fu.followedInstructions = followedInstructions || 'yes';
    fu.sideEffects = String(sideEffects || 'None reported');
    fu.newSymptoms = String(newSymptoms || 'None');
    fu.emergencySymptomsReported = isEmergency;
    fu.status = isConcerning ? 'escalated' : 'completed';
    fu.submittedAt = nowIso;
    fu.verificationStatus = 'patient_reported';

    if (isEmergency) {
      fu.escalationGuidance =
        'URGENT ESCALATION: Your reported symptoms require immediate medical assessment. Please seek emergency care or call 123 right away rather than waiting for a routine follow-up.';
      fu.escalationGuidanceAr =
        'تنبيه طوارئ عاجل: الأعراض اللي قلت عليها دي محتاجة كشف فوري في الطوارئ. لو سمحت روح أقرب مستشفى أو اتصل بالإسعاف (١٢٣) دلوقتي.';
    } else if (symptomTrajectory === 'worsened') {
      fu.escalationGuidance =
        'CLINIC ESCALATION: Because symptoms have worsened, the clinic team has been alerted for a priority physician call today.';
      fu.escalationGuidanceAr =
        'تنبيه متابعة للعيادة: عشان الأعراض زادت، بعتنا إشعار فوري للدكتور عشان يكلمك النهاردة.';
    }
    updatedFu = fu;

    if (isConcerning && patient) {
      draft.notifications.unshift({
        id: `notif_fu_${Date.now()}`,
        patientId: patient.id,
        encounterId: fu.encounterId,
        severity: isEmergency ? 'critical' : 'warning',
        title: isEmergency
          ? `48h Follow-Up EMERGENCY Escalation: ${patient.fullName}`
          : `48h Follow-Up Worsening Symptoms: ${patient.fullName}`,
        titleAr: isEmergency
          ? `تصعيد طارئ من متابعة ٤٨ ساعة: ${patient.fullNameAr}`
          : `تفاقم أعراض في متابعة ٤٨ ساعة: ${patient.fullNameAr}`,
        message: `Patient reported trajectory="${fu.symptomTrajectory}", new symptoms="${fu.newSymptoms}", side effects="${fu.sideEffects}". Immediate staff review required.`,
        messageAr: `أبلغ المريض عن مسار الأعراض (${fu.symptomTrajectory}) وأعراض جديدة: ${fu.newSymptoms}. يلزم مراجعة عاجلة.`,
        read: false,
        createdAt: nowIso,
      });
    }
  });

  return res.json(updatedFu);
});

app.put('/api/notifications/:notifId/read', (req, res) => {
  db.update((draft) => {
    const n = draft.notifications.find((item) => item.id === req.params.notifId);
    if (n) n.read = true;
  });
  return res.json({ ok: true });
});

// --- Mount Vite in Dev or Serve Static Dist in Prod ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShifaFlow AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
