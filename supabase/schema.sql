-- ShifaFlow AI — Reference PostgreSQL / Supabase Schema
-- Mirrors the 12 core clinical tables with foreign keys, timestamps, and verification statuses.

CREATE TYPE verification_status AS ENUM ('patient_reported', 'ai_drafted', 'clinician_verified');
CREATE TYPE triage_urgency AS ENUM ('emergency', 'urgent', 'standard', 'incomplete');

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('physician', 'nurse', 'admin')),
  specialty TEXT NOT NULL,
  specialty_ar TEXT NOT NULL,
  license_no TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  mrn TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  full_name_ar TEXT NOT NULL,
  age INTEGER NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  phone TEXT NOT NULL,
  email TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'ar',
  contact_preference TEXT NOT NULL DEFAULT 'whatsapp',
  past_medical_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  past_medical_history_ar JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS encounters (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  clinician_id TEXT NOT NULL REFERENCES users(id),
  visit_type TEXT NOT NULL,
  encounter_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'intake',
  chief_complaint_patient TEXT NOT NULL,
  chief_complaint_patient_ar TEXT,
  intake_voice_or_text TEXT,
  vitals JSONB,
  red_flag_responses JSONB NOT NULL,
  triage JSONB NOT NULL,
  finalized_at TIMESTAMPTZ,
  finalized_by TEXT
);

CREATE TABLE IF NOT EXISTS clinical_notes (
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  raw_transcript TEXT,
  chief_complaint TEXT NOT NULL,
  history_of_presenting_illness TEXT NOT NULL,
  associated_symptoms JSONB NOT NULL DEFAULT '[]'::jsonb,
  relevant_medical_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  medications_and_allergies_summary TEXT,
  assessment_draft TEXT,
  plan_draft TEXT,
  uncertain_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_status verification_status NOT NULL DEFAULT 'ai_drafted',
  source TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  approved_by TEXT,
  approved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS examination_findings (
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  system_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('normal', 'abnormal', 'not_assessed')),
  notes TEXT DEFAULT '',
  verification_status verification_status NOT NULL DEFAULT 'clinician_verified',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investigations (
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  ordered_or_uploaded TEXT NOT NULL,
  lab_source TEXT NOT NULL,
  report_date DATE NOT NULL,
  raw_extracted_text TEXT,
  extracted_values JSONB NOT NULL DEFAULT '[]'::jsonb,
  comparison_summary TEXT,
  verification_status verification_status NOT NULL DEFAULT 'ai_drafted',
  file_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medications (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  encounter_id TEXT REFERENCES encounters(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  dose TEXT NOT NULL,
  route TEXT NOT NULL,
  frequency TEXT NOT NULL,
  duration TEXT NOT NULL,
  instructions TEXT,
  is_current_home_med BOOLEAN DEFAULT FALSE,
  allergy_conflict JSONB,
  source TEXT NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'clinician_verified',
  recorded_at TIMESTAMPTZ DEFAULT NOW(),
  approved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS allergies (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  substance TEXT NOT NULL,
  substance_ar TEXT NOT NULL,
  reaction TEXT NOT NULL,
  reaction_ar TEXT NOT NULL,
  severity TEXT NOT NULL,
  source TEXT NOT NULL,
  verification_status verification_status NOT NULL DEFAULT 'clinician_verified',
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS follow_ups (
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  scheduled_for_hours INTEGER DEFAULT 48,
  status TEXT NOT NULL DEFAULT 'pending',
  symptom_trajectory TEXT,
  followed_instructions TEXT,
  side_effects TEXT,
  new_symptoms TEXT,
  emergency_symptoms_reported BOOLEAN DEFAULT FALSE,
  escalation_guidance TEXT,
  submitted_at TIMESTAMPTZ,
  verification_status verification_status NOT NULL DEFAULT 'patient_reported'
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  encounter_id TEXT REFERENCES encounters(id) ON DELETE SET NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  message TEXT NOT NULL,
  message_ar TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS discharge_documents (
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  visit_date DATE NOT NULL,
  summary_en TEXT NOT NULL,
  summary_ar TEXT NOT NULL,
  medication_schedule JSONB NOT NULL,
  warning_signs_en JSONB NOT NULL,
  warning_signs_ar JSONB NOT NULL,
  follow_up_date DATE,
  follow_up_instructions_en TEXT,
  follow_up_instructions_ar TEXT,
  anatomy_illustration TEXT NOT NULL,
  approved_by_physician TEXT NOT NULL,
  approved_at TIMESTAMPTZ NOT NULL,
  dispatched_channels JSONB DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  encounter_id TEXT NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  consent_data_collection BOOLEAN NOT NULL,
  consent_audio_recording BOOLEAN NOT NULL,
  consented_at TIMESTAMPTZ DEFAULT NOW(),
  language TEXT NOT NULL
);

-- Enable Row Level Security (RLS) on all patient-facing tables in Supabase deployment
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE examination_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE investigations ENABLE ROW LEVEL SECURITY;
ALTER TABLE medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE allergies ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE discharge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
