import { GoogleGenAI } from '@google/genai';
import { CURATED_GUIDELINES } from './guidelines.ts';
import { transcribeWithAssemblyAI } from './assemblyai.ts';
import type { ExamSystemKey } from '../src/types/clinical.ts';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export const FAST_LIGHT_MODEL = 'gemini-3.5-flash-lite';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export interface ScribeResult {
  transcript: string;
  chiefComplaint: string;
  chiefComplaintAr: string;
  historyOfPresentingIllness: string;
  associatedSymptoms: string[];
  relevantMedicalHistory: string[];
  medicationsAndAllergiesSummary: string;
  assessmentDraft: string;
  planDraft: string;
  uncertainFlags: Array<{
    id: string;
    field: string;
    excerpt: string;
    reason: string;
    reasonAr: string;
    resolved: boolean;
  }>;
  extractedAllergies: Array<{
    substance: string;
    reaction: string;
    severity: 'mild' | 'moderate' | 'severe';
  }>;
  extractedExamObservations: Array<{
    systemKey: ExamSystemKey;
    status: 'normal' | 'abnormal';
    notes: string;
  }>;
  extractedInvestigations: Array<{
    title: string;
    titleAr: string;
    category: 'laboratory' | 'imaging' | 'cardiac';
    orderedOrUploaded: 'ordered' | 'uploaded';
    valueSummary: string;
  }>;
  extractedMedications: Array<{
    name: string;
    dose: string;
    route: string;
    frequency: string;
    duration: string;
    instructions: string;
    isCurrentHomeMed: boolean;
  }>;
  modelUsed: string;
}

export async function transcribeAudioIfPresent(params: {
  transcriptText?: string;
  audioBase64?: string;
  audioMimeType?: string;
  speakerLabels?: boolean;
}): Promise<string> {
  let transcript = params.transcriptText?.trim() || '';

  if (params.audioBase64) {
    const aaiResult = await transcribeWithAssemblyAI({
      audioBase64: params.audioBase64,
      audioMimeType: params.audioMimeType,
      speakerLabels: params.speakerLabels,
    });
    if (aaiResult.text) {
      transcript = transcript ? `${transcript}\n${aaiResult.text}` : aaiResult.text;
    }
  }

  return transcript;
}

