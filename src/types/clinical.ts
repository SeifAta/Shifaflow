export type Language = 'en' | 'ar';

export type VerificationStatus =
  | 'patient_reported' // Blue
  | 'ai_drafted'       // Amber
  | 'clinician_verified'; // Green

export type TriageUrgency = 'emergency' | 'urgent' | 'standard' | 'incomplete';

export type EncounterStatus =
  | 'intake'
  | 'in_progress'
  | 'ready_for_review'
  | 'finalized';

export interface ClinicUser {
  id: string;
  name: string;
  nameAr: string;
  role: 'physician' | 'nurse' | 'admin';
  specialty: string;
  specialtyAr: string;
  licenseNo: string;
}

export interface Patient {
  id: string;
  mrn: string;
  fullName: string;
  fullNameAr: string;
  age: number;
  sex: 'male' | 'female';
  phone: string;
  email: string;
  preferredLanguage: Language;
  contactPreference: 'whatsapp' | 'sms' | 'email' | 'portal';
  pastMedicalHistory: string[];
  pastMedicalHistoryAr: string[];
  createdAt: string;
}

export interface Allergy {
  id: string;
  patientId: string;
  substance: string;
  substanceAr: string;
  reaction: string;
  reactionAr: string;
  severity: 'mild' | 'moderate' | 'severe';
  source: string;
  verificationStatus: VerificationStatus;
  recordedAt: string;
}

export interface MedicationOrder {
  id: string;
  patientId: string;
  encounterId?: string;
  name: string;
  genericClass?: string;
  dose: string;
  route: string;
  frequency: string;
  duration: string;
  instructions: string;
  instructionsAr?: string;
  isCurrentHomeMed?: boolean;
  allergyConflict?: {
    matchedAllergy: string;
    severity: string;
    message: string;
    messageAr: string;
  } | null;
  source: string;
  verificationStatus: VerificationStatus;
  recordedAt: string;
  approvedAt?: string;
}

export interface RedFlagResponses {
  chestPainWithSweatingOrDyspnea: 'yes' | 'no' | 'unanswered';
  strokeSignsFacialDroopWeaknessSpeech: 'yes' | 'no' | 'unanswered';
  severeBreathingDifficultyOrCyanosis: 'yes' | 'no' | 'unanswered';
  alteredConsciousnessOrAnaphylaxisOrBleedingOrSepsis: 'yes' | 'no' | 'unanswered';
  severeHyperglycemiaVomitingConfusion: 'yes' | 'no' | 'unanswered';
}

export interface TriageAssessment {
  urgency: TriageUrgency;
  triggeredFlags: string[];
  triggeredFlagsAr: string[];
  unansweredCount: number;
  disclaimer: string;
  disclaimerAr: string;
  emergencyInstructions?: string;
  emergencyInstructionsAr?: string;
  evaluatedAt: string;
}

export interface ConsentRecord {
  id: string;
  patientId: string;
  encounterId: string;
  consentDataCollection: boolean;
  consentAudioRecording: boolean;
  consentedAt: string;
  language: Language;
}

export interface UncertainFlag {
  id: string;
  field: string;
  excerpt: string;
  reason: string;
  reasonAr: string;
  resolved: boolean;
}

export interface ClinicalNote {
  id: string;
  encounterId: string;
  patientId: string;
  rawTranscript?: string;
  chiefComplaint: string;
  chiefComplaintAr?: string;
  historyOfPresentingIllness: string;
  associatedSymptoms: string[];
  relevantMedicalHistory: string[];
  medicationsAndAllergiesSummary: string;
  assessmentDraft: string;
  planDraft: string;
  uncertainFlags: UncertainFlag[];
  verificationStatus: VerificationStatus;
  source: 'patient_intake' | 'ambient_ai_scribe' | 'physician_entry';
  updatedAt: string;
  approvedBy?: string;
  approvedAt?: string;
}

export type ExamSystemKey =
  | 'general'
  | 'mental_status'
  | 'cardiovascular'
  | 'respiratory'
  | 'abdominal'
  | 'neurological'
  | 'musculoskeletal'
  | 'skin_peripheral'
  | 'other';

export type ExamStatusValue = 'normal' | 'abnormal' | 'not_assessed';

export interface ExaminationFinding {
  id: string;
  encounterId: string;
  systemKey: ExamSystemKey;
  status: ExamStatusValue;
  notes: string;
  verificationStatus: VerificationStatus;
  updatedAt: string;
}

export interface ExtractedLabValue {
  id: string;
  testName: string;
  value: string;
  unit: string;
  referenceRange: string;
  flag: 'normal' | 'high' | 'low' | 'critical' | 'uncertain';
  sourceExcerpt: string;
  previousValue?: string;
  previousDate?: string;
  verificationStatus: VerificationStatus;
}

