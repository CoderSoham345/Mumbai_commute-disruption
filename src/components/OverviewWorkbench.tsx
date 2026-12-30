/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Sparkles,
  ArrowRight,
  BookmarkPlus,
  X
} from 'lucide-react';
import { SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../services/commuteAnalyzer';
import { loadAllPresets, saveCustomPreset, deleteCustomPreset, type CommutePreset } from '../data/presets';
import { AnalysisResult, CommuteModeFilter, ScheduleRow, WeatherMode } from '../types/commute';
import { getWaterloggingHubInfo } from '../services/waterloggingRisk';
import { TripPlannerPanel } from './TripPlannerPanel';
import { UndoToast } from './UndoToast';
import { useWorkbenchReset, type PlannerState } from '../hooks/useWorkbenchReset';

interface OverviewWorkbenchProps {
  origin: string;
  setOrigin: (s: string) => void;
  destination: string;
  setDestination: (s: string) => void;
  onSwapStations: () => void;
  travelTime: string;
  setTravelTime: (t: string) => void;
  bufferMinutes: number;
  setBufferMinutes: (b: number) => void;
  modeFilter: CommuteModeFilter;
  setModeFilter: (m: CommuteModeFilter) => void;
  rawAdvisoriesText: string;
  setRawAdvisoriesText: (t: string) => void;
  analysisResult: AnalysisResult | null;
  isLoading: boolean;
  onAnalyze: () => void;
  resultsFocusTrigger?: number;
  onJumpView: (viewId: number) => void;
  selectedTrip: ScheduleRow | null;
  onSelectTrip: (trip: ScheduleRow) => void;
  requestedStep?: { step: number; nonce: number } | null;
  onStepRequestHandled?: () => void;
  weatherMode: WeatherMode;
  setWeatherMode: (mode: WeatherMode) => void;
}

export const OverviewWorkbench: React.FC<OverviewWorkbenchProps> = ({
  origin,
  setOrigin,
  destination,
  setDestination,
  onSwapStations,
  travelTime,
  setTravelTime,
  bufferMinutes,
  setBufferMinutes,
  modeFilter,
  setModeFilter,
  rawAdvisoriesText,
  setRawAdvisoriesText,
  analysisResult,
  isLoading,
  onAnalyze,
  resultsFocusTrigger = 0,
  onJumpView,
  selectedTrip,
  onSelectTrip,
  requestedStep = null,
  onStepRequestHandled,
  weatherMode,
  setWeatherMode,
}) => {
  const originHub = getWaterloggingHubInfo(origin, weatherMode);
  const destinationHub = getWaterloggingHubInfo(destination, weatherMode);
  const affectedHubs = [originHub, destinationHub].filter((hub): hub is NonNullable<typeof hub> => Boolean(hub));
  const [presets, setPresets] = useState<CommutePreset[]>(() => loadAllPresets());
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const getPlannerState = useCallback(
    (): PlannerState => ({
      origin,
      destination,
      travelTime,
      bufferMinutes,
      modeFilter,
      weatherMode,
      rawAdvisoriesText,
    }),
    [origin, destination, travelTime, bufferMinutes, modeFilter, weatherMode, rawAdvisoriesText],
  );

  const applyPlannerState = useCallback(
    (next: PlannerState) => {
      setOrigin(next.origin);
      setDestination(next.destination);
      setTravelTime(next.travelTime);
      setBufferMinutes(next.bufferMinutes);
      setModeFilter(next.modeFilter);
      setWeatherMode(next.weatherMode);
      setRawAdvisoriesText(next.rawAdvisoriesText);
    },
    [setOrigin, setDestination, setTravelTime, setBufferMinutes, setModeFilter, setWeatherMode, setRawAdvisoriesText],
  );

  const { isUndoVisible, resetWorkbench, undoReset, dismissUndo } = useWorkbenchReset(
    getPlannerState,
    applyPlannerState,
  );

  const resultsCardRef = useRef<HTMLDivElement | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const lastHandledTriggerRef = useRef(resultsFocusTrigger);

  useEffect(() => {
    if (!resultsFocusTrigger || resultsFocusTrigger === lastHandledTriggerRef.current || !analysisResult) return;
    lastHandledTriggerRef.current = resultsFocusTrigger;
    resultsCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    resultsHeadingRef.current?.focus({ preventScroll: true });
  }, [resultsFocusTrigger, analysisResult]);

  const handleApplyPreset = (preset: CommutePreset) => {
    setOrigin(preset.origin);
    setDestination(preset.destination);
    setTravelTime(preset.travelTime);
    setBufferMinutes(preset.bufferMinutes);
    setModeFilter(preset.modeFilter);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    const updated = saveCustomPreset({
      label: newPresetName,
      origin,
      destination,
      travelTime,
      bufferMinutes,
      modeFilter,
    });
    setPresets(updated);
    setNewPresetName('');
    setIsSavingPreset(false);
  };

  const handleDeletePreset = (id: string) => {
    setPresets(deleteCustomPreset(id));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12">
      
      {/* COLUMN 1 & 2: Trip Planner & Time Selector Experience (col-span-8) */}
      <section className="lg:col-span-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="text-xs font-black text-slate-400 uppercase tracking-wider">TRIP PLANNER & TIME SELECTOR</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-indigo-300 border border-slate-700 transition-colors"
            >
              Sunday Mega-Block Test
            </button>
            <button
              type="button"
              onClick={() => { setRawAdvisoriesText(WEEKDAY_PEAK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors"
            >
              Morning Rush Peak
            </button>
            <button
              type="button"
              onClick={() => { setOrigin('Bhandup Station (W)'); setDestination('Powai IIT Main Gate'); setModeFilter('BEST'); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors"
            >
              BEST Feeder Commute
            </button>
            <button
              type="button"
              data-testid="reset-workbench"
              onClick={resetWorkbench}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Workbench</span>
            </button>
          </div>
        </div>

        <UndoToast visible={isUndoVisible} onUndo={undoReset} onDismiss={dismissUndo} />

        {/* Saved Trips Bar */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-2xl border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-300">
            <span>Saved Trips:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {presets.map(preset => (
              <div
                key={preset.id}
                className={`inline-flex items-center rounded-full border text-[11px] font-medium transition-colors ${
                  preset.isCustom
                    ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                    : 'bg-[#1f2937] border-slate-700 text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="px-2.5 py-1 hover:underline text-left"
                >
                  {preset.label}
                </button>
                {preset.isCustom && (
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset.id)}
                    aria-label={`Delete preset ${preset.label}`}
                    className="pr-2 pl-0.5 py-1 text-emerald-400 hover:text-rose-400 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
            {!isSavingPreset ? (
              <button
                type="button"
                onClick={() => setIsSavingPreset(true)}
                className="text-[11px] font-bold px-3 py-1 rounded-full bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/30 transition-colors flex items-center gap-1"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>+ Save Current</span>
              </button>
            ) : (
              <form onSubmit={handleSavePreset} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={e => setNewPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="text-xs px-2.5 py-1 rounded-lg border border-slate-700 bg-[#0b0f19] text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => { setIsSavingPreset(false); setNewPresetName(''); }}
                  className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>
        </div>

        <TripPlannerPanel
          origin={origin}
          setOrigin={setOrigin}
          destination={destination}
          setDestination={setDestination}
          onSwapStations={onSwapStations}
          travelTime={travelTime}
          setTravelTime={setTravelTime}
          bufferMinutes={bufferMinutes}
          setBufferMinutes={setBufferMinutes}
          modeFilter={modeFilter}
          setModeFilter={setModeFilter}
          schedules={analysisResult?.schedules || []}
          selectedTrip={selectedTrip}
          onSelectTrip={onSelectTrip}
          requestedStep={requestedStep}
          onStepRequestHandled={onStepRequestHandled}
          onLockPlan={() => onAnalyze()}
        />
      </section>

      {/* COLUMN 3: Intelligent Advisory Hub Sidebar (col-span-4) */}
      <section className="lg:col-span-4 space-y-6">
        <div className="text-xs font-black text-slate-400 uppercase tracking-wider mb-1">Intelligent Advisory Hub</div>

        {/* Mini Map Preview Card */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl border border-slate-800 p-4 shadow-xl overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-tr from-indigo-950/20 via-transparent to-purple-950/20 pointer-events-none" />
          <div className="relative h-44 rounded-2xl bg-[#0b0f19] border border-slate-800 flex items-center justify-center p-3 overflow-hidden shadow-inner">
            <svg viewBox="0 0 400 300" className="w-full h-full">
              <path d="M 80 260 Q 140 180 190 130 T 320 50" fill="none" stroke="#3b82f6" strokeWidth="4" strokeLinecap="round" />
              <path d="M 120 270 Q 170 190 220 140 T 350 70" fill="none" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
              <path d="M 150 280 Q 210 200 260 150 T 380 90" fill="none" stroke="#14b8a6" strokeWidth="3" strokeDasharray="4,4" />
              <circle cx="190" cy="130" r="6" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
              <circle cx="120" cy="220" r="5" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
              <circle cx="280" cy="90" r="5" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
              <text x="195" y="125" fill="#f8fafc" fontSize="10" fontWeight="bold">Kurla</text>
              <text x="125" y="215" fill="#f8fafc" fontSize="10" fontWeight="bold">Dadar</text>
              <text x="285" y="85" fill="#f8fafc" fontSize="10" fontWeight="bold">Thane</text>
            </svg>
          </div>
        </div>

        {/* Monsoon / Weather Mode Toggle */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl border border-slate-800 p-4 shadow-xl space-y-3">
          <div>
            <span className="block text-xs font-bold text-white">Monsoon / Weather Mode</span>
            <span id="rain-mode-help" className="block text-[11px] text-slate-400">
              {weatherMode === 'normal'
                ? 'Dry-weather defaults.'
                : weatherMode === 'light_rain'
                  ? 'Light Rain: reduced delay multipliers.'
                  : 'Heavy Rain / Waterlogging: full corridor delay multipliers.'}
            </span>
          </div>
          <div role="radiogroup" aria-label="Monsoon weather mode" aria-describedby="rain-mode-help" className="grid grid-cols-3 gap-1.5 bg-[#0b0f19] p-1 rounded-2xl border border-slate-800">
            {([
              { id: 'normal', label: 'Normal', sub: 'Dry-weather defaults' },
              { id: 'light_rain', label: 'Light Rain', sub: 'Dry-weather defaults' },
              { id: 'heavy_rain', label: 'Heavy Rain', sub: 'Heavy Rain / Waterlogging' },
            ] as const).map(option => {
              const active = weatherMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setWeatherMode(option.id)}
                  className={`px-2 py-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col justify-center ${
                    active ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
          {affectedHubs.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {affectedHubs.map(hub => (
                <span
                  key={hub.station}
                  title={hub.tooltip}
                  tabIndex={0}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-950/60 border border-amber-800 px-2.5 py-0.5 text-[10px] font-bold text-amber-300"
                >
                  <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>{hub.station}: Waterlogging Hub{hub.activeBufferMins > 0 ? ` (+${hub.activeBufferMins}m)` : ''}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Raw Advisory Input & Sample Packs */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-5 border border-slate-800 shadow-xl relative overflow-hidden space-y-3">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />

          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Raw Advisory Input & Sample Packs</h2>
              <p className="text-xs text-slate-400">Paste notices or load sample packs</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => { setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-indigo-300 border border-slate-700 transition-colors flex items-center space-x-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sunday Mega-Block Pack</span>
            </button>
            <button
              onClick={() => { setRawAdvisoriesText(WEEKDAY_PEAK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors"
            >
              Weekday Peak Delays
            </button>
            <button
              onClick={() => { setRawAdvisoriesText(`[Central Line] Monsoon waterlogging alert near Sion and Kurla. Trains running 15 mins late.`); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors"
            >
              Monsoon Waterlogging Alert
            </button>
          </div>

          <textarea
            rows={4}
            value={rawAdvisoriesText}
            onChange={(e) => setRawAdvisoriesText(e.target.value)}
            className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed shadow-inner"
          />

          <button
            onClick={onAnalyze}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:opacity-95 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center space-x-1.5"
          >
            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            <span>{isLoading ? 'Analyzing...' : 'Run Full Diff Analysis'}</span>
          </button>
        </div>

        {/* Real-Time Impact Summary Card */}
        {analysisResult && (
          <div
            ref={resultsCardRef}
            className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-5 border border-slate-800 shadow-xl relative overflow-hidden space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">Real-Time Impact Summary</h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              }`}>
                {analysisResult.verdict}
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-slate-300 font-mono">
              <p>Central Line Slow: {analysisResult.estimatedDelay}</p>
              <p>Central Line Fast: Diverted to Slow</p>
              <p className="text-indigo-300 font-semibold">Alternate Suggested: BEST Bus Feeder from {origin}</p>
            </div>

            <button
              onClick={() => onJumpView(4)}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-1"
            >
              <span>View Disruption Diff & Simulator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      </section>

    </div>
  );
};
