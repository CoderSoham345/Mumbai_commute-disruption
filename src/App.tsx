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

// Secondary tabs load on first visit; the Route Workbench stays in the main bundle.
const TransitMapView = lazy(() => import('./components/TransitMapView').then((m) => ({ default: m.TransitMapView })));
const SchedulesView = lazy(() => import('./components/SchedulesView').then((m) => ({ default: m.SchedulesView })));
const DiffSimulatorView = lazy(() => import('./components/DiffSimulatorView').then((m) => ({ default: m.DiffSimulatorView })));
const StatusPingView = lazy(() => import('./components/StatusPingView').then((m) => ({ default: m.StatusPingView })));

const tabSkeleton = (
  <div role="status" className="rounded-xl border border-zinc-800 bg-[#121215] p-8 space-y-4 shadow-sm motion-safe:animate-pulse">
    <span className="sr-only">Loading view…</span>
    <div className="h-6 w-1/3 rounded-lg bg-[#1E1E24]" />
    <div className="h-64 rounded-lg bg-[#1A1A1F]" />
  </div>
);

export default function App() {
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
    setAnnouncement(`Stations swapped. Origin: ${destination}. Destination: ${origin}.`);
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
      announce('Route analysis failed. Please try again.', true);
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
    setAnnouncement('Planner reset to default Route Workbench.');
  };

  return (
      <div className={`min-h-screen antialiased font-sans pb-24 print:min-h-0 print:bg-white print:text-slate-900 print:pb-0 ${
        activeView === 1
          ? 'bg-white text-slate-900 selection:bg-[#3563E9] selection:text-white'
          : 'bg-[#09090B] text-zinc-100 selection:bg-zinc-200 selection:text-zinc-950'
      }`}>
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
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 print:hidden">
            <div className="bg-[#121215] text-zinc-100 p-6 rounded-xl max-w-md w-full border border-zinc-800 shadow-2xl space-y-4">
              <div className="border-b border-zinc-800 pb-3">
                <h3 className="text-base font-bold text-white">Backend API Configuration</h3>
                <p className="text-xs text-zinc-400 mt-1">Connect to a FastAPI or Node backend endpoint for live disruption ingestion (optional; local client analyzer remains active).</p>
              </div>
              
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-zinc-300">Endpoint Base URL</label>
                <input
                  type="text"
                  value={backendBaseUrl}
                  onChange={(e) => setBackendBaseUrl(e.target.value)}
                  placeholder="https://api.example.com"
                  className="w-full bg-[#1A1A1F] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400/30 focus:border-zinc-400"
                />
              </div>

              <label className="flex items-center space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useBackend}
                  onChange={(e) => setUseBackend(e.target.checked)}
                  className="rounded border-zinc-600 bg-[#1A1A1F] text-zinc-100 w-4 h-4"
                />
                <span className="text-xs font-medium text-zinc-300">Enable Optional Backend API Integration</span>
              </label>

              <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                <button
                  onClick={handleTestConnection}
                  className="px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Test Connection ({connectionStatus})
                </button>
                <button
                  onClick={() => setShowApiSettings(false)}
                  className="px-4 py-2 bg-[#1E1E24] hover:bg-[#27272F] text-zinc-200 border border-zinc-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="sr-only print:hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

        {/* Main View Container */}
        <main className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${activeView === 1 ? 'pt-2' : 'pt-8'} print:max-w-none print:mx-0 print:px-0 print:pt-0`}>
          <ErrorBoundary resetKey={activeView} onReset={handleResetPlanner}>
          <Suspense fallback={tabSkeleton}>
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
              mapAlerts={analysisResult?.mapAlerts || []}
              timeShifts={analysisResult?.timeShifts || []}
              weatherMode={weatherMode}
            />
          )}
          </section>

          <section id="workspace-panel-3" role="tabpanel" aria-labelledby="workspace-tab-3" tabIndex={0} hidden={activeView !== 3}>
          {activeView === 3 && (
            <SchedulesView
              onFiltersReset={() => announce('Schedule filters cleared.', true)}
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
              onFiltersReset={() => announce('Disruption filters reset.', true)}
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

        <footer className={`max-w-[1440px] w-full mx-auto px-6 pb-6 flex items-center justify-end gap-3 text-xs print:hidden ${
          activeView === 1 ? 'text-slate-500' : 'text-zinc-400'
        }`}>
          {debugCopied && (
            <span role="status" className={`font-semibold ${activeView === 1 ? 'text-emerald-700' : 'text-emerald-400'}`}>
              Copied!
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
            className={`rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer ${
              activeView === 1
                ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                : 'border border-zinc-800 bg-[#121215] text-zinc-300 hover:bg-[#1E1E24] hover:text-white'
            }`}
          >
            Copy Debug State
          </button>
        </footer>
      </div>
  );
}