export async function runAmbientScribe(params: {
  transcriptText?: string;
  audioBase64?: string;
  audioMimeType?: string;
  patientContext: string;
}): Promise<ScribeResult> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const transcript = await transcribeAudioIfPresent({
    ...params,
    speakerLabels: true,
  });
  if (!transcript) {
    throw new Error('No consultation transcript or audio was provided.');
  }

  const systemInstruction = `You are a clinical documentation scribe for ShifaFlow AI (Adult General Internal Medicine outpatient clinic).
Analyze the consultation transcript (which may mix Egyptian Arabic and English medical terms).
STRICT CLINICAL SAFETY RULES:
1. NEVER invent, guess, or fabricate missing symptoms, doses, dates, or physical exam findings.
2. Do NOT convert unclear speech or hedged statements ("maybe 500 or 1000", "around two or three weeks", "I think") into confident facts.
3. Explicitly list every uncertain medication name, dose, duration, or clinical detail in "uncertainFlags" so the physician verifies it (marked Amber).
4. For "extractedExamObservations": ONLY include systems explicitly examined/stated in the transcript (e.g., if the clinician explicitly states "BP 146/88, chest clear, mild pedal edema"). NEVER fabricate exam findings and NEVER mark unmentioned systems as normal.
5. Extract explicitly mentioned allergies into "extractedAllergies", explicitly mentioned labs/tests into "extractedInvestigations", and explicitly mentioned home/proposed medications into "extractedMedications".
6. Draft SOAP fields concisely in English (with chiefComplaintAr in Arabic) while preserving patient-reported phrasing where relevant.
7. Output ONLY valid JSON matching the schema.`;

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    system_instruction: systemInstruction,
    input: `Patient Context:\n${params.patientContext}\n\nConsultation Transcript:\n${transcript}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          chiefComplaint: { type: 'string' },
          chiefComplaintAr: { type: 'string' },
          historyOfPresentingIllness: { type: 'string' },
          associatedSymptoms: { type: 'array', items: { type: 'string' } },
          relevantMedicalHistory: { type: 'array', items: { type: 'string' } },
          medicationsAndAllergiesSummary: { type: 'string' },
          assessmentDraft: { type: 'string' },
          planDraft: { type: 'string' },
          uncertainFlags: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string' },
                excerpt: { type: 'string' },
                reason: { type: 'string' },
                reasonAr: { type: 'string' },
              },
              required: ['field', 'excerpt', 'reason', 'reasonAr'],
            },
          },
          extractedAllergies: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                substance: { type: 'string' },
                reaction: { type: 'string' },
                severity: { type: 'string', enum: ['mild', 'moderate', 'severe'] },
              },
              required: ['substance', 'reaction', 'severity'],
            },
          },
          extractedExamObservations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                systemKey: {
                  type: 'string',
                  enum: [
                    'general',
                    'mental_status',
                    'cardiovascular',
                    'respiratory',
                    'abdominal',
                    'neurological',
                    'musculoskeletal',
                    'skin_peripheral',
                    'other',
                  ],
                },
                status: { type: 'string', enum: ['normal', 'abnormal'] },
                notes: { type: 'string' },
              },
              required: ['systemKey', 'status', 'notes'],
            },
          },
          extractedInvestigations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                titleAr: { type: 'string' },
                category: { type: 'string', enum: ['laboratory', 'imaging', 'cardiac'] },
                orderedOrUploaded: { type: 'string', enum: ['ordered', 'uploaded'] },
                valueSummary: { type: 'string' },
              },
              required: ['title', 'titleAr', 'category', 'orderedOrUploaded', 'valueSummary'],
            },
          },
          extractedMedications: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                dose: { type: 'string' },
                route: { type: 'string' },
                frequency: { type: 'string' },
                duration: { type: 'string' },
                instructions: { type: 'string' },
                isCurrentHomeMed: { type: 'boolean' },
              },
              required: ['name', 'dose', 'route', 'frequency', 'duration', 'instructions', 'isCurrentHomeMed'],
            },
          },
        },
        required: [
          'chiefComplaint',
          'chiefComplaintAr',
          'historyOfPresentingIllness',
          'associatedSymptoms',
          'relevantMedicalHistory',
          'medicationsAndAllergiesSummary',
          'assessmentDraft',
          'planDraft',
          'uncertainFlags',
          'extractedAllergies',
          'extractedExamObservations',
          'extractedInvestigations',
          'extractedMedications',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    transcript,
    chiefComplaint: parsed.chiefComplaint || 'Pending physician specification',
    chiefComplaintAr: parsed.chiefComplaintAr || 'بانتظار تحديد الطبيب',
    historyOfPresentingIllness: parsed.historyOfPresentingIllness || '',
    associatedSymptoms: Array.isArray(parsed.associatedSymptoms)
      ? parsed.associatedSymptoms
      : [],
    relevantMedicalHistory: Array.isArray(parsed.relevantMedicalHistory)
      ? parsed.relevantMedicalHistory
      : [],
    medicationsAndAllergiesSummary: parsed.medicationsAndAllergiesSummary || '',
    assessmentDraft: parsed.assessmentDraft || '',
    planDraft: parsed.planDraft || '',
    uncertainFlags: Array.isArray(parsed.uncertainFlags)
      ? parsed.uncertainFlags.map((f: Record<string, string>, idx: number) => ({
          id: `flag_${Date.now()}_${idx}`,
          field: f.field || 'Clinical Detail',
          excerpt: f.excerpt || '',
          reason: f.reason || 'Requires physician verification',
          reasonAr: f.reasonAr || 'يتطلب مراجعة الطبيب',
          resolved: false,
        }))
      : [],
    extractedAllergies: Array.isArray(parsed.extractedAllergies)
      ? parsed.extractedAllergies
      : [],
    extractedExamObservations: Array.isArray(parsed.extractedExamObservations)
      ? parsed.extractedExamObservations
      : [],
    extractedInvestigations: Array.isArray(parsed.extractedInvestigations)
      ? parsed.extractedInvestigations
      : [],
    extractedMedications: Array.isArray(parsed.extractedMedications)
      ? parsed.extractedMedications
      : [],
    modelUsed: FAST_LIGHT_MODEL,
  };
}

export interface PatientIntakeScribeResult {
  transcript: string;
  chiefComplaint: string;
  chiefComplaintAr: string;
  historyOfPresentingIllness: string;
  associatedSymptoms: string[];
  medicationsText: string;
  allergiesText: string;
  pastMedicalHistoryText: string;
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
  recommendedSymptoms?: Array<{ en: string; ar: string }>;
  recommendedMeds?: Array<{ en: string; ar: string }>;
  recommendedConditions?: Array<{ en: string; ar: string }>;
  modelUsed: string;
}

export async function runPatientIntakeScribe(params: {
  transcriptText?: string;
  audioBase64?: string;
  audioMimeType?: string;
}): Promise<PatientIntakeScribeResult> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const transcript = await transcribeAudioIfPresent(params);
  if (!transcript) {
    throw new Error('No patient symptom transcript or audio was provided.');
  }

  const systemInstruction = `You are a bilingual patient intake assistant for ShifaFlow AI (supporting Egyptian Arabic dialect, Modern Standard Arabic, and English).
