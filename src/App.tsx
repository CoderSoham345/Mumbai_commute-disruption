/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { getInitialRouteState, useRouteQuerySync } from './hooks/useRouteQuerySync';
import { 
  analyzeCommute, 
  testBackendConnection,
  SUNDAY_MEGA_BLOCK_PACK 
} from './services/commuteAnalyzer';
import { AnalysisResult, CommuteModeFilter, ScheduleRow, TimeShiftOption } from './types/commute';
import { Navbar } from './components/Navbar';
import { workspaceShortcut } from './utils/workspaceAccessibility';
import { OverviewWorkbench } from './components/OverviewWorkbench';
import { TransitMapView } from './components/TransitMapView';
import { SchedulesView } from './components/SchedulesView';
import { DiffSimulatorView } from './components/DiffSimulatorView';
import { StatusPingView } from './components/StatusPingView';

export default function App() {
  const [activeView, setActiveView] = useState<number>(1);

  const [initialRoute] = useState(getInitialRouteState);
  const [origin, setOrigin] = useState(initialRoute.origin);
  const [destination, setDestination] = useState(initialRoute.destination);
  const [announcement, setAnnouncement] = useState('');
  const [travelTime, setTravelTime] = useState(initialRoute.travelTime);
  useRouteQuerySync(origin, destination, travelTime);
  const [bufferMinutes, setBufferMinutes] = useState<number>(30);
  const [modeFilter, setModeFilter] = useState<CommuteModeFilter>('All');
  const [rawAdvisoriesText, setRawAdvisoriesText] = useState(SUNDAY_MEGA_BLOCK_PACK);

  const [useBackend, setUseBackend] = useState(true);
  const [backendBaseUrl, setBackendBaseUrl] = useState('');
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'checking' | 'connected' | 'offline'>('idle');

  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const activeRequestRef = useRef<AbortController | null>(null);
  const [selectedTimeShift, setSelectedTimeShift] = useState<TimeShiftOption | null>(null);
  const [selectedTrip, setSelectedTrip] = useState<ScheduleRow | null>(null);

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
        // Focus follows navigation for keyboard and screen-reader users.
        document.getElementById(`workspace-tab-${action.view}`)?.focus();
      } else {
        handleSwapStations();
      }
    };
    window.addEventListener('keydown', onWorkspaceKeyDown);
    return () => window.removeEventListener('keydown', onWorkspaceKeyDown);
  }, [origin, destination]);

  const handleAnalyze = async () => {
    activeRequestRef.current?.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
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
      });
      if (controller.signal.aborted) return;
      setAnalysisResult(res);
      if (res.timeShifts.length > 0) {
        const best = res.timeShifts.find(t => t.isBestWindow) || res.timeShifts[0];
        setSelectedTimeShift(best);
      }
      if (res.schedules.length > 0 && !selectedTrip) {
        setSelectedTrip(res.schedules[0]);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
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
  }, [modeFilter, origin, destination, travelTime, bufferMinutes, rawAdvisoriesText]);

  const handleTestConnection = async () => {
    setConnectionStatus('checking');
    const ok = await testBackendConnection(backendBaseUrl);
    setConnectionStatus(ok ? 'connected' : 'offline');
  };

  const handleUseBestTimeShiftInPing = () => {
    if (!selectedTimeShift) return;
    setTravelTime(selectedTimeShift.departureTime);
    handleAnalyze();
    setActiveView(5);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased font-sans pb-24">
      {/* Top Navigation Ribbon */}
      <Navbar
        activeView={activeView}
        setActiveView={setActiveView}
        analysisResult={analysisResult}
        origin={origin}
        destination={destination}
        travelTime={travelTime}
        onOpenSettings={() => setShowApiSettings(true)}
      />

      {/* API Settings Modal */}
      {showApiSettings && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 p-6 rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Configure Backend API</h3>
            <p className="text-xs text-slate-500">Connect to your FastAPI or Node backend endpoint for real-time diff analysis.</p>
            
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Backend URL:</label>
              <input
                type="text"
                value={backendBaseUrl}
                onChange={(e) => setBackendBaseUrl(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none"
              />
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={useBackend}
                onChange={(e) => setUseBackend(e.target.checked)}
                className="rounded text-blue-600 w-4 h-4"
              />
              <span className="text-xs text-slate-700">Enable Backend API Integration</span>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={handleTestConnection}
                className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
              >
                Test Connection ({connectionStatus})
              </button>
              <button
                onClick={() => setShowApiSettings(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

      {/* Main View Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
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
            onAnalyze={handleAnalyze}
            onJumpView={(v) => setActiveView(v)}
            selectedTrip={selectedTrip}
            onSelectTrip={(trip) => { setSelectedTrip(trip); setTravelTime(trip.adjustedDeparture); }}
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
          />
        )}
        </section>

        <section id="workspace-panel-3" role="tabpanel" aria-labelledby="workspace-tab-3" tabIndex={0} hidden={activeView !== 3}>
        {activeView === 3 && (
          <SchedulesView
            schedules={analysisResult?.schedules || []}
            origin={origin}
            destination={destination}
            travelTime={travelTime}
          />
        )}
        </section>

        <section id="workspace-panel-4" role="tabpanel" aria-labelledby="workspace-tab-4" tabIndex={0} hidden={activeView !== 4}>
        {activeView === 4 && analysisResult && (
          <DiffSimulatorView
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
      </main>
    </div>
  );
}


