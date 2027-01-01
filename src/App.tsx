/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { getInitialRouteState, useRouteQuerySync } from './hooks/useRouteQuerySync';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { 
  analyzeCommute, 
  testBackendConnection,
  SUNDAY_MEGA_BLOCK_PACK 
} from './services/commuteAnalyzer';
import { AnalysisResult, CommuteModeFilter, ScheduleRow, TimeShiftOption, WeatherMode } from './types/commute';
import { Navbar } from './components/Navbar';
import { HealthBanner } from './components/HealthBanner';
import { useHealthCheck } from './hooks/useHealthCheck';
import { SLIDER_DEBOUNCE_MS, TEXT_DEBOUNCE_MS, useDebounce } from './hooks/useDebounce';
import { copyTextToClipboard } from './utils/clipboard';
import { formatDebugSnapshotJson } from './utils/debugSnapshot';
import { workspaceShortcut } from './utils/workspaceAccessibility';
import { routeStatus } from './utils/routeStatus';
import { areSameStation } from './utils/stationSelect';
import { OverviewWorkbench } from './components/OverviewWorkbench';
import { ErrorBoundary } from './components/ErrorBoundary';
import { I18nProvider, useI18n } from './i18n/I18nContext';

// Secondary tabs load on first visit; the Route Workbench stays in the main bundle.
const TransitMapView = lazy(() => import('./components/TransitMapView').then((m) => ({ default: m.TransitMapView })));
const SchedulesView = lazy(() => import('./components/SchedulesView').then((m) => ({ default: m.SchedulesView })));
const DiffSimulatorView = lazy(() => import('./components/DiffSimulatorView').then((m) => ({ default: m.DiffSimulatorView })));
const StatusPingView = lazy(() => import('./components/StatusPingView').then((m) => ({ default: m.StatusPingView })));

export default function App() {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
}