Transform the patient's symptom narrative into structured intake fields and a clear, patient-friendly summary for both the patient and the physician.
STRICT RULES:
1. Only extract medications, allergies, and medical history explicitly mentioned by the patient. Never invent missing details.
2. Flag uncertain medication doses or vague symptom timelines in "uncertainFlags". Write "reasonAr" in warm, easy-to-understand Egyptian Arabic (العامية المصرية المبسطة).
3. Do NOT diagnose the patient; frame Assessment/Plan strictly as "Preliminary patient-reported intake summary awaiting clinician assessment".
4. Write "soapSummaryEn" in plain patient-friendly English and "soapSummaryAr" in warm, natural Egyptian Arabic (العامية المصرية) so the patient easily understands what was captured.
5. Also provide 4-6 "recommendedSymptoms", 3-4 "recommendedMeds", and 2-3 "recommendedConditions" (each with plain English "en" and everyday Egyptian Arabic "ar") that are directly relevant follow-up questions/options for this patient's specific complaint (so the patient can tap any related symptom they forgot to mention).`;

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    system_instruction: systemInstruction,
    input: `Patient Narrative:\n${transcript}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          chiefComplaint: { type: 'string' },
          chiefComplaintAr: { type: 'string' },
          historyOfPresentingIllness: { type: 'string' },
          associatedSymptoms: { type: 'array', items: { type: 'string' } },
          medicationsText: { type: 'string' },
          allergiesText: { type: 'string' },
          pastMedicalHistoryText: { type: 'string' },
          soapSummaryEn: { type: 'string' },
          soapSummaryAr: { type: 'string' },
          uncertainFlags: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string' },
                excerpt: { type: 'string' },
                reason: { type: 'string' },
                reasonAr: { type: 'string' },
              },
              required: ['field', 'excerpt', 'reason', 'reasonAr'],
            },
          },
          recommendedSymptoms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                en: { type: 'string' },
                ar: { type: 'string' },
              },
              required: ['en', 'ar'],
            },
          },
          recommendedMeds: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                en: { type: 'string' },
                ar: { type: 'string' },
              },
              required: ['en', 'ar'],
            },
          },
          recommendedConditions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                en: { type: 'string' },
                ar: { type: 'string' },
              },
              required: ['en', 'ar'],
            },
          },
        },
        required: [
          'chiefComplaint',
          'chiefComplaintAr',
          'historyOfPresentingIllness',
          'associatedSymptoms',
          'medicationsText',
          'allergiesText',
          'pastMedicalHistoryText',
          'soapSummaryEn',
          'soapSummaryAr',
          'uncertainFlags',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    transcript,
    chiefComplaint: parsed.chiefComplaint || transcript.slice(0, 140),
    chiefComplaintAr: parsed.chiefComplaintAr || transcript.slice(0, 140),
    historyOfPresentingIllness: parsed.historyOfPresentingIllness || transcript,
    associatedSymptoms: Array.isArray(parsed.associatedSymptoms)
      ? parsed.associatedSymptoms
      : [],
    medicationsText: parsed.medicationsText || '',
    allergiesText: parsed.allergiesText || '',
    pastMedicalHistoryText: parsed.pastMedicalHistoryText || '',
    soapSummaryEn: parsed.soapSummaryEn || '',
    soapSummaryAr: parsed.soapSummaryAr || '',
    uncertainFlags: Array.isArray(parsed.uncertainFlags)
      ? parsed.uncertainFlags.map((f: Record<string, string>, idx: number) => ({
          id: `pflag_${Date.now()}_${idx}`,
          field: f.field || 'Patient Intake Detail',
          excerpt: f.excerpt || '',
          reason: f.reason || 'Confirm with patient',
          reasonAr: f.reasonAr || 'يرجى التأكد من المريض',
          resolved: false,
        }))
      : [],
    recommendedSymptoms: Array.isArray(parsed.recommendedSymptoms)
      ? parsed.recommendedSymptoms
      : [],
    recommendedMeds: Array.isArray(parsed.recommendedMeds)
      ? parsed.recommendedMeds
      : [],
    recommendedConditions: Array.isArray(parsed.recommendedConditions)
      ? parsed.recommendedConditions
      : [],
    modelUsed: FAST_LIGHT_MODEL,
  };
}

export interface ReportExtractionResult {
  title: string;
  titleAr: string;
  labSource: string;
  reportDate: string;
  rawExtractedText: string;
  extractedValues: Array<{
    id: string;
    testName: string;
    value: string;
    unit: string;
    referenceRange: string;
    flag: 'normal' | 'high' | 'low' | 'critical' | 'uncertain';
    sourceExcerpt: string;
  }>;
  modelUsed: string;
}

export async function runReportAnalyzer(params: {
  reportText?: string;
  fileBase64?: string;
  fileMimeType?: string;
  fileName?: string;
}): Promise<ReportExtractionResult> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (params.fileBase64 && params.fileMimeType) {
    if (params.fileMimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        mime_type: params.fileMimeType,
        data: params.fileBase64,
      });
    } else {
      inputBlocks.push({
        type: 'document',
        mime_type: params.fileMimeType,
        data: params.fileBase64,
      });
    }
  }

  inputBlocks.push({
    type: 'text',
    text: `Extract structured laboratory or written investigation report data from the provided ${
      params.reportText ? `text:\n${params.reportText}` : `uploaded file (${params.fileName || 'report'})`
    }.
