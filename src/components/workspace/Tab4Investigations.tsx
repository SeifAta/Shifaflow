import { useState } from 'react';
import {
  CheckCircle2,
  FileSearch,
  FlaskConical,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import type {
  Encounter,
  Investigation,
  Language,
  Patient,
} from '../../types/clinical';
import { VerificationBadge } from '../VerificationBadge';

interface Tab4InvestigationsProps {
  patient: Patient;
  encounter: Encounter;
  investigations: Investigation[];
  geminiConfigured: boolean;
  lang: Language;
  onUpdated: () => Promise<void>;
}

const COMMON_INVESTIGATIONS = [
  { title: 'HbA1c (Glycated Hemoglobin)', titleAr: 'السكر التراكمي HbA1c', category: 'laboratory' },
  { title: 'Renal Function Panel (Creatinine, eGFR, Electrolytes)', titleAr: 'وظائف الكلى والأملاح', category: 'laboratory' },
  { title: 'Complete Blood Count (CBC)', titleAr: 'صورة دم كاملة CBC', category: 'laboratory' },
  { title: 'Fasting Blood Glucose', titleAr: 'سكر صائم بالدم', category: 'laboratory' },
  { title: 'Lipid Profile', titleAr: 'تحليل الدهون الكامل', category: 'laboratory' },
  { title: 'Urine Albumin-to-Creatinine Ratio (uACR)', titleAr: 'نسبة الألبيومين إلى الكرياتينين بالبول', category: 'laboratory' },
  { title: '12-Lead Electrocardiogram (ECG)', titleAr: 'رسم قلب كهربائي ECG', category: 'cardiac' },
  { title: 'Chest X-Ray (PA & Lateral Report)', titleAr: 'أشعة سينية على الصدر (تقرير)', category: 'imaging' },
];

const SAMPLE_LAB_REPORT_TEXT = `AL-MOKHTABAR MEDICAL LABORATORIES — CAIRO
Report Date: ${new Date().toISOString().slice(0, 10)} | Patient: Khaled Khamis (52M)
HbA1c: 8.6% (Ref: 4.0-5.6%)
Fasting Blood Glucose: 214 mg/dL (Ref: 70-99 mg/dL)
Serum Creatinine: 1.05 mg/dL (Ref: 0.70-1.30 mg/dL)
eGFR (CKD-EPI): 79 mL/min/1.73m2 (Ref: >= 60)
Serum Potassium: 4.4 mmol/L (Ref: 3.5-5.1 mmol/L)
Urine Albumin/Creatinine Ratio (uACR): 42 mg/g [handwritten note unclear: 42 vs 48]`;

export function Tab4Investigations({
  patient,
  encounter,
  investigations,
  geminiConfigured,
  lang,
  onUpdated,
}: Tab4InvestigationsProps) {
  const [checklistSearch, setChecklistSearch] = useState('');
  const [reportText, setReportText] = useState('');
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileMimeType, setFileMimeType] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsDemoPrompt, setNeedsDemoPrompt] = useState(false);

  const filteredChecklist = COMMON_INVESTIGATIONS.filter((item) => {
    const q = checklistSearch.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.titleAr.includes(q);
  });

  const handleOrder = async (item: (typeof COMMON_INVESTIGATIONS)[number]) => {
    await fetch('/api/investigations/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        encounterId: encounter.id,
        patientId: patient.id,
        title: item.title,
        titleAr: item.titleAr,
        category: item.category,
      }),
    });
    await onUpdated();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      setFileBase64(result.split(',')[1] || '');
      setFileMimeType(file.type || 'application/pdf');
      setFileName(file.name);
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const analyzeReport = async (useDemoFallback = false) => {
    setAnalyzing(true);
    setErrorMsg(null);
    setNeedsDemoPrompt(false);
    try {
      const res = await fetch('/api/ai/analyze-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encounterId: encounter.id,
          patientId: patient.id,
          reportText: reportText || SAMPLE_LAB_REPORT_TEXT,
          fileBase64: useDemoFallback ? undefined : fileBase64,
          fileMimeType: useDemoFallback ? undefined : fileMimeType,
          fileName: fileName || 'khaled_khamis_current_labs.pdf',
          useDemoFallback,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.geminiMissing) setNeedsDemoPrompt(true);
        throw new Error(data.error || 'Report analysis failed');
      }
      setReportText('');
      setFileBase64(null);
      setFileName(null);
      await onUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Extraction failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const verifyInvestigation = async (invId: string) => {
    await fetch(`/api/investigations/${invId}/verify`, { method: 'PUT' });
    await onUpdated();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Searchable Checklist & Report Upload */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'قائمة طلب الفحوصات السريعة'
                : 'Searchable Investigation Checklist'}
            </h3>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
            <input
              type="text"
              value={checklistSearch}
              onChange={(e) => setChecklistSearch(e.target.value)}
              placeholder={
                lang === 'ar' ? 'ابحث في التحاليل والأشعة...' : 'Search labs & imaging...'
              }
              className="w-full ps-9 pe-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[240px] overflow-y-auto">
            {filteredChecklist.map((item) => (
              <div
                key={item.title}
                className="py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {lang === 'ar' ? item.titleAr : item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize">
                    {item.category}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOrder(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'طلب' : 'Order'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Report Upload & Extraction */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'محلل تقارير التحاليل والأشعة (PDF / صورة / نص)'
                : 'Report Upload & Structured Analyzer'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'ar'
              ? 'يستخلص القيم مع حفظ المصدر ومقارنتها بالسابق، ويُميز القيم غير المؤكدة باللون الكهرماني.'
              : 'Extracts values from written reports with original source excerpts and longitudinal comparison. Never interprets raw radiology pixels as definitive findings.'}
          </p>

          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{lang === 'ar' ? 'رفع PDF أو صورة' : 'Upload PDF / Image'}</span>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setReportText(SAMPLE_LAB_REPORT_TEXT);
                setFileName('khaled_khamis_hba1c_renal_current.pdf');
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {lang === 'ar'
                ? 'تحميل تقرير HbA1c ووظائف الكلى'
                : 'Load Sample HbA1c & Renal Report'}
            </button>
          </div>

          {fileName && (
            <div className="text-xs font-mono text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-3 py-1.5 rounded-md border border-teal-200 dark:border-teal-800">
              {fileName}
            </div>
          )}

          <textarea
            rows={5}
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'أو الصق نص تقرير المختبر هنا...'
                : 'Paste written lab/imaging report text or upload PDF/image above...'
            }
            className="w-full p-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
          />

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-2">
              <p>{errorMsg}</p>
              {needsDemoPrompt && (
                <button
                  type="button"
                  onClick={() => analyzeReport(true)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium"
                >
                  {lang === 'ar'
                    ? 'استخلاص القيم في الوضع التجريبي'
                    : 'Run Demo Report Extraction'}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={analyzing || (!reportText.trim() && !fileBase64)}
            onClick={() => analyzeReport(!geminiConfigured)}
            className="w-full px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors"
          >
            {analyzing
              ? lang === 'ar'
                ? 'جاري استخلاص النتائج...'
                : 'Extracting Report Values...'
              : lang === 'ar'
              ? 'استخلاص ومقارنة النتائج'
              : 'Extract & Compare Lab Values'}
          </button>
        </div>
      </div>

      {/* Right: Investigation History & Extracted Comparison Table */}
      <div className="lg:col-span-7 space-y-4">
        {investigations.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            {lang === 'ar'
              ? 'لا توجد فحوصات أو تقارير مسجلة لهذا المريض.'
              : 'No investigations recorded for this patient yet.'}
          </div>
        ) : (
          investigations.map((inv) => (
            <div
              key={inv.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'ar' ? inv.titleAr : inv.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {inv.labSource} ·{' '}
                    <span className="font-mono tabular-nums">{inv.reportDate}</span>
                    {inv.comparisonSummary ? ` · ${inv.comparisonSummary}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <VerificationBadge status={inv.verificationStatus} lang={lang} />
                  {inv.verificationStatus !== 'clinician_verified' && (
                    <button
                      type="button"
                      onClick={() => verifyInvestigation(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'اعتماد' : 'Verify'}</span>
                    </button>
                  )}
                </div>
              </div>

              {inv.extractedValues.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-start">
                        <th className="py-2 pe-3 font-medium">
                          {lang === 'ar' ? 'الفحص' : 'Test'}
                        </th>
                        <th className="py-2 px-3 font-medium">
                          {lang === 'ar' ? 'النتيجة' : 'Value'}
                        </th>
                        <th className="py-2 px-3 font-medium">
                          {lang === 'ar' ? 'المرجع' : 'Ref Range'}
                        </th>
                        <th className="py-2 px-3 font-medium">
                          {lang === 'ar' ? 'السابق' : 'Prior'}
                        </th>
                        <th className="py-2 ps-3 font-medium">
                          {lang === 'ar' ? 'الحالة' : 'Status'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {inv.extractedValues.map((val) => (
                        <tr key={val.id}>
                          <td className="py-2.5 pe-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {val.testName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono truncate max-w-[220px]">
                              {val.sourceExcerpt}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums font-bold">
                            <span
                              className={
                                val.flag === 'high' || val.flag === 'critical'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : val.flag === 'uncertain'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-900 dark:text-slate-100'
                              }
                            >
                              {val.value} {val.unit}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                            {val.referenceRange}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                            {val.previousValue ? (
                              <span>
                                {val.previousValue}{' '}
                                <span className="text-[10px]">({val.previousDate})</span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2.5 ps-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                                val.flag === 'uncertain'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : val.flag === 'high' || val.flag === 'critical'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {val.flag === 'uncertain'
                                ? lang === 'ar'
                                  ? 'غير مؤكد — راجع'
                                  : 'Uncertain — Review'
                                : val.flag}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
