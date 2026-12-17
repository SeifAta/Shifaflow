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
    model: 'gemini-4-hydrogen',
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
    modelUsed: 'gemini-4-hydrogen',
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

  const systemInstruction = `You are a bilingual patient intake scribe for ShifaFlow AI (supporting Egyptian Arabic, Modern Standard Arabic, and English).
Transform the patient's symptom narrative into structured intake fields and a preliminary SOAP-style summary for the physician.
STRICT RULES:
1. Only extract medications, allergies, and medical history explicitly mentioned by the patient. Never invent missing details.
2. Flag uncertain medication doses or vague symptom timelines in "uncertainFlags".
3. Do NOT diagnose the patient; frame Assessment/Plan strictly as "Preliminary patient-reported intake summary awaiting clinician assessment".
4. Provide both English and Arabic summaries.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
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
    modelUsed: 'gemini-4-hydrogen',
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
    model: 'gemini-4-hydrogen',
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
    modelUsed: 'gemini-4-hydrogen',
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
    model: 'gemini-4-hydrogen',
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
    modelUsed: 'gemini-4-hydrogen',
  };
}

export async function runDischargeSummaryDraft(params: {
  patientName: string;
  approvedNote: string;
  approvedMedications: string;
}): Promise<{ summaryEn: string; summaryAr: string }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'Generate a brief, reassuring, patient-friendly bilingual outpatient discharge summary (2-3 sentences each in English and Egyptian/Modern Standard Arabic) strictly based on the physician-approved note and medications. Do not add unapproved medications or diagnoses.',
    input: `Patient: ${params.patientName}\nPhysician-Approved Note:\n${params.approvedNote}\nApproved Medications:\n${params.approvedMedications}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summaryEn: { type: 'string' },
          summaryAr: { type: 'string' },
        },
        required: ['summaryEn', 'summaryAr'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text || '{}');
  return {
    summaryEn: parsed.summaryEn || '',
    summaryAr: parsed.summaryAr || '',
  };
}