RULES:
- Only extract values explicitly present in the source. Never invent missing numbers or units.
- For each value, include the exact "sourceExcerpt" line from the report.
- Mark flag as "uncertain" if handwriting/OCR/unit is ambiguous.
- Do NOT interpret raw radiology images as definitive clinical diagnoses; only extract written report text/values.`,
  });

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    input: inputBlocks,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          titleAr: { type: 'string' },
          labSource: { type: 'string' },
          reportDate: { type: 'string' },
          rawExtractedText: { type: 'string' },
          extractedValues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                testName: { type: 'string' },
                value: { type: 'string' },
                unit: { type: 'string' },
                referenceRange: { type: 'string' },
                flag: {
                  type: 'string',
                  enum: ['normal', 'high', 'low', 'critical', 'uncertain'],
                },
                sourceExcerpt: { type: 'string' },
              },
              required: ['testName', 'value', 'unit', 'referenceRange', 'flag', 'sourceExcerpt'],
            },
          },
        },
        required: [
          'title',
          'titleAr',
          'labSource',
          'reportDate',
          'rawExtractedText',
          'extractedValues',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    title: parsed.title || 'Uploaded Laboratory / Investigation Report',
    titleAr: parsed.titleAr || 'تقرير فحوصات مرفق',
    labSource: parsed.labSource || 'External Laboratory (verify source)',
    reportDate: parsed.reportDate || new Date().toISOString().slice(0, 10),
    rawExtractedText: parsed.rawExtractedText || params.reportText || '',
    extractedValues: Array.isArray(parsed.extractedValues)
      ? parsed.extractedValues.map((v: Record<string, string>, idx: number) => ({
          id: `ext_${Date.now()}_${idx}`,
          testName: v.testName || 'Unnamed Test',
          value: v.value || '',
          unit: v.unit || '',
          referenceRange: v.referenceRange || 'Not stated',
          flag: (v.flag as 'normal' | 'high' | 'low' | 'critical' | 'uncertain') || 'uncertain',
          sourceExcerpt: v.sourceExcerpt || '',
        }))
      : [],
    modelUsed: FAST_LIGHT_MODEL,
  };
}

export interface CoPilotAnswer {
  answer: string;
  reasoning: string;
  citedGuidelines: Array<{ id: string; title: string; source: string }>;
  isGuidelineVerified: boolean;
  uncertaintiesAndCautions: string[];
  modelUsed: string;
}

export async function runClinicalCoPilot(params: {
  question: string;
  encounterContext: string;
  language: 'en' | 'ar';
}): Promise<CoPilotAnswer> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const guidelinesPayload = JSON.stringify(CURATED_GUIDELINES, null, 2);

  const systemInstruction = `You are ShifaFlow Clinical Co-Pilot, a decision-support assistant for physicians in General Internal Medicine.
