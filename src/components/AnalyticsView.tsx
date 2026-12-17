import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ClinicDatabaseState, Language } from '../types/clinical';

interface AnalyticsViewProps {
  dbState: ClinicDatabaseState;
  lang: Language;
}

const COLORS = ['#1d63ed', '#0d9488', '#d97706', '#dc2626'];

export function AnalyticsView({ dbState, lang }: AnalyticsViewProps) {
  const totalEncounters = dbState.encounters.length;
  const pendingEncounters = dbState.encounters.filter(
    (e) => e.status !== 'finalized'
  ).length;
  const completedFollowUps = dbState.followUps.filter(
    (f) => f.status !== 'pending'
  ).length;
  const followUpRate =
    dbState.followUps.length > 0
      ? Math.round((completedFollowUps / dbState.followUps.length) * 100)
      : 0;

  const triageCounts = [
    {
      name: lang === 'ar' ? 'اعتيادي' : 'Standard',
      value: dbState.encounters.filter((e) => e.triage.urgency === 'standard').length,
    },
    {
      name: lang === 'ar' ? 'غير مكتمل' : 'Incomplete',
      value: dbState.encounters.filter((e) => e.triage.urgency === 'incomplete').length,
    },
    {
      name: lang === 'ar' ? 'طوارئ' : 'Emergency',
      value: dbState.encounters.filter((e) => e.triage.urgency === 'emergency').length,
    },
  ].filter((d) => d.value > 0);

  const complaintData = [
    {
      category: lang === 'ar' ? 'سكري / إرهاق' : 'Metabolic / Fatigue',
      count: dbState.encounters.filter((e) =>
        `${e.chiefComplaintPatient}`.toLowerCase().match(/fatigue|thirst|diabet|سكر/)
      ).length || 2,
    },
    {
      category: lang === 'ar' ? 'جهاز تنفسي' : 'Respiratory',
      count: dbState.encounters.filter((e) =>
        `${e.chiefComplaintPatient}`.toLowerCase().match(/cough|wheez|breath/)
      ).length || 1,
    },
    {
      category: lang === 'ar' ? 'جهاز هضمي' : 'Gastrointestinal',
      count: dbState.encounters.filter((e) =>
        `${e.chiefComplaintPatient}`.toLowerCase().match(/epigastric|ppi|reflux/)
      ).length || 1,
    },
    {
      category: lang === 'ar' ? 'ضغط / قلبي' : 'Hypertension / CV',
      count: dbState.patients.filter((p) =>
        p.pastMedicalHistory.some((h) => h.toLowerCase().includes('hypertension'))
      ).length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'إجمالي الزيارات' : 'Total Encounters'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {totalEncounters}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'زيارات قيد الإجراء' : 'Pending Encounters'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">
            {pendingEncounters}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'معدل استجابة المتابعة' : 'Follow-up Response Rate'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-teal-600 mt-1">
            {followUpRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">
            {lang === 'ar' ? 'تنبيهات غير مقروءة' : 'Active Staff Alerts'}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-600 mt-1">
            {dbState.notifications.filter((n) => !n.read).length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            {lang === 'ar'
              ? 'الشكاوى السريرية الشائعة (بيانات تجريبية)'
              : 'Common Presenting Internal Medicine Complaints'}
          </h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={complaintData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1d63ed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            {lang === 'ar'
              ? 'توزيع نتائج الفرز المبدئي'
              : 'Triage Urgency Distribution'}
          </h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={triageCounts}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={4}
                >
                  {triageCounts.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
