import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  Clock,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Moon,
  QrCode,
  Search,
  Settings,
  Stethoscope,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  ClinicDatabaseState,
  Language,
  PatientSnapshot,
} from './types/clinical';
import { UI_TEXT } from './i18n/translations';
import { Tab1Snapshot } from './components/workspace/Tab1Snapshot';
import { Tab2AmbientScribe } from './components/workspace/Tab2AmbientScribe';
import { Tab3PhysicalExam } from './components/workspace/Tab3PhysicalExam';
import { Tab4Investigations } from './components/workspace/Tab4Investigations';
import { Tab5TreatmentCoPilot } from './components/workspace/Tab5TreatmentCoPilot';
import { Tab6ReviewDispatch } from './components/workspace/Tab6ReviewDispatch';
import { PatientPortal } from './components/PatientPortal';
import { AnalyticsView } from './components/AnalyticsView';
import {
  EncountersSection,
  FollowUpSection,
  InvestigationsDirectorySection,
  OverviewSection,
  PatientsSection,
  SettingsSection,
} from './components/ClinicianViews';

type NavSection =
  | 'overview'
  | 'patients'
  | 'encounters'
  | 'workspace'
  | 'investigations'
  | 'followup'
  | 'analytics'
  | 'settings';

type WorkspaceTab = 1 | 2 | 3 | 4 | 5 | 6;

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [darkMode, setDarkMode] = useState(false);
  const [portalMode, setPortalMode] = useState<'clinician' | 'patient'>('patient');
  const [patientPortalInitialSection, setPatientPortalInitialSection] = useState<
    'welcome' | 'intake' | 'discharge' | 'followup'
  >('welcome');

  const [navSection, setNavSection] = useState<NavSection>('overview');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(1);

  const [dbState, setDbState] = useState<ClinicDatabaseState | null>(null);
  const [snapshot, setSnapshot] = useState<PatientSnapshot | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedEncounterId, setSelectedEncounterId] = useState('');
  const [portalActiveMrn, setPortalActiveMrn] = useState<string | undefined>(undefined);

  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [assemblyAiConfigured, setAssemblyAiConfigured] = useState(false);
  const [storageMode, setStorageMode] = useState('structured_local_demo');
  const [loadError, setLoadError] = useState<string | null>(null);

  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Sync HTML dir/lang for RTL Arabic vs LTR English
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Sync Tailwind v4 .dark class
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const fetchClinicState = useCallback(async () => {
    try {
      const [stateRes, healthRes] = await Promise.all([
        fetch('/api/clinic/state'),
        fetch('/api/health'),
      ]);
      if (!stateRes.ok) throw new Error('Failed to load clinic database');
      const nextState: ClinicDatabaseState = await stateRes.json();
      setDbState(nextState);
      if (healthRes.ok) {
        const health = await healthRes.json();
        setGeminiConfigured(Boolean(health.geminiConfigured));
        setAssemblyAiConfigured(Boolean(health.assemblyAiConfigured));
        setStorageMode(String(health.storageMode || 'structured_local_demo'));
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Server connection error');
    }
  }, []);

  const fetchSnapshot = useCallback(async (patientId: string) => {
    try {
      const res = await fetch(`/api/patients/${patientId}/snapshot`);
      if (res.ok) {
        setSnapshot(await res.json());
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    fetchClinicState();
  }, [fetchClinicState]);

  useEffect(() => {
    if (!dbState) return;
    const validPatient =
      dbState.patients.find((p) => p.id === selectedPatientId) ||
      dbState.patients[0];
    if (validPatient && validPatient.id !== selectedPatientId) {
      setSelectedPatientId(validPatient.id);
      const enc = dbState.encounters.find((e) => e.patientId === validPatient.id);
      setSelectedEncounterId(enc ? enc.id : '');
    } else if (!validPatient && selectedPatientId) {
      setSelectedPatientId('');
      setSelectedEncounterId('');
      setSnapshot(null);
    }
  }, [dbState, selectedPatientId]);

  useEffect(() => {
    if (selectedPatientId) {
      fetchSnapshot(selectedPatientId);
    }
  }, [selectedPatientId, dbState, fetchSnapshot]);

  const refreshAll = async () => {
    await fetchClinicState();
    if (selectedPatientId) {
      await fetchSnapshot(selectedPatientId);
    }
  };

  const handleSelectPatient = (patientId: string) => {
    setSelectedPatientId(patientId);
    if (dbState) {
      const latest = dbState.encounters.find((e) => e.patientId === patientId);
      if (latest) setSelectedEncounterId(latest.id);
    }
  };

  const handleOpenWorkspace = (patientId: string, encounterId: string) => {
    setSelectedPatientId(patientId);
    setSelectedEncounterId(encounterId);
    setPortalMode('clinician');
    setNavSection('workspace');
  };

  const handleCreateEncounter = async (patientId: string) => {
    const res = await fetch('/api/encounters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId }),
    });
    if (res.ok) {
      const created = await res.json();
      await fetchClinicState();
      setSelectedPatientId(patientId);
      setSelectedEncounterId(created.id);
    }
  };

  const handleMarkNotifRead = async (notifId: string) => {
    await fetch(`/api/notifications/${notifId}/read`, { method: 'PUT' });
    await fetchClinicState();
  };

  const handleResetDemo = async () => {
    const res = await fetch('/api/clinic/reset-demo', { method: 'POST' });
    if (res.ok) {
      const next: ClinicDatabaseState = await res.json();
      setDbState(next);
      setSelectedPatientId('pat_khaled_khamis');
      setSelectedEncounterId('enc_khaled_current');
      setWorkspaceTab(1);
    }
  };

  const handleClearDemo = async () => {
    const res = await fetch('/api/clinic/clear-demo', { method: 'POST' });
    if (res.ok) {
      const next: ClinicDatabaseState = await res.json();
      setDbState(next);
      setSelectedPatientId('');
      setSelectedEncounterId('');
      setPortalActiveMrn(undefined);
      setSnapshot(null);
    }
  };

  const handleTriggerAndOpenFollowUp = async (
    patientId: string,
    encounterId: string
  ) => {
    await fetch('/api/follow-ups/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId, encounterId }),
    });
    await fetchClinicState();
    const p = dbState?.patients.find((pt) => pt.id === patientId);
    if (p) setPortalActiveMrn(p.mrn);
    setPatientPortalInitialSection('followup');
    setPortalMode('patient');
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Unable to Connect to Eyadty Server
          </h1>
          <p className="text-xs text-slate-500">{loadError}</p>
          <button
            type="button"
            onClick={fetchClinicState}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!dbState) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Loading Eyadty clinical workspace...
      </div>
    );
  }

  const selectedPatient =
    dbState.patients.find((p) => p.id === selectedPatientId) || dbState.patients[0];
  const selectedEncounter = selectedPatient
    ? dbState.encounters.find((e) => e.id === selectedEncounterId) ||
      dbState.encounters.find((e) => e.patientId === selectedPatient.id) ||
      dbState.encounters[0]
    : undefined;

  const activeNote = selectedEncounter
    ? dbState.clinicalNotes.find((n) => n.encounterId === selectedEncounter.id)
    : undefined;
  const activeExams = selectedEncounter
    ? dbState.examinationFindings.filter((f) => f.encounterId === selectedEncounter.id)
    : [];
  const activeAllergies = selectedPatient
    ? dbState.allergies.filter((a) => a.patientId === selectedPatient.id)
    : [];
  const activeInvestigations = selectedPatient
    ? dbState.investigations.filter((i) => i.patientId === selectedPatient.id)
    : [];
  const activeMedications = selectedPatient
    ? dbState.medications.filter((m) => m.patientId === selectedPatient.id)
    : [];
  const activeDischarge = selectedEncounter
    ? dbState.dischargeDocuments.find((d) => d.encounterId === selectedEncounter.id)
    : undefined;

  const unreadNotifications = dbState.notifications.filter((n) => !n.read);

  const searchMatches =
    globalSearch.trim().length > 0
      ? dbState.patients.filter(
          (p) =>
            p.fullName.toLowerCase().includes(globalSearch.toLowerCase()) ||
            p.fullNameAr.includes(globalSearch) ||
            p.mrn.toLowerCase().includes(globalSearch.toLowerCase())
        )
      : [];

  const navItems: Array<{
    id: NavSection;
    label: { en: string; ar: string };
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: UI_TEXT.nav.overview, icon: LayoutDashboard },
    { id: 'patients', label: UI_TEXT.nav.patients, icon: Users },
    { id: 'encounters', label: UI_TEXT.nav.encounters, icon: CalendarDays },
    { id: 'workspace', label: UI_TEXT.nav.workspace, icon: Stethoscope },
    { id: 'investigations', label: UI_TEXT.nav.investigations, icon: FlaskConical },
    { id: 'followup', label: UI_TEXT.nav.followup, icon: Clock },
    { id: 'analytics', label: UI_TEXT.nav.analytics, icon: BarChart3 },
    { id: 'settings', label: UI_TEXT.nav.settings, icon: Settings },
  ];

  const workspaceTabs: Array<{
    id: WorkspaceTab;
    label: { en: string; ar: string };
  }> = [
    { id: 1, label: UI_TEXT.tabs.lookup },
    { id: 2, label: UI_TEXT.tabs.scribe },
    { id: 3, label: UI_TEXT.tabs.exam },
    { id: 4, label: UI_TEXT.tabs.investigations },
    { id: 5, label: UI_TEXT.tabs.treatment },
    { id: 6, label: UI_TEXT.tabs.review },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Prototype Safety Disclaimer Bar */}
      <div className="bg-[#0F2942] text-slate-100 text-[11px] px-4 py-1.5 text-center border-b border-slate-800">
        {UI_TEXT.prototypeBanner[lang]}
      </div>

      {/* Persistent Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand + Portal Switcher */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F2942] dark:bg-blue-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {lang === 'ar' ? 'عيادتي' : 'Eyadty'}
            </span>
          </div>

          <div className="hidden md:inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setPortalMode('clinician')}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                portalMode === 'clinician'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {UI_TEXT.portals.clinician[lang]}
            </button>
            <button
              type="button"
              onClick={() => {
                setPatientPortalInitialSection('welcome');
                setPortalMode('patient');
              }}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                portalMode === 'patient'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {UI_TEXT.portals.patient[lang]}
            </button>
          </div>
        </div>

        {/* Search + Right Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {portalMode === 'clinician' && (
            <div className="relative hidden lg:block w-64">
              <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={UI_TEXT.common.searchPlaceholder[lang]}
                className="w-full ps-9 pe-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-blue-600 rounded-lg focus:outline-none text-slate-900 dark:text-slate-100"
              />
              {searchMatches.length > 0 && (
                <div className="absolute top-10 start-0 end-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-1.5 z-50">
                  {searchMatches.map((p) => {
                    const enc = dbState.encounters.find((e) => e.patientId === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (enc) handleOpenWorkspace(p.id, enc.id);
                          setGlobalSearch('');
                        }}
                        className="w-full text-start px-3 py-2 text-xs rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between"
                      >
                        <span className="font-semibold">
                          {lang === 'ar' ? p.fullNameAr : p.fullName}
                        </span>
                        <span className="font-mono text-slate-500">{p.mrn}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* QR / Secure Patient Link */}
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <QrCode className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>{UI_TEXT.common.patientLink[lang]}</span>
          </button>

          {/* Notifications */}
          {portalMode === 'clinician' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((s) => !s)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Bell className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="absolute top-11 end-0 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">
                      {UI_TEXT.common.notifications[lang]}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {dbState.notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 rounded-lg border text-xs ${
                          n.read
                            ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-70'
                            : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        <div className="font-semibold">
                          {lang === 'ar' ? n.titleAr : n.title}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          {lang === 'ar' ? n.messageAr : n.message}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (n.encounterId) {
                                handleOpenWorkspace(n.patientId, n.encounterId);
                                setShowNotifications(false);
                              }
                            }}
                            className="text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            {lang === 'ar' ? 'فتح الملف' : 'Open Record'}
                          </button>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => handleMarkNotifRead(n.id)}
                              className="text-[11px] text-slate-500 hover:underline"
                            >
                              {lang === 'ar' ? 'تحديد كمقروء' : 'Mark Read'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Language Switcher */}
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle theme"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          {/* Clinician Profile */}
          <div className="hidden xl:flex items-center gap-2 ps-2 border-s border-slate-200 dark:border-slate-800">
            <UserCheck className="w-4 h-4 text-teal-600" />
            <div className="text-xs leading-tight">
              <div className="font-semibold">
                {lang === 'ar' ? 'الطبيب المعالج' : 'Attending physician'}
              </div>
              <div className="text-[10px] text-slate-500">
                {lang === 'ar' ? 'طب باطني عام' : 'Internal Medicine'}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Portal Switcher Strip */}
      <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex gap-2">
        <button
          type="button"
          onClick={() => setPortalMode('clinician')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg ${
            portalMode === 'clinician'
              ? 'bg-slate-900 dark:bg-blue-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {UI_TEXT.portals.clinician[lang]}
        </button>
        <button
          type="button"
          onClick={() => {
            setPatientPortalInitialSection('welcome');
            setPortalMode('patient');
          }}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg ${
            portalMode === 'patient'
              ? 'bg-teal-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {UI_TEXT.portals.patient[lang]}
        </button>
      </div>

      {/* Main Content Area */}
      {portalMode === 'patient' ? (
        <main className="flex-1">
          <PatientPortal
            lang={lang}
            onChangeLang={setLang}
            initialSection={patientPortalInitialSection}
            activePatientMrn={portalActiveMrn}
            geminiConfigured={geminiConfigured}
            assemblyAiConfigured={assemblyAiConfigured}
            onDataMutated={refreshAll}
            onGenerateDemo={handleResetDemo}
          />
        </main>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row">
          {/* Sidebar Navigation */}
          <aside className="lg:w-64 shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-e border-slate-200 dark:border-slate-800 p-3">
            <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = navSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNavSection(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0F2942] dark:bg-blue-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label[lang]}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Primary Clinician Viewport */}
          <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
            {navSection === 'overview' && (
              <OverviewSection
                dbState={dbState}
                lang={lang}
                onOpenWorkspace={handleOpenWorkspace}
                onSwitchToPatientPortal={(sec) => {
                  setPortalActiveMrn(selectedPatient?.mrn);
                  setPatientPortalInitialSection(sec || 'welcome');
                  setPortalMode('patient');
                }}
                onGenerateDemo={handleResetDemo}
              />
            )}

            {navSection === 'patients' && (
              <PatientsSection
                dbState={dbState}
                lang={lang}
                onOpenWorkspace={handleOpenWorkspace}
                onGenerateDemo={handleResetDemo}
              />
            )}

            {navSection === 'encounters' && (
              <EncountersSection
                dbState={dbState}
                lang={lang}
                onOpenWorkspace={handleOpenWorkspace}
              />
            )}

            {navSection === 'investigations' && (
              <InvestigationsDirectorySection
                dbState={dbState}
                lang={lang}
                onOpenWorkspace={handleOpenWorkspace}
              />
            )}

            {navSection === 'followup' && (
              <FollowUpSection
                dbState={dbState}
                lang={lang}
                onTriggerAndOpenPatientFollowUp={handleTriggerAndOpenFollowUp}
                onGenerateDemo={handleResetDemo}
              />
            )}

            {navSection === 'analytics' && (
              <AnalyticsView dbState={dbState} lang={lang} />
            )}

            {navSection === 'settings' && (
              <SettingsSection
                lang={lang}
                geminiConfigured={geminiConfigured}
                assemblyAiConfigured={assemblyAiConfigured}
                storageMode={storageMode}
                googleFormPrefilledUrl={dbState.clinicSettings?.googleFormPrefilledUrl || ''}
                onSettingsUpdated={refreshAll}
                onResetDemo={handleResetDemo}
                onClearDemo={handleClearDemo}
              />
            )}

            {/* 6-Tab Clinical Workspace */}
            {navSection === 'workspace' && (!selectedPatient || !selectedEncounter) && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'ar'
                    ? 'لا توجد حالة نشطة في مساحة الكشف بعد'
                    : 'No Active Patient Encounter in Workspace'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {lang === 'ar'
                    ? 'سجّل مريضاً من بوابة المريض أولاً أو اضغط على زر توليد الحالات التجريبية (خالد خميس) لاستعراض الرحلة السريرية الكاملة.'
                    : 'Register a patient in Patient Companion Portal or generate example demo cases (Khaled Khamis) to explore the full clinical workspace.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {lang === 'ar'
                      ? 'توليد الحالات التجريبية (خالد خميس)'
                      : 'Generate Example Demo (Khaled Khamis)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPatientPortalInitialSection('welcome');
                      setPortalMode('patient');
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    {lang === 'ar' ? 'فتح بوابة المريض' : 'Open Patient Portal'}
                  </button>
                </div>
              </div>
            )}

            {navSection === 'workspace' && selectedPatient && selectedEncounter && (
              <div className="space-y-5">
                {/* Active Patient Context Bar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div>
                      <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'ar'
                          ? selectedPatient.fullNameAr
                          : selectedPatient.fullName}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500">
                        {selectedPatient.mrn} · {selectedPatient.age}y ·{' '}
                        {selectedEncounter.encounterDate.slice(0, 10)} ·{' '}
                        {selectedEncounter.status.replace('_', ' ')}
                      </div>
                    </div>

                    {activeAllergies.length > 0 && (
                      <div className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        {lang === 'ar' ? 'حساسية:' : 'Allergy:'}{' '}
                        {activeAllergies
                          .map((a) => (lang === 'ar' ? a.substanceAr : a.substance))
                          .join(', ')}
                      </div>
                    )}
                  </div>

                  {/* Three-Status Legend */}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                      {lang === 'ar' ? 'أزرق: بلاغ المريض' : 'Blue: Patient-reported'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                      {lang === 'ar' ? 'كهرماني: غير مراجع' : 'Amber: AI-drafted'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                      {lang === 'ar' ? 'أخضر: معتمد طبياً' : 'Green: Clinician-verified'}
                    </span>
                  </div>
                </div>

                {/* 6-Tab Navigation Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {workspaceTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkspaceTab(tab.id)}
                      className={`px-3.5 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        workspaceTab === tab.id
                          ? 'bg-[#0F2942] dark:bg-blue-600 text-white border-[#0F2942] dark:border-blue-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tab.label[lang]}
                    </button>
                  ))}
                </div>

                {/* Active Tab Content */}
                {workspaceTab === 1 && (
                  <Tab1Snapshot
                    dbState={dbState}
                    selectedPatient={selectedPatient}
                    selectedEncounter={selectedEncounter}
                    snapshot={snapshot}
                    lang={lang}
                    onSelectPatient={handleSelectPatient}
                    onSelectEncounter={setSelectedEncounterId}
                    onCreateEncounter={handleCreateEncounter}
                    onPatientUpdated={refreshAll}
                  />
                )}

                {workspaceTab === 2 && (
                  <Tab2AmbientScribe
                    patient={selectedPatient}
                    encounter={selectedEncounter}
                    note={activeNote}
                    geminiConfigured={geminiConfigured}
                    assemblyAiConfigured={assemblyAiConfigured}
                    lang={lang}
                    onNoteUpdated={refreshAll}
                    onJumpToTab={(t) => setWorkspaceTab(t)}
                  />
                )}

                {workspaceTab === 3 && (
                  <Tab3PhysicalExam
                    encounter={selectedEncounter}
                    findings={activeExams}
                    lang={lang}
                    onUpdated={refreshAll}
                  />
                )}

                {workspaceTab === 4 && (
                  <Tab4Investigations
                    patient={selectedPatient}
                    encounter={selectedEncounter}
                    investigations={activeInvestigations}
                    geminiConfigured={geminiConfigured}
                    lang={lang}
                    onUpdated={refreshAll}
                  />
                )}

                {workspaceTab === 5 && (
                  <Tab5TreatmentCoPilot
                    patient={selectedPatient}
                    encounter={selectedEncounter}
                    allergies={activeAllergies}
                    medications={activeMedications}
                    geminiConfigured={geminiConfigured}
                    lang={lang}
                    onUpdated={refreshAll}
                  />
                )}

                {workspaceTab === 6 && (
                  <Tab6ReviewDispatch
                    patient={selectedPatient}
                    encounter={selectedEncounter}
                    note={activeNote}
                    exams={activeExams}
                    investigations={activeInvestigations}
                    medications={activeMedications}
                    dischargeDoc={activeDischarge}
                    googleFormPrefilledUrl={dbState.clinicSettings?.googleFormPrefilledUrl || ''}
                    lang={lang}
                    onFinalized={refreshAll}
                    onOpenPatientPortalDischarge={() => {
                      setPortalActiveMrn(selectedPatient.mrn);
                      setPatientPortalInitialSection('discharge');
                      setPortalMode('patient');
                    }}
                  />
                )}
              </div>
            )}
          </main>
        </div>
      )}

      {/* QR Code / Patient Portal Access Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {lang === 'ar'
                  ? 'دخول المريض عبر رمز QR أو الرابط'
                  : 'Patient Companion Portal Access'}
              </h3>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col items-center">
              {/* Crisp SVG QR Code visual */}
              <svg viewBox="0 0 100 100" className="w-36 h-36 text-slate-900">
                <rect x="6" y="6" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="4" />
                <rect x="13" y="13" width="10" height="10" fill="currentColor" />
                <rect x="70" y="6" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="4" />
                <rect x="77" y="13" width="10" height="10" fill="currentColor" />
                <rect x="6" y="70" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="4" />
                <rect x="13" y="77" width="10" height="10" fill="currentColor" />
                <path
                  d="M38 10h8v8h-8zM52 10h8v12h-8zM38 26h14v8H38zM10 40h12v8H10zM30 40h16v12H30zM54 38h10v16H54zM72 40h18v8H72zM40 60h12v10H40zM60 62h12v12H60zM78 58h12v14H78zM42 78h14v12H42zM64 80h10v10H64zM80 78h12v12H80z"
                  fill="currentColor"
                />
              </svg>
              <span className="text-[11px] font-mono text-slate-500 mt-2">
                {selectedPatient
                  ? `${selectedPatient.mrn} (${lang === 'ar' ? selectedPatient.fullNameAr : selectedPatient.fullName})`
                  : lang === 'ar'
                  ? 'افتح بوابة المريض لتسجيل حالة أو تحميل مثال تجريبي'
                  : 'Open Patient Portal to register or load an example'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowQrModal(false);
                setPatientPortalInitialSection('welcome');
                setPortalMode('patient');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              {lang === 'ar'
                ? 'فتح بوابة المريض الآن'
                : 'Open Patient Companion Portal'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