CURATED CLINICAL REFERENCE LIBRARY (ONLY use these as verified sources):
${guidelinesPayload}

SAFETY & GROUNDING RULES:
1. Answer the physician's question concisely using the current encounter context (pay close attention to documented allergies such as Penicillin, renal function eGFR, and chronic comorbidities).
2. Cite ONLY guideline IDs and titles from the curated reference library above.
3. If the question falls outside the curated reference library or lacks verified guideline backing, you MUST set "isGuidelineVerified": false, leave "citedGuidelines": [], and explicitly state in the answer that the response is NOT guideline-verified from the clinic's curated reference set. Never invent a citation.
4. Distinguish established guidance from uncertain/patient-specific considerations.
5. Never independently prescribe, diagnose, or finalize orders; frame suggestions for physician review.
6. Respond in ${params.language === 'ar' ? 'clear medical Arabic (with standard English drug/lab terms in parentheses where helpful)' : 'clear clinical English'}.`;

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    system_instruction: systemInstruction,
    input: `Current Encounter Context:\n${params.encounterContext}\n\nClinician Question:\n${params.question}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          reasoning: { type: 'string' },
          citedGuidelines: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                source: { type: 'string' },
              },
              required: ['id', 'title', 'source'],
            },
          },
          isGuidelineVerified: { type: 'boolean' },
          uncertaintiesAndCautions: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'answer',
          'reasoning',
          'citedGuidelines',
          'isGuidelineVerified',
          'uncertaintiesAndCautions',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  const validIds = new Set(CURATED_GUIDELINES.map((g) => g.id));
  const verifiedCitations = Array.isArray(parsed.citedGuidelines)
    ? parsed.citedGuidelines.filter((c: { id: string }) => validIds.has(c.id))
    : [];

  return {
    answer: parsed.answer || '',
    reasoning: parsed.reasoning || '',
    citedGuidelines: verifiedCitations,
    isGuidelineVerified: Boolean(parsed.isGuidelineVerified) && verifiedCitations.length > 0,
    uncertaintiesAndCautions: Array.isArray(parsed.uncertaintiesAndCautions)
      ? parsed.uncertaintiesAndCautions
      : [],
    modelUsed: FAST_LIGHT_MODEL,
  };
}

export interface AiDischargeStructuredDraft {
  summaryEn: string;
  summaryAr: string;
  diagnosisAndClinicalSummaryEn: string;
  diagnosisAndClinicalSummaryAr: string;
  medicationNotesEn: string;
  medicationNotesAr: string;
  homeCareInstructionsEn: string;
  homeCareInstructionsAr: string;
  warningEmergencyEn: string[];
  warningContactDoctorEn: string[];
  warningEmergencyAr: string[];
  warningContactDoctorAr: string[];
  followUpPlanEn: string;
  followUpPlanAr: string;
  patientSpecificInstructionsEn: string;
  patientSpecificInstructionsAr: string;
  patientEducationEn: string;
  patientEducationAr: string;
}

