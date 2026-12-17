export interface ClinicalGuidelineEntry {
  id: string;
  topic: 'hypertension' | 'type_2_diabetes' | 'respiratory_infections' | 'gastrointestinal' | 'neurological_red_flags';
  title: string;
  source: string;
  year: string;
  keyRecommendations: string[];
  cautionsAndContraindications: string[];
  escalationCriteria: string[];
}

export const CURATED_GUIDELINES: ClinicalGuidelineEntry[] = [
  {
    id: 'GIM-HTN-2024',
    topic: 'hypertension',
    title: 'Adult Outpatient Hypertension Management',
    source: 'ESC / ESH & NICE NG136 Curated Internal Medicine Summary',
    year: '2024',
    keyRecommendations: [
      'Confirm elevated office BP (>=140/90 mmHg) with home BP monitoring or repeat clinic readings.',
      'First-line pharmacotherapy in adults with Type 2 Diabetes or albuminuria favors an ACE inhibitor (e.g., ramipril, lisinopril) or ARB (e.g., losartan, valsartan) unless contraindicated.',
      'Target BP generally <130/80 mmHg in patients with diabetes or high cardiovascular risk if tolerated.',
      'Monitor serum creatinine, eGFR, and potassium 2–4 weeks after initiating or titrating ACEi/ARB therapy.',
    ],
    cautionsAndContraindications: [
      'Avoid combining an ACE inhibitor and an ARB together.',
      'Monitor for hyperkalemia and acute eGFR drop (>30% requires reassessment) in patients with renal impairment.',
      'Avoid NSAIDs concurrently as they blunt antihypertensive efficacy and increase AKI risk.',
    ],
    escalationCriteria: [
      'BP >=180/120 mmHg with acute target-organ symptoms (chest pain, dyspnea, focal neuro deficit, visual change) requires immediate emergency evaluation.',
    ],
  },
  {
    id: 'GIM-T2DM-2025',
    topic: 'type_2_diabetes',
    title: 'Type 2 Diabetes Mellitus & Glycemic Escalation',
    source: 'ADA Standards of Care & EASD Curated Outpatient Summary',
    year: '2025',
    keyRecommendations: [
      'Assess HbA1c every 3 months when glycemic targets are not met or therapy has changed.',
      'Metformin remains foundational first-line therapy when eGFR >=30 mL/min/1.73m2; check renal function before dose escalation (reduce max dose if eGFR 30–44; contraindicated if eGFR <30).',
      'In patients with Type 2 Diabetes and hypertension, albuminuria, or elevated cardiovascular/renal risk, consider adding an SGLT2 inhibitor (e.g., empagliflozin, dapagliflozin) if eGFR permits, or GLP-1 RA.',
      'Evaluate polyuria, polydipsia, and persistent fatigue alongside fasting/random glucose, HbA1c, eGFR, and urine albumin-to-creatinine ratio (uACR).',
    ],
    cautionsAndContraindications: [
      'Verify exact current Metformin dose before increasing; GI side effects improve with extended-release formulations taken with meals.',
      'Screen for volume depletion, ketosis, or severe hyperglycemia before initiating SGLT2 inhibitors.',
    ],
    escalationCriteria: [
      'Random glucose >300 mg/dL with vomiting, abdominal pain, Kussmaul breathing, or altered mental status warrants urgent assessment for DKA or HHS.',
    ],
  },
  {
    id: 'GIM-RESP-2024',
    topic: 'respiratory_infections',
    title: 'Outpatient Acute Respiratory Tract & Community Pneumonia Triage',
    source: 'IDSA / NICE Respiratory Infection Curated Reference',
    year: '2024',
    keyRecommendations: [
      'Most acute uncomplicated bronchitis and upper respiratory infections are viral and do not benefit from antibiotics.',
      'Assess vital signs including respiratory rate and SpO2; order Chest X-Ray when focal crackles, fever >38.5C, tachypnea, or hypoxia are present.',
      'Always verify beta-lactam / penicillin allergies before prescribing amoxicillin or amoxicillin-clavulanate; select non-penicillin alternatives per local susceptibility when severe penicillin allergy exists.',
    ],
    cautionsAndContraindications: [
      'Penicillin-class antibiotics (amoxicillin, ampicillin, piperacillin-tazobactam, amoxicillin-clavulanate) are contraindicated in documented penicillin allergy.',
    ],
    escalationCriteria: [
      'SpO2 <92%, severe dyspnea, cyanosis, confusion, or hemodynamic instability requires emergency transfer.',
    ],
  },
  {
    id: 'GIM-GI-2024',
    topic: 'gastrointestinal',
    title: 'Adult Dyspepsia, GERD & Gastrointestinal Evaluation',
    source: 'ACG Curated Outpatient Internal Medicine Summary',
    year: '2024',
    keyRecommendations: [
      'For uncomplicated dyspepsia or reflux without alarm features, consider a time-limited PPI trial (4–8 weeks) alongside lifestyle modification.',
      'Screen for alarm symptoms: dysphagia, unintentional weight loss, persistent vomiting, GI bleeding (melena/hematemesis), or iron-deficiency anemia.',
      'Evaluate H. pylori non-invasively (stool antigen or urea breath test) when clinically indicated; confirm allergy history before any antibiotic regimen.',
    ],
    cautionsAndContraindications: [
      'Distinguish epigastric discomfort from atypical cardiac ischemia, especially in patients with diabetes and hypertension.',
    ],
    escalationCriteria: [
      'Hematemesis, melena, severe acute abdominal rigidity, or hemodynamic instability requires emergency care.',
    ],
  },
  {
    id: 'GIM-NEURO-REDFLAGS-2024',
    topic: 'neurological_red_flags',
    title: 'Outpatient Neurological & Systemic Emergency Screening',
    source: 'AHA/ASA FAST & Surviving Sepsis Outpatient Screening Reference',
    year: '2024',
    keyRecommendations: [
      'Screen every acute presentation for FAST stroke warning signs: new facial droop, unilateral arm/leg weakness, or acute speech difficulty.',
      'Evaluate sudden severe headache, altered consciousness, syncope, or new focal sensory/motor deficits immediately.',
      'Preliminary screening is deterministic and rule-based; a negative screen never replaces clinician judgment.',
    ],
    cautionsAndContraindications: [
      'Do not delay emergency EMS activation for outpatient investigations when stroke or acute coronary syndrome is suspected.',
    ],
    escalationCriteria: [
      'Any positive FAST sign, chest pain with diaphoresis, severe hypoxia, anaphylaxis, major bleeding, or sepsis signs triggers immediate emergency care instructions.',
    ],
  },
];
