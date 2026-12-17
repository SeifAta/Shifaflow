import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  FileText,
  Pill,
  Search,
  UserCheck,
} from 'lucide-react';
import type {
  ClinicDatabaseState,
  Encounter,
  Language,
  Patient,
  PatientSnapshot,
} from '../../types/clinical';
import { VerificationBadge } from '../VerificationBadge';
import { TRIAGE_LABELS } from '../../i18n/translations';

interface Tab1SnapshotProps {
  dbState: ClinicDatabaseState;
  selectedPatient: Patient;
  selectedEncounter: Encounter;
  snapshot: PatientSnapshot | null;
  lang: Language;
  onSelectPatient: (patientId: string) => void;
  onSelectEncounter: (encounterId: string) => void;
  onCreateEncounter: (patientId: string) => Promise<void>;
  onPatientUpdated?: () => Promise<void>;
}

export function Tab1Snapshot({
  dbState,
  selectedPatient,
  selectedEncounter,
  snapshot,
  lang,
  onSelectPatient,
  onSelectEncounter,
  onCreateEncounter,
  onPatientUpdated,
}: Tab1SnapshotProps) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState(selectedPatient.email || '');
  const [savingEmail, setSavingEmail] = useState(false);

  const filteredPatients = dbState.patients.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.fullNameAr.includes(q) ||
      p.mrn.toLowerCase().includes(q) ||
      p.phone.includes(q) ||
      (p.email || '').toLowerCase().includes(q)
    );
  });

  const handleSaveEmail = async () => {
    setSavingEmail(true);
    try {
      const res = await fetch(`/api/patients/${selectedPatient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim() }),
      });
      if (res.ok) {
        setEditingEmail(false);
        await onPatientUpdated?.();
      }
    } finally {
      setSavingEmail(false);
    }
  };

  const patientAllergies = dbState.allergies.filter(
    (a) => a.patientId === selectedPatient.id
  );
  const patientMeds = dbState.medications.filter(
    (m) => m.patientId === selectedPatient.id
  );
  const patientEncounters = dbState.encounters
    .filter((e) => e.patientId === selectedPatient.id)
    .sort(
      (a, b) =>
        new Date(b.encounterDate).getTime() - new Date(a.encounterDate).getTime()
    );
  const patientFollowUps = dbState.followUps.filter(
    (f) => f.patientId === selectedPatient.id
  );
  const patientLabs = dbState.investigations.filter(
    (i) => i.patientId === selectedPatient.id
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Patient Search & Directory */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            {lang === 'ar' ? 'البحث عن مريض' : 'Patient Lookup'}
          </h3>
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'الاسم أو الرقم الطبي (MRN)...'
                  : 'Name, MRN, or phone...'
              }
              className="w-full ps-9 pe-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/30 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[320px] overflow-y-auto">
            {filteredPatients.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {lang === 'ar' ? 'لا توجد نتائج مطابقة' : 'No matching patients'}
              </p>
            ) : (
              filteredPatients.map((p) => {
                const active = p.id === selectedPatient.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPatient(p.id)}
                    className={`w-full text-start py-2.5 px-3 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {lang === 'ar' ? p.fullNameAr : p.fullName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {p.mrn} · {p.age}y
                      </div>
                    </div>
                    {active && (
                      <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Demographics & Contact */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? selectedPatient.fullNameAr : selectedPatient.fullName}
              </h4>
              <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedPatient.mrn} · {selectedPatient.age}{' '}
                {lang === 'ar' ? 'سنة' : 'yrs'} ·{' '}
                {selectedPatient.sex === 'male'
                  ? lang === 'ar'
                    ? 'ذكر'
                    : 'Male'
                  : lang === 'ar'
                  ? 'أنثى'
                  : 'Female'}
              </p>
            </div>
            <button
              type="button"
              disabled={creating}
              onClick={async () => {
                setCreating(true);
                await onCreateEncounter(selectedPatient.id);
                setCreating(false);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              {creating
                ? lang === 'ar'
                  ? 'جاري الإنشاء...'
                  : 'Creating...'
                : lang === 'ar'
                ? '+ زيارة جديدة'
                : '+ New Encounter'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">
                {lang === 'ar' ? 'الهاتف' : 'Phone'}
              </span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {selectedPatient.phone}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">
                {lang === 'ar' ? 'تفضيل التواصل' : 'Contact Pref'}
              </span>
              <span className="text-slate-800 dark:text-slate-200 capitalize">
                {selectedPatient.contactPreference}
              </span>
            </div>
            <div className="col-span-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}
                </span>
                {!editingEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailInput(selectedPatient.email || '');
                      setEditingEmail(true);
                    }}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {selectedPatient.email
                      ? lang === 'ar'
                        ? 'تعديل'
                        : 'Edit'
                      : lang === 'ar'
                      ? '+ إضافة إيميل'
                      : '+ Add Email'}
                  </button>
                )}
              </div>
              {editingEmail ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="patient@example.com"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                  <button
                    type="button"
                    disabled={savingEmail}
                    onClick={handleSaveEmail}
                    className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-blue-600 text-white"
                  >
                    {savingEmail ? '...' : lang === 'ar' ? 'حفظ' : 'Save'}
                  </button>
                </div>
              ) : (
                <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                  {selectedPatient.email || (lang === 'ar' ? 'غير مسجل' : 'Not recorded')}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Structured Pre-Visit Snapshot, Allergies, Meds, Longitudinal Timeline */}
      <div className="lg:col-span-8 space-y-5">
        {/* Known Allergies Alert */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'الحساسية الدوائية المسجلة' : 'Known Allergies'}
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {patientAllergies.length}{' '}
              {lang === 'ar' ? 'سجل' : 'documented'}
            </span>
          </div>
          {patientAllergies.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'لا توجد حساسية دوائية مسجلة (يرجى التحقق مع المريض).'
                : 'No documented allergies recorded (confirm with patient).'}
            </p>
          ) : (
            <div className="space-y-2">
              {patientAllergies.map((alg) => (
                <div
                  key={alg.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60"
                >
                  <div>
                    <div className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                      {lang === 'ar' ? alg.substanceAr : alg.substance} ·{' '}
                      <span className="uppercase text-xs">{alg.severity}</span>
                    </div>
                    <div className="text-xs text-rose-800/80 dark:text-rose-300/80">
                      {lang === 'ar' ? alg.reactionAr : alg.reaction}
                    </div>
                  </div>
                  <VerificationBadge status={alg.verificationStatus} lang={lang} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Structured Pre-Visit Snapshot (Date-Stamped Records Only) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar'
                  ? 'ملخص ما قبل الزيارة (مبني على سجلات مؤرخة)'
                  : 'Structured Pre-Visit Snapshot'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'مُستخرج حصرياً من التشخيصات والفحوصات والأدوية المؤرخة'
                  : 'Derived strictly from date-stamped diagnoses, labs, medications, and follow-ups'}
              </p>
            </div>
            {snapshot && (
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {snapshot.snapshotGeneratedAt.slice(0, 10)}
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {snapshot?.structuredSummaryPoints.map((pt, idx) => (
              <div
                key={idx}
                className="py-2.5 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? pt.labelAr : pt.label} ·{' '}
                    <span className="font-mono tabular-nums">{pt.date}</span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">
                    {pt.detail}
                  </p>
                </div>
                <VerificationBadge status={pt.verificationStatus} lang={lang} compact />
              </div>
            ))}
          </div>
        </div>

        {/* Active Medications & Longitudinal Encounter Timeline */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Pill className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'الأدوية الحالية' : 'Active & Reported Medications'}
              </h4>
            </div>
            {patientMeds.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'ar' ? 'لا توجد أدوية مسجلة' : 'No medications recorded.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {patientMeds.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {m.name} {m.dose}
                      </span>
                      <VerificationBadge status={m.verificationStatus} lang={lang} compact />
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {m.frequency} · {m.duration}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'السجل الزمني للزيارات' : 'Longitudinal Encounter Timeline'}
              </h4>
            </div>
            <div className="space-y-2.5">
              {patientEncounters.map((enc) => {
                const isSelected = enc.id === selectedEncounter.id;
                const fu = patientFollowUps.find((f) => f.encounterId === enc.id);
                return (
                  <button
                    key={enc.id}
                    type="button"
                    onClick={() => onSelectEncounter(enc.id)}
                    className={`w-full text-start p-3 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {enc.encounterDate.slice(0, 10)} · {enc.status.replace('_', ' ')}
                      </span>
                      <span
                        className={`font-medium ${
                          enc.triage.urgency === 'emergency'
                            ? 'text-rose-600'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {TRIAGE_LABELS[enc.triage.urgency][lang]}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                      {lang === 'ar' && enc.chiefComplaintPatientAr
                        ? enc.chiefComplaintPatientAr
                        : enc.chiefComplaintPatient}
                    </p>
                    {fu && fu.status !== 'pending' && (
                      <div className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {lang === 'ar' ? 'متابعة ٤٨ ساعة:' : '48h Follow-Up:'}{' '}
                        {fu.symptomTrajectory} ({fu.status})
                      </div>
                    )}
                  </button>
                );
              })}

              {patientLabs.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {patientLabs.length}{' '}
                    {lang === 'ar'
                      ? 'تقرير فحوصات مخبرية مرتبط بهذا الملف'
                      : 'investigation report(s) linked to this patient'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