export async function runDischargeSummaryDraft(params: {
  patientName: string;
  patientAge?: number;
  pastMedicalHistory?: string[];
  approvedNote: string;
  approvedMedications: string;
  allergiesSummary: string;
  investigationsSummary: string;
  followUpDate: string;
}): Promise<AiDischargeStructuredDraft> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    system_instruction: `You write brief, clear, patient-friendly outpatient discharge notes in plain English and warm, everyday Egyptian Arabic (العامية المصرية البسيطة، مش فصحى معقدة) strictly from the verified visit details below.

STRICT RULES:
1. Keep language warm, simple, and easy for a patient to understand — avoid medical jargon or explain terms simply.
2. Be brief yet include every important medical detail (diagnoses, key findings, doses, precautions, follow-up date).
3. NEVER invent facts, labs, imaging, discontinued meds, or symptoms not present in the record.
4. DISREGARD missing sub-items inside a section — omit them completely instead of writing "None", "N/A", or "No relevant findings" next to individual items.
5. ONLY if an entire section truly has no relevant clinical content from the case, write "No relevant findings." (English) / "لا توجد ملاحظات أو نتائج مرتبطة." (Arabic).
6. For warning signs, tailor both levels to the patient's actual condition:
   - Level 1: When to seek emergency medical care right away (3-4 concise items).
   - Level 2: When to contact your clinic doctor (3 concise items).
7. Home Care Instructions: only include practical diet, fluid, activity/rest, and lifestyle tips directly relevant to the patient's condition (skip irrelevant sub-items).
8. Patient-Specific Instructions: tailored precautions, comorbidity tips, and home monitoring based on their actual conditions (or "No relevant findings." if none apply).
9. Patient Education: 2-3 brief sentences explaining what the condition means, expected recovery, and prevention.`,
    input: [
      `Patient: ${params.patientName}${params.patientAge ? `, Age ${params.patientAge}` : ''}`,
      `Chronic Conditions: ${params.pastMedicalHistory?.join(', ') || 'None recorded'}`,
      `Documented Allergies: ${params.allergiesSummary}`,
      `Approved Clinical Note:\n${params.approvedNote || 'General internal medicine outpatient visit'}`,
      `Approved Medications:\n${params.approvedMedications || 'None prescribed'}`,
      `Investigations:\n${params.investigationsSummary || 'None recorded'}`,
      `Planned Follow-Up Date: ${params.followUpDate}`,
    ].join('\n\n'),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summaryEn: { type: 'string' },
          summaryAr: { type: 'string' },
          diagnosisAndClinicalSummaryEn: { type: 'string' },
          diagnosisAndClinicalSummaryAr: { type: 'string' },
          medicationNotesEn: { type: 'string' },
          medicationNotesAr: { type: 'string' },
          homeCareInstructionsEn: { type: 'string' },
          homeCareInstructionsAr: { type: 'string' },
          warningEmergencyEn: { type: 'array', items: { type: 'string' } },
          warningContactDoctorEn: { type: 'array', items: { type: 'string' } },
          warningEmergencyAr: { type: 'array', items: { type: 'string' } },
          warningContactDoctorAr: { type: 'array', items: { type: 'string' } },
          followUpPlanEn: { type: 'string' },
          followUpPlanAr: { type: 'string' },
          patientSpecificInstructionsEn: { type: 'string' },
          patientSpecificInstructionsAr: { type: 'string' },
          patientEducationEn: { type: 'string' },
          patientEducationAr: { type: 'string' },
        },
        required: [
          'summaryEn',
          'summaryAr',
          'diagnosisAndClinicalSummaryEn',
          'diagnosisAndClinicalSummaryAr',
          'medicationNotesEn',
          'medicationNotesAr',
          'homeCareInstructionsEn',
          'homeCareInstructionsAr',
          'warningEmergencyEn',
          'warningContactDoctorEn',
          'warningEmergencyAr',
          'warningContactDoctorAr',
          'followUpPlanEn',
          'followUpPlanAr',
          'patientSpecificInstructionsEn',
          'patientSpecificInstructionsAr',
          'patientEducationEn',
          'patientEducationAr',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    summaryEn: parsed.summaryEn || '',
    summaryAr: parsed.summaryAr || '',
    diagnosisAndClinicalSummaryEn: parsed.diagnosisAndClinicalSummaryEn || '',
    diagnosisAndClinicalSummaryAr: parsed.diagnosisAndClinicalSummaryAr || '',
    medicationNotesEn: parsed.medicationNotesEn || '',
    medicationNotesAr: parsed.medicationNotesAr || '',
    homeCareInstructionsEn: parsed.homeCareInstructionsEn || '',
    homeCareInstructionsAr: parsed.homeCareInstructionsAr || '',
    warningEmergencyEn: Array.isArray(parsed.warningEmergencyEn) ? parsed.warningEmergencyEn : [],
    warningContactDoctorEn: Array.isArray(parsed.warningContactDoctorEn)
      ? parsed.warningContactDoctorEn
      : [],
    warningEmergencyAr: Array.isArray(parsed.warningEmergencyAr) ? parsed.warningEmergencyAr : [],
    warningContactDoctorAr: Array.isArray(parsed.warningContactDoctorAr)
      ? parsed.warningContactDoctorAr
      : [],
    followUpPlanEn: parsed.followUpPlanEn || '',
    followUpPlanAr: parsed.followUpPlanAr || '',
    patientSpecificInstructionsEn: parsed.patientSpecificInstructionsEn || '',
    patientSpecificInstructionsAr: parsed.patientSpecificInstructionsAr || '',
    patientEducationEn: parsed.patientEducationEn || '',
    patientEducationAr: parsed.patientEducationAr || '',
  };
}

