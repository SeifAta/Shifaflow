import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FlaskConical,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import type { ClinicDatabaseState, Language } from '../types/clinical';
import { VerificationBadge } from './VerificationBadge';
import { TRIAGE_LABELS } from '../i18n/translations';

interface OverviewProps {
  dbState: ClinicDatabaseState;
  lang: Language;
  onOpenWorkspace: (patientId: string, encounterId: string) => void;
  onSwitchToPatientPortal: (section?: 'welcome' | 'intake' | 'discharge' | 'followup') => void;
  onGenerateDemo: () => Promise<void>;
}

export function OverviewSection({
  dbState,
  lang,
  onOpenWorkspace,
  onSwitchToPatientPortal,
  onGenerateDemo,
}: OverviewProps) {
  const unreadAlerts = dbState.notifications.filter((n) => !n.read);
  const khaled = dbState.patients.find((p) => p.id === 'pat_khaled_khamis');
  const khaledEnc =
    dbState.encounters.find((e) => e.id === 'enc_khaled_current') ||
    dbState.encounters.find((e) => e.patientId === 'pat_khaled_khamis');
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGenerateDemo();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'المرضى المسجلون' : 'Registered Patients'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {dbState.patients.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'زيارات مفتوحة' : 'Active Encounters'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-1">
            {dbState.encounters.filter((e) => e.status !== 'finalized').length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'نتائج تحتاج مراجعة' : 'Unverified Extractions'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">
            {
              dbState.investigations.filter(
                (i) => i.verificationStatus === 'ai_drafted'
              ).length
            }
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'تنبيهات سريرية عاجلة' : 'Unread Clinic Alerts'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-600 mt-1">
            {unreadAlerts.length}
          </div>
        </div>
      </div>

      {/* Main Split: Active Queue + Khaled Khamis On-Demand Demo Launcher */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'قائمة انتظار العيادة اليوم' : 'Today’s Outpatient Queue'}
            </h3>
            <span className="text-xs text-slate-500">
              {lang === 'ar' ? 'انقر لفتح الكشف السريري' : 'Click to open Clinical Workspace'}
            </span>
          </div>
          {dbState.encounters.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'لا توجد حالات مسجلة حالياً. ابدأ بتسجيل مريض في بوابة المريض أو أنشئ حالات تجريبية.'
                  : 'No active encounters yet. Register a patient via Patient Portal or generate example demo cases.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerate}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  {generating
                    ? '...'
                    : lang === 'ar'
                    ? 'إنشاء حالات تجريبية (خالد خميس والعيادة)'
                    : 'Generate Example Demo Cases'}
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchToPatientPortal('welcome')}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  {lang === 'ar' ? 'فتح بوابة المريض' : 'Open Patient Portal'}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {dbState.encounters.slice(0, 5).map((enc) => {
                const p = dbState.patients.find((pt) => pt.id === enc.patientId);
                if (!p) return null;
                return (
                  <div
                    key={enc.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {lang === 'ar' ? p.fullNameAr : p.fullName}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          {p.mrn}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                        {lang === 'ar' && enc.chiefComplaintPatientAr
                          ? enc.chiefComplaintPatientAr
                          : enc.chiefComplaintPatient}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                          enc.triage.urgency === 'emergency'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {TRIAGE_LABELS[enc.triage.urgency][lang]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenWorkspace(p.id, enc.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500"
                      >
                        <span>{lang === 'ar' ? 'فتح الكشف' : 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Khaled Khamis End-to-End Scenario Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'حالة عيادة متكاملة: خالد خميس (٥٢ عاماً)'
                : 'End-to-End Clinical Case: Khaled Khamis (52M)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'ar'
                ? 'إرهاق مستمر وعطش وكثرة تبول · السكري النوع الثاني والضغط · حساسية شديدة للبنسلين.'
                : 'Fatigue, polydipsia & polyuria · Type 2 Diabetes & Hypertension · Severe Penicillin allergy.'}
            </p>
          </div>

          <ol className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-decimal ps-4">
            <li>
              {lang === 'ar'
                ? 'تسجيل الأعراض والفرز المبدئي ورفع تحليل السكر عبر بوابة المريض.'
                : 'Patient Portal: Bilingual intake, red-flag safety screen & lab upload.'}
            </li>
            <li>
              {lang === 'ar'
                ? 'مراجعة ملخص ما قبل الزيارة ثم التوثيق الصوتي باللهجة المصرية.'
                : 'Pre-Visit & Voice Scribe: Patient snapshot & Egyptian Arabic consultation scribe.'}
            </li>
            <li>
              {lang === 'ar'
                ? 'الفحص الإكلينيكي ومقارنة HbA1c (٧.٤٪ ← ٨.٦٪) وفحص تعارض البنسلين.'
                : 'Exam, Labs & Plan: Physician exam, lab comparison, Penicillin check & clinical co-pilot.'}
            </li>
            <li>
              {lang === 'ar'
                ? 'الاعتماد الطبي وإصدار بطاقة الخروج ومعاينة واتساب ومتابعة ٤٨ ساعة.'
                : 'Review & Follow-up: Physician sign-off, bilingual discharge card, mobile view & 48h check-in.'}
            </li>
          </ol>

          <div className="flex flex-wrap gap-2 pt-2">
            {khaled && khaledEnc ? (
              <button
                type="button"
                onClick={() => onOpenWorkspace(khaled.id, khaledEnc.id)}
                className="flex-1 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                {lang === 'ar'
                  ? 'فتح ملف خالد خميس في مساحة الكشف'
                  : 'Launch Khaled Khamis Workspace'}
              </button>
            ) : (
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="flex-1 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                {generating
                  ? '...'
                  : lang === 'ar'
                  ? 'توليد الحالات التجريبية (خالد خميس)'
                  : 'Generate Example Demo (Khaled Khamis)'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSwitchToPatientPortal('intake')}
              className="px-3.5 py-2.5 text-xs font-semibold rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30"
            >
              {lang === 'ar' ? 'فتح بوابة المريض' : 'Open Patient Portal'}
            </button>
          </div>
        </div>
      </div>

      {/* Staff Notifications Feed */}
      {unreadAlerts.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'التنبيهات السريرية النشطة' : 'Active Clinical & Triage Alerts'}
          </h3>
          <div className="space-y-2">
            {unreadAlerts.map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                  n.severity === 'critical'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    {lang === 'ar' ? n.titleAr : n.title}
                  </div>
                  <p className="mt-0.5 opacity-90">
                    {lang === 'ar' ? n.messageAr : n.message}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function PatientsSection({
  dbState,
  lang,
  onOpenWorkspace,
  onGenerateDemo,
}: {
  dbState: ClinicDatabaseState;
  lang: Language;
  onOpenWorkspace: (patientId: string, encounterId: string) => void;
  onGenerateDemo: () => Promise<void>;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'سجل مرضى العيادة' : 'Outpatient Directory'}
          </h3>
        </div>
        {dbState.patients.length === 0 && (
          <button
            type="button"
            onClick={onGenerateDemo}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white"
          >
            {lang === 'ar' ? 'إنشاء حالات تجريبية' : 'Generate Example Demo'}
          </button>
        )}
      </div>
      {dbState.patients.length === 0 ? (
        <p className="text-xs text-slate-500 py-8 text-center">
          {lang === 'ar'
            ? 'لا يوجد مرضى مسجلون بعد. سجّل مريضاً من بوابة المريض أو أنشئ الأمثلة التجريبية.'
            : 'No patients registered yet. Register via Patient Portal or generate example demo cases.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-start">
                <th className="py-2.5 pe-3 font-medium">MRN</th>
                <th className="py-2.5 px-3 font-medium">{lang === 'ar' ? 'الاسم' : 'Patient'}</th>
                <th className="py-2.5 px-3 font-medium">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</th>
                <th className="py-2.5 px-3 font-medium">{lang === 'ar' ? 'العمر' : 'Age'}</th>
                <th className="py-2.5 px-3 font-medium">{lang === 'ar' ? 'التاريخ المرضي' : 'History'}</th>
                <th className="py-2.5 ps-3 font-medium">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {dbState.patients.map((p) => {
                const latestEnc = dbState.encounters.find((e) => e.patientId === p.id);
                return (
                  <tr key={p.id}>
                    <td className="py-3 pe-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {p.mrn}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'ar' ? p.fullNameAr : p.fullName}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">
                      {p.email || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">{p.age}</td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                      {(lang === 'ar' ? p.pastMedicalHistoryAr : p.pastMedicalHistory).join(' · ')}
                    </td>
                    <td className="py-3 ps-3">
                      {latestEnc && (
                        <button
                          type="button"
                          onClick={() => onOpenWorkspace(p.id, latestEnc.id)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-medium"
                        >
                          {lang === 'ar' ? 'فتح الملف' : 'Open Chart'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function EncountersSection({
  dbState,
  lang,
  onOpenWorkspace,
}: {
  dbState: ClinicDatabaseState;
  lang: Language;
  onOpenWorkspace: (patientId: string, encounterId: string) => void;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {lang === 'ar' ? 'المواعيد والزيارات السريرية' : 'Appointments & Clinical Encounters'}
      </h3>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {dbState.encounters.map((enc) => {
          const p = dbState.patients.find((pt) => pt.id === enc.patientId);
          return (
            <div
              key={enc.id}
              className="py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {p ? (lang === 'ar' ? p.fullNameAr : p.fullName) : enc.patientId} ·{' '}
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {enc.encounterDate.slice(0, 10)}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'ar' && enc.chiefComplaintPatientAr
                    ? enc.chiefComplaintPatientAr
                    : enc.chiefComplaintPatient}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <VerificationBadge
                  status={
                    enc.status === 'finalized' ? 'clinician_verified' : 'ai_drafted'
                  }
                  lang={lang}
                  compact
                />
                {p && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(p.id, enc.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white"
                  >
                    {lang === 'ar' ? 'متابعة الكشف' : 'Resume'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InvestigationsDirectorySection({
  dbState,
  lang,
  onOpenWorkspace,
}: {
  dbState: ClinicDatabaseState;
  lang: Language;
  onOpenWorkspace: (patientId: string, encounterId: string) => void;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <FlaskConical className="w-4 h-4 text-teal-600" />
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'ar' ? 'سجل التحاليل والفحوصات بالعيادة' : 'Clinic Investigations Queue'}
        </h3>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {dbState.investigations.map((inv) => {
          const p = dbState.patients.find((pt) => pt.id === inv.patientId);
          return (
            <div
              key={inv.id}
              className="py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'ar' ? inv.titleAr : inv.title}
                </div>
                <div className="text-xs text-slate-500">
                  {p ? (lang === 'ar' ? p.fullNameAr : p.fullName) : inv.patientId} ·{' '}
                  {inv.labSource} · <span className="font-mono tabular-nums">{inv.reportDate}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <VerificationBadge status={inv.verificationStatus} lang={lang} compact />
                {p && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(p.id, inv.encounterId)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {lang === 'ar' ? 'عرض' : 'Inspect'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FollowUpSection({
  dbState,
  lang,
  onTriggerAndOpenPatientFollowUp,
  onGenerateDemo,
}: {
  dbState: ClinicDatabaseState;
  lang: Language;
  onTriggerAndOpenPatientFollowUp: (patientId: string, encounterId: string) => Promise<void>;
  onGenerateDemo: () => Promise<void>;
}) {
  const khaledEnc = dbState.encounters.find(
    (e) => e.id === 'enc_khaled_current' || e.patientId === 'pat_khaled_khamis'
  );
  const firstEnc = khaledEnc || dbState.encounters[0];
  const firstPat = firstEnc
    ? dbState.patients.find((p) => p.id === firstEnc.patientId)
    : undefined;

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'مراقبة وتفعيل متابعة ٤٨ ساعة (وضع العرض التجريبي)'
              : '48-Hour Post-Visit Follow-up Monitoring & Demo Trigger'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'يمكنك إرسال استبيان المتابعة يدوياً لأي زيارة والانتقال لبوابة المريض لمحاكاة الرد والتصعيد.'
              : 'Manually trigger a 48h check-in in demo mode and switch to Patient Portal to submit worsening/emergency responses.'}
          </p>
        </div>
        {firstEnc && firstPat ? (
          <button
            type="button"
            onClick={() =>
              onTriggerAndOpenPatientFollowUp(firstPat.id, firstEnc.id)
            }
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700"
          >
            {lang === 'ar'
              ? `تشغيل متابعة ٤٨ ساعة (${firstPat.fullNameAr})`
              : `Trigger 48h Check-in (${firstPat.fullName})`}
          </button>
        ) : (
          <button
            type="button"
            onClick={onGenerateDemo}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            {lang === 'ar'
              ? 'توليد حالة تجريبية (خالد خميس)'
              : 'Generate Example Demo (Khaled Khamis)'}
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 divide-y divide-slate-100 dark:divide-slate-800">
        {dbState.followUps.map((fu) => {
          const p = dbState.patients.find((pt) => pt.id === fu.patientId);
          return (
            <div
              key={fu.id}
              className="py-3.5 flex flex-wrap items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {p ? (lang === 'ar' ? p.fullNameAr : p.fullName) : fu.patientId}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      fu.status === 'escalated'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : fu.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {fu.status}
                  </span>
                </div>
                {fu.symptomTrajectory && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Trajectory: <span className="font-semibold">{fu.symptomTrajectory}</span> ·
                    Adherence: {fu.followedInstructions} · New symptoms: {fu.newSymptoms}
                  </p>
                )}
                {fu.escalationGuidance && (
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                    {lang === 'ar' ? fu.escalationGuidanceAr : fu.escalationGuidance}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <VerificationBadge status={fu.verificationStatus} lang={lang} compact />
                {fu.status === 'pending' && p && (
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerAndOpenPatientFollowUp(p.id, fu.encounterId)
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'فتح لدى المريض' : 'Simulate Reply'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SettingsSection({
  lang,
  geminiConfigured,
  assemblyAiConfigured,
  storageMode,
  googleFormPrefilledUrl = '',
  onSettingsUpdated,
  onResetDemo,
  onClearDemo,
}: {
  lang: Language;
  geminiConfigured: boolean;
  assemblyAiConfigured: boolean;
  storageMode: string;
  googleFormPrefilledUrl?: string;
  onSettingsUpdated?: () => Promise<void>;
  onResetDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
}) {
  const [guidelines, setGuidelines] = useState<
    Array<{ id: string; title: string; source: string; year: string }>
  >([]);
  const [resetting, setResetting] = useState(false);
  const [formUrlInput, setFormUrlInput] = useState(googleFormPrefilledUrl);
  const [savingFormUrl, setSavingFormUrl] = useState(false);
  const [formUrlMessage, setFormUrlMessage] = useState<string | null>(null);

  useEffect(() => {
    setFormUrlInput(googleFormPrefilledUrl);
  }, [googleFormPrefilledUrl]);

  const handleSaveFormUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFormUrl(true);
    setFormUrlMessage(null);
    try {
      const res = await fetch('/api/clinic/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ googleFormPrefilledUrl: formUrlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save link');
      setFormUrlMessage(
        lang === 'ar'
          ? 'تم حفظ رابط نموذج جوجل بنجاح — سيتم الإرسال تلقائياً عند اعتماد بطاقة الخروج.'
          : 'Google Form pre-filled link saved. Discharge summaries will auto-submit on sign & dispatch.'
      );
      await onSettingsUpdated?.();
    } catch (err) {
      setFormUrlMessage(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingFormUrl(false);
    }
  };

  useEffect(() => {
    fetch('/api/guidelines')
      .then((r) => r.json())
      .then((d) => setGuidelines(d.guidelines || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'إعدادات العيادة والحوكمة السريرية'
              : 'Clinic Configuration & Safety Governance'}
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-slate-500">
              {lang === 'ar' ? 'التفريغ الصوتي الثنائي اللغة' : 'Bilingual Voice Intake'}
            </div>
            <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
              <CheckCircle2
                className={`w-4 h-4 ${
                  assemblyAiConfigured ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <span>
                {assemblyAiConfigured
                  ? lang === 'ar'
                    ? 'مفعل (العربية والإنجليزية)'
                    : 'Active (Arabic & English)'
                  : lang === 'ar'
                  ? 'وضع المعاينة متاح'
                  : 'Preview mode available'}
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-slate-500">
              {lang === 'ar' ? 'المساعد السريري الذكي' : 'Clinical Documentation Assistant'}
            </div>
            <div className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
              <CheckCircle2
                className={`w-4 h-4 ${
                  geminiConfigured ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <span>
                {geminiConfigured
                  ? lang === 'ar'
                    ? 'مفعل'
                    : 'Active'
                  : lang === 'ar'
                  ? 'وضع المعاينة متاح'
                  : 'Preview mode available'}
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-slate-500">
              {lang === 'ar' ? 'حفظ سجلات العيادة' : 'Clinic Records Storage'}
            </div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {storageMode === 'supabase+local_mirror'
                ? lang === 'ar'
                  ? 'سحابي متزامن'
                  : 'Cloud Synced'
                : lang === 'ar'
                ? 'تخزين العيادة المحلي'
                : 'Local Clinic Storage'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              await onResetDemo();
              setResetting(false);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {resetting
                ? '...'
                : lang === 'ar'
                ? 'توليد / إعادة ضبط الأمثلة التجريبية (خالد خميس)'
                : 'Generate / Reset Example Demo Cases (Khaled Khamis)'}
            </span>
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              await onClearDemo();
              setResetting(false);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span>
              {lang === 'ar' ? 'مسح جميع الحالات (البدء فارغاً)' : 'Clear All Cases (Empty State)'}
            </span>
          </button>
        </div>
      </div>

      {/* Automated Discharge Email Dispatch (Google Form) */}
      <form
        onSubmit={handleSaveFormUrl}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'ar'
            ? 'إرسال بطاقة الخروج تلقائياً عبر نموذج جوجل (Google Form)'
            : 'Auto-Send Discharge Summary via Pre-Filled Google Form'}
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'أدخل رابط التعبئة المسبقة لنموذج جوجل ليتم إرسال جميع أقسام بطاقة الخروج وبريد المريض (p_email) تلقائياً بمجرد اعتماد الطبيب.'
            : 'Paste the pre-filled Google Form link. All structured discharge sections and p_email are automatically mapped and submitted when the doctor signs & dispatches.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={formUrlInput}
            onChange={(e) => setFormUrlInput(e.target.value)}
            placeholder="https://docs.google.com/forms/d/e/.../viewform?usp=pp_url&entry.2040458171=...&entry.1100514088=..."
            className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={savingFormUrl}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:opacity-95 disabled:opacity-50"
          >
            {savingFormUrl ? '...' : lang === 'ar' ? 'حفظ الرابط' : 'Save Form Link'}
          </button>
        </div>
        {formUrlMessage && (
          <p className="text-xs text-teal-700 dark:text-teal-300 font-medium">
            {formUrlMessage}
          </p>
        )}
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-teal-600" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'مكتبة الإرشادات السريرية المعتمدة للمساعد الذكي'
              : 'Curated Internal Medicine Guidelines (Co-Pilot Grounding Set)'}
          </h4>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {guidelines.map((g) => (
            <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {g.title}
                </div>
                <div className="text-slate-500">{g.source}</div>
              </div>
              <span className="font-mono text-slate-500 shrink-0">
                {g.id} · {g.year}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