function AppShell() {
  const { t } = useI18n();
  const [activeView, setActiveView] = useState<number>(1);
  const [debugCopied, setDebugCopied] = useState(false);

  const [initialRoute] = useState(getInitialRouteState);
  const [origin, setOrigin] = useState(initialRoute.origin);
  const [destination, setDestination] = useState(initialRoute.destination);
  const [announcement, setAnnouncement] = useState('');
  const [travelTime, setTravelTime] = useState(initialRoute.travelTime);
  useRouteQuerySync(origin, destination, travelTime);
  useDocumentMeta(origin, destination, travelTime);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('normal');
  const latestRequest = useRef(0);
  const shouldScrollResultsRef = useRef(false);
  const [resultsFocusTrigger, setResultsFocusTrigger] = useState(0);
  const [bufferMinutes, setBufferMinutes] = useState<number>(30);
  const [modeFilter, setModeFilter] = useState<CommuteModeFilter>('All');
  const [rawAdvisoriesText, setRawAdvisoriesText] = useState(SUNDAY_MEGA_BLOCK_PACK);

  const [useBackend, setUseBackend] = useState(false);
  const [backendBaseUrl, setBackendBaseUrl] = useState('');
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'checking' | 'connected' | 'offline'>('idle');
  const health = useHealthCheck({ baseUrl: useBackend ? backendBaseUrl : '', enabled: true });

  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  // Keep tooltip schedule/advisory information tied to the request that produced it.
  const analysisScope = JSON.stringify([origin, destination, travelTime, bufferMinutes, modeFilter, rawAdvisoriesText, weatherMode, useBackend, backendBaseUrl]);
  const analysisScopeRef = useRef<string | null>(null);
  const currentMapAnalysis = analysisScopeRef.current === analysisScope ? analysisResult : null;
  const [isLoading, setIsLoading] = useState(false);
  const activeRequestRef = useRef<AbortController | null>(null);

  const debouncedOrigin = useDebounce(origin, TEXT_DEBOUNCE_MS);
  const debouncedDestination = useDebounce(destination, TEXT_DEBOUNCE_MS);
  const debouncedTravelTime = useDebounce(travelTime, TEXT_DEBOUNCE_MS);
  const debouncedBufferMinutes = useDebounce(bufferMinutes, SLIDER_DEBOUNCE_MS);
  const debouncedAdvisoriesText = useDebounce(rawAdvisoriesText, TEXT_DEBOUNCE_MS);
  const [selectedTimeShift, setSelectedTimeShift] = useState<TimeShiftOption | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<ScheduleRow | null>(null);
  const [plannerStepRequest, setPlannerStepRequest] = useState<{ step: number; nonce: number } | null>(null);
  const plannerStepNonceRef = useRef(0);

  const handleSwapStations = () => {
    setOrigin(destination);
    setDestination(origin);
    setAnnouncement(t('app.announcements.stationsSwapped', { origin: destination, destination: origin }));
  };

  useEffect(() => {
    const onWorkspaceKeyDown = (event: KeyboardEvent) => {
      const action = workspaceShortcut(event);
      if (!action) return;
      event.preventDefault();
      if (action.type === 'view') {
        setActiveView(action.view);
        document.getElementById(`workspace-tab-${action.view}`)?.focus();
      } else {
        handleSwapStations();
      }
    };
    window.addEventListener('keydown', onWorkspaceKeyDown);
    return () => window.removeEventListener('keydown', onWorkspaceKeyDown);
  }, [origin, destination]);

  const messageTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(messageTimer.current), []);

  const announce = (message: string, explicit = false) => {
    window.clearTimeout(messageTimer.current);
    // A deliberate repeat should be heard again. Automatic updates can settle first.
    if (explicit) setAnnouncement('');
    messageTimer.current = window.setTimeout(() => setAnnouncement(message), explicit ? 80 : 400);
  };

  const handleAnalyze = async (focusResults = false) => {
    window.clearTimeout(messageTimer.current);
    if (areSameStation(origin, destination)) {
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
      setIsLoading(false);
      return;
    }
    if (focusResults) shouldScrollResultsRef.current = true;
    activeRequestRef.current?.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    const request = ++latestRequest.current;
    setIsLoading(true);
    try {
      const res = await analyzeCommute({
        origin,
        destination,
        travelTime,
        bufferMinutes,
        modeFilter,
        advisoriesText: rawAdvisoriesText,
        tone: 'casual',
        useBackend,
        backendBaseUrl,
        signal: controller.signal,
        weatherMode,
      });
      if (controller.signal.aborted || request !== latestRequest.current) return;
      analysisScopeRef.current = analysisScope;
      setAnalysisResult(res);
      announce(routeStatus(res), shouldScrollResultsRef.current);
      if (shouldScrollResultsRef.current) {
        shouldScrollResultsRef.current = false;
        setResultsFocusTrigger((n) => n + 1);
      }
      if (res.timeShifts.length > 0) {
        const best = res.timeShifts.find(t => t.isBestWindow) || res.timeShifts[0];
        setSelectedTimeShift(best);
      }
      if (res.schedules.length > 0 && !selectedTrip) {
        setSelectedTrip(res.schedules[0]);
      }
    } catch (err) {
      if (controller.signal.aborted || request !== latestRequest.current) return;
      shouldScrollResultsRef.current = false;
      announce(t('app.announcements.analysisFailed'), true);
      console.error(err);
    } finally {
      if (activeRequestRef.current === controller) {
        activeRequestRef.current = null;
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    handleAnalyze();
    return () => {
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
    };
  }, [
    modeFilter,
    debouncedOrigin,
    debouncedDestination,
    debouncedTravelTime,
    debouncedBufferMinutes,
    debouncedAdvisoriesText,
    weatherMode,
  ]);

  const handleTestConnection = async () => {
    setConnectionStatus('checking');
    const ok = useBackend
      ? await health.retry()
      : await testBackendConnection(backendBaseUrl);
    setConnectionStatus(ok ? 'connected' : 'offline');
  };

  const handleUseBestTimeShiftInPing = () => {
    if (!selectedTimeShift) return;
    setTravelTime(selectedTimeShift.departureTime);
    handleAnalyze();
    setActiveView(5);
  };

  const handleSelectScheduleFromView = (row: ScheduleRow) => {
    setSelectedTrip(row);
    setTravelTime(row.adjustedDeparture);
    plannerStepNonceRef.current += 1;
    setPlannerStepRequest({ step: 3, nonce: plannerStepNonceRef.current });
    setActiveView(1);
  };

  const handleResetPlanner = () => {
    setOrigin('Bhandup');
    setDestination('CSMT');
    setTravelTime('12:30 PM');
    setBufferMinutes(30);
    setModeFilter('All');
    setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK);
    setWeatherMode('normal');
    setSelectedTimeShift(null);
    setSelectedTrip(null);
    setPlannerStepRequest(null);
    setActiveView(1);
    setAnnouncement(t('app.announcements.plannerReset'));
  };

  const localizedTabSkeleton = (
    <div role="status" className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md p-8 space-y-4 motion-safe:animate-pulse">
      <span className="sr-only">{t('app.loadingView')}</span>
      <div className="h-6 w-1/3 rounded-xl bg-white/10" />
      <div className="h-64 rounded-2xl bg-white/10" />
    </div>
  );

  return (
      <div className="min-h-screen bg-[#0b0f19] text-slate-100 antialiased font-sans pb-24 selection:bg-indigo-500 selection:text-white print:min-h-0 print:bg-white print:text-slate-900 print:pb-0">
        {/* Top Navigation Ribbon */}
        <div className="print:hidden">
          <Navbar
            activeView={activeView}
            setActiveView={setActiveView}
            analysisResult={analysisResult}
            origin={origin}
            destination={destination}
            travelTime={travelTime}
            weatherMode={weatherMode}
            onOpenSettings={() => setShowApiSettings(true)}
          />

          <HealthBanner
            issueKind={health.issueKind}
            isRetrying={health.isRetrying}
            lastError={health.lastError}
            lastIngestIST={health.lastIngestIST}
            onRetry={() => {
              void health.retry();
            }}
          />
        </div>

        {/* API Settings Modal */}
        {showApiSettings && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 print:hidden">
            <div className="bg-[#111827] text-slate-100 p-6 rounded-3xl max-w-md w-full border border-slate-800 shadow-2xl space-y-4">
              <h3 className="text-base font-bold text-white">{t('app.apiSettings.title')}</h3>
              <p className="text-xs text-slate-400">{t('app.apiSettings.description')}</p>
              
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">{t('app.apiSettings.urlLabel')}</label>
                <input
                  type="text"
                  value={backendBaseUrl}
                  onChange={(e) => setBackendBaseUrl(e.target.value)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={useBackend}
                  onChange={(e) => setUseBackend(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-700 text-indigo-600 w-4 h-4"
                />
                <span className="text-xs text-slate-300">{t('app.apiSettings.enableLabel')}</span>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  onClick={handleTestConnection}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md"
                >
                  {t('app.apiSettings.testConnection', { status: t(`app.apiSettings.status.${connectionStatus}`) })}
                </button>
                <button
                  onClick={() => setShowApiSettings(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold"
                >
                  {t('app.apiSettings.close')}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="sr-only print:hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

        {/* Main View Container */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 print:max-w-none print:mx-0 print:px-0 print:pt-0">
          <ErrorBoundary resetKey={activeView} onReset={handleResetPlanner}>
          <Suspense fallback={localizedTabSkeleton}>
          <section id="workspace-panel-1" role="tabpanel" aria-labelledby="workspace-tab-1" tabIndex={0} hidden={activeView !== 1}>
          {activeView === 1 && (
            <OverviewWorkbench
              origin={origin}
              setOrigin={setOrigin}
              destination={destination}
              setDestination={setDestination}
              onSwapStations={handleSwapStations}
              travelTime={travelTime}
              setTravelTime={setTravelTime}
              bufferMinutes={bufferMinutes}
              setBufferMinutes={setBufferMinutes}
              modeFilter={modeFilter}
              setModeFilter={setModeFilter}
              rawAdvisoriesText={rawAdvisoriesText}
              setRawAdvisoriesText={setRawAdvisoriesText}
              analysisResult={analysisResult}
              isLoading={isLoading}
              onAnalyze={() => handleAnalyze(true)}
              resultsFocusTrigger={resultsFocusTrigger}
              weatherMode={weatherMode}
              setWeatherMode={setWeatherMode}
              onJumpView={(v) => setActiveView(v)}
              selectedTrip={selectedTrip}
              onSelectTrip={(trip) => { setSelectedTrip(trip); setTravelTime(trip.adjustedDeparture); }}
              requestedStep={plannerStepRequest}
              onStepRequestHandled={() => setPlannerStepRequest(null)}
            />
          )}
          </section>

          <section id="workspace-panel-2" role="tabpanel" aria-labelledby="workspace-tab-2" tabIndex={0} hidden={activeView !== 2}>
          {activeView === 2 && (
            <TransitMapView
              origin={origin}
              setOrigin={setOrigin}
              destination={destination}
              setDestination={setDestination}
              mapAlerts={currentMapAnalysis?.mapAlerts || []}
              timeShifts={currentMapAnalysis?.timeShifts || []}
              schedules={currentMapAnalysis?.schedules}
              referenceTime={travelTime}
              weatherMode={weatherMode}
            />
          )}
          </section>

          <section id="workspace-panel-3" role="tabpanel" aria-labelledby="workspace-tab-3" tabIndex={0} hidden={activeView !== 3}>
          {activeView === 3 && (
            <SchedulesView
              onFiltersReset={() => announce(t('app.announcements.scheduleFiltersCleared'), true)}
              schedules={analysisResult?.schedules || []}
              origin={origin}
              destination={destination}
              travelTime={travelTime}
              onSelectSchedule={handleSelectScheduleFromView}
            />
          )}
          </section>

          <section id="workspace-panel-4" role="tabpanel" aria-labelledby="workspace-tab-4" tabIndex={0} hidden={activeView !== 4}>
          {activeView === 4 && analysisResult && (
            <DiffSimulatorView
              onFiltersReset={() => announce(t('app.announcements.disruptionFiltersReset'), true)}
              analysisResult={analysisResult}
              selectedTimeShift={selectedTimeShift}
              onSelectTimeShift={(shift) => setSelectedTimeShift(shift)}
              onUseBestTimeShiftInPing={handleUseBestTimeShiftInPing}
              origin={origin}
              destination={destination}
              departureTime={travelTime}
            />
          )}
          </section>

          <section id="workspace-panel-5" role="tabpanel" aria-labelledby="workspace-tab-5" tabIndex={0} hidden={activeView !== 5}>
          {activeView === 5 && analysisResult && (
            <StatusPingView
              analysisResult={analysisResult}
              origin={origin}
              destination={destination}
              travelTime={travelTime}
              selectedTimeShift={selectedTimeShift}
            />
          )}
          </section>
          </Suspense>
          </ErrorBoundary>
        </main>

        <footer className="max-w-[1440px] w-full mx-auto px-6 pb-6 flex items-center justify-end gap-3 text-xs text-slate-500 print:hidden">
          {debugCopied && (
            <span role="status" className="font-semibold text-emerald-700">
              {t('app.copied')}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              const json = formatDebugSnapshotJson({
                origin,
                destination,
                travelTime,
                bufferMinutes,
                modeFilter,
                weatherMode,
                rawAdvisoriesText,
                analysisResult,
                activeView,
              });
              void copyTextToClipboard(json).then((ok) => {
                if (ok) {
                  setDebugCopied(true);
                  setTimeout(() => setDebugCopied(false), 2000);
                }
              });
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('app.copyDebugState')}
          </button>
        </footer>
      </div>
  );
}