export async function runComplaintRecommendations(params: {
  complaintText: string;
  conditionsText?: string;
}): Promise<{
  symptoms: Array<{ en: string; ar: string }>;
  meds: Array<{ en: string; ar: string }>;
  allergies: Array<{ en: string; ar: string }>;
  conditions: Array<{ en: string; ar: string }>;
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const interaction = await ai.interactions.create({
    model: FAST_LIGHT_MODEL,
    system_instruction: `You help patients filling out a clinic symptom form. Given what the patient wrote about how they feel, suggest short, plain-language tap-to-add options that are clinically relevant to their specific complaint:
- 6 related symptoms they might also have (short labels, 2-5 words each, plain English in "en" and natural everyday Egyptian Arabic in "ar")
- 4 commonly relevant home medications (short labels in "en" and Egyptian Arabic in "ar")
- 3 relevant allergies to ask about (short labels in "en" and Egyptian Arabic in "ar")
- 3 relevant underlying health conditions (short labels in "en" and Egyptian Arabic in "ar")
Never diagnose; only suggest relevant check-in items.`,
    input: `Patient Complaint: ${params.complaintText}\nExisting Conditions: ${params.conditionsText || 'None specified'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          symptoms: {
            type: 'array',
            items: {
              type: 'object',
              properties: { en: { type: 'string' }, ar: { type: 'string' } },
              required: ['en', 'ar'],
            },
          },
          meds: {
            type: 'array',
            items: {
              type: 'object',
              properties: { en: { type: 'string' }, ar: { type: 'string' } },
              required: ['en', 'ar'],
            },
          },
          allergies: {
            type: 'array',
            items: {
              type: 'object',
              properties: { en: { type: 'string' }, ar: { type: 'string' } },
              required: ['en', 'ar'],
            },
          },
          conditions: {
            type: 'array',
            items: {
              type: 'object',
              properties: { en: { type: 'string' }, ar: { type: 'string' } },
              required: ['en', 'ar'],
            },
          },
        },
        required: ['symptoms', 'meds', 'allergies', 'conditions'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    symptoms: Array.isArray(parsed.symptoms) ? parsed.symptoms : [],
    meds: Array.isArray(parsed.meds) ? parsed.meds : [],
    allergies: Array.isArray(parsed.allergies) ? parsed.allergies : [],
    conditions: Array.isArray(parsed.conditions) ? parsed.conditions : [],
  };
}