export interface Investigation {
  id: string;
  encounterId: string;
  patientId: string;
  category: 'laboratory' | 'imaging' | 'cardiac';
  title: string;
  titleAr: string;
  orderedOrUploaded: 'ordered' | 'uploaded';
  labSource: string;
  reportDate: string;
  rawExtractedText?: string;
  extractedValues: ExtractedLabValue[];
  comparisonSummary?: string;
  verificationStatus: VerificationStatus;
  fileName?: string;
  createdAt: string;
}

export interface FollowUp {
  id: string;
  encounterId: string;
  patientId: string;
  scheduledForHours: number;
  status: 'pending' | 'completed' | 'escalated';
  symptomTrajectory?: 'improved' | 'unchanged' | 'worsened';
  followedInstructions?: 'yes' | 'partially' | 'no';
  sideEffects?: string;
  newSymptoms?: string;
  emergencySymptomsReported?: boolean;
  escalationGuidance?: string;
  escalationGuidanceAr?: string;
  submittedAt?: string;
  verificationStatus: VerificationStatus;
}

export interface NotificationItem {
  id: string;
  patientId: string;
  encounterId?: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  titleAr: string;
  message: string;
  messageAr: string;
  read: boolean;
  createdAt: string;
}

export type AnatomyIllustrationKey =
  | 'endocrine_metabolic'
  | 'cardiovascular'
  | 'respiratory'
  | 'gastrointestinal'
  | 'neurological';

export interface GoogleFormDispatchResult {
  status: 'sent' | 'skipped' | 'failed';
  recipientEmail?: string;
  submittedAt?: string;
  message?: string;
  prefilledSubmitUrl?: string;
}

export interface StructuredDischargeSections {
  patientAndVisitInfo: string;
  diagnosisAndClinicalSummary: string;
  medicationsAndPrescription: string;
  allergiesAndMedicationSafety: string;
  homeCareInstructions: string;
  warningSignsEmergency: string[];
  warningSignsContactDoctor: string[];
  warningSignsFormatted: string;
  followUpPlan: string;
  investigationsAndPendingResults: string;
  patientSpecificInstructions: string;
  patientEducation: string;
  physicianAndClinicContact: string;
}

export interface DischargeDocument {
  id: string;
  encounterId: string;
  patientId: string;
  patientName: string;
  patientNameAr: string;
  visitDate: string;
  summaryEn: string;
  summaryAr: string;
  medicationSchedule: Array<{
    name: string;
    dose: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
  warningSignsEn: string[];
  warningSignsAr: string[];
  followUpDate: string;
  followUpInstructionsEn: string;
  followUpInstructionsAr: string;
  clinicContact: string;
  anatomyIllustration: AnatomyIllustrationKey;
  approvedByPhysician: string;
  approvedAt: string;
  dispatchedChannels: Array<'portal' | 'email' | 'whatsapp_preview'>;
  structuredSections?: StructuredDischargeSections;
  structuredSectionsAr?: StructuredDischargeSections;
  googleFormDispatch?: GoogleFormDispatchResult;
}

export interface Encounter {
  id: string;
  patientId: string;
  clinicianId: string;
  visitType: 'new' | 'follow_up' | 'urgent_walkin';
  encounterDate: string;
  status: EncounterStatus;
  chiefComplaintPatient: string;
  chiefComplaintPatientAr?: string;
  intakeVoiceOrText?: string;
  vitals?: {
    bp?: string;
    hr?: number;
    tempC?: number;
    spo2?: number;
    bmi?: number;
    randomGlucoseMgDl?: number;
  };
  redFlagResponses: RedFlagResponses;
  triage: TriageAssessment;
  finalizedAt?: string;
  finalizedBy?: string;
}

export interface PatientSnapshot {
  patient: Patient;
  allergies: Allergy[];
  activeMedications: MedicationOrder[];
  pastEncounters: Encounter[];
  previousInvestigations: Investigation[];
  pendingFollowUps: FollowUp[];
  snapshotGeneratedAt: string;
  structuredSummaryPoints: Array<{
    label: string;
    labelAr: string;
    detail: string;
    date: string;
    verificationStatus: VerificationStatus;
  }>;
}

export interface ClinicSettings {
  googleFormPrefilledUrl: string;
}

export interface ClinicDatabaseState {
  users: ClinicUser[];
  patients: Patient[];
  allergies: Allergy[];
  medications: MedicationOrder[];
  encounters: Encounter[];
  clinicalNotes: ClinicalNote[];
  examinationFindings: ExaminationFinding[];
  investigations: Investigation[];
  followUps: FollowUp[];
  notifications: NotificationItem[];
  dischargeDocuments: DischargeDocument[];
  consentRecords: ConsentRecord[];
  clinicSettings?: ClinicSettings;
}
