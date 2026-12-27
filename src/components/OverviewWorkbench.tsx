/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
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
import { AnalysisResult, CommuteModeFilter, ScheduleRow } from '../types/commute';
import { TripPlannerPanel } from './TripPlannerPanel';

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
  onJumpView: (viewId: number) => void;
  selectedTrip: ScheduleRow | null;
  onSelectTrip: (trip: ScheduleRow) => void;
  rainMode: boolean;
  setRainMode: (enabled: boolean) => void;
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
  onJumpView,
  selectedTrip,
  onSelectTrip,
  rainMode,
  setRainMode,
}) => {
  const [presets, setPresets] = useState<CommutePreset[]>(() => loadAllPresets());
  const [toastMessage, setToastMessage] = useState<string | null>(null);  
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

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
  const result = deleteCustomPreset(id);

  setPresets(result.presets);
  setToastMessage(
    result.success
      ? 'Saved route deleted successfully.'
      : 'Unable to delete saved route. Please try again.'
  );
};
useEffect(() => {
  if (!toastMessage) return;

  const timeoutId = window.setTimeout(() => {
    setToastMessage(null);
  }, 3000);

  return () => window.clearTimeout(timeoutId);
}, [toastMessage]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12">
      
      {/* COLUMN 1 & 2: Trip Planner & Time Selector Experience (col-span-8) */}
      <section className="lg:col-span-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="text-xs font-black text-slate-700 uppercase tracking-wider">TRIP PLANNER & TIME SELECTOR</div>
          {!isSavingPreset ? (
            <button
              type="button"
              onClick={() => setIsSavingPreset(true)}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors flex items-center gap-1"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Current Route as Preset</span>
            </button>
          ) : (
            <form onSubmit={handleSavePreset} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newPresetName}
                onChange={e => setNewPresetName(e.target.value)}
                placeholder="Preset name (e.g. Office Morning)"
                className="text-xs px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
              >
                Cancel
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map(preset => (
            <div
              key={preset.id}
              className={`inline-flex items-center rounded-full border text-[11px] font-medium transition-colors ${
                preset.isCustom
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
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
                  className="pr-2 pl-0.5 py-1 text-emerald-600 hover:text-rose-600 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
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
          onLockPlan={() => onAnalyze()}
        />
      </section>

      {/* COLUMN 3: Raw Advisories & Quick Verdict (col-span-4) */}
      <section className="lg:col-span-4 space-y-6">
        <div className="text-xs font-black text-slate-700 uppercase tracking-wider mb-1">INTELLIGENT ADVISORY HUB</div>

        <button
          type="button"
          role="switch"
          aria-checked={rainMode}
          aria-describedby="rain-mode-help"
          onClick={() => setRainMode(!rainMode)}
          className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${rainMode ? 'bg-sky-50 border-sky-400' : 'bg-white border-[#E2E8F0]'}`}
        >
          <span>
            <span className="block text-xs font-bold text-slate-900">Monsoon / Rain Mode</span>
            <span id="rain-mode-help" className="block text-[11px] text-slate-600">
              {rainMode ? 'Estimated waterlogging risk is included.' : 'Add waterlogging hotspot risk to the analysis.'}
            </span>
          </span>
          <span aria-hidden="true" className={`text-[10px] font-black px-2 py-1 rounded-full ${rainMode ? 'bg-sky-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
            {rainMode ? 'ON' : 'OFF'}
          </span>
        </button>

        <div className="bg-white backdrop-blur-md rounded-3xl p-5 border border-[#E2E8F0] shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-500 to-purple-600" />

          <div className="flex items-center space-x-2.5 mb-3">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Raw Advisory Input</h2>
              <p className="text-xs text-slate-500">Paste notices or load sample packs</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <button
              onClick={() => { setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK); onAnalyze(); }}
              className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border transition-colors flex items-center space-x-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sunday Mega-Block Pack</span>
            </button>
            <button
              onClick={() => { setRawAdvisoriesText(WEEKDAY_PEAK_PACK); onAnalyze(); }}
              className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border transition-colors"
            >
              Weekday Peak Delays
            </button>
          </div>

          <textarea
            rows={5}
            value={rawAdvisoriesText}
            onChange={(e) => setRawAdvisoriesText(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-800 focus:outline-none mb-3 leading-relaxed shadow-inner"
          />

          <button
            onClick={onAnalyze}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7C3AED] hover:opacity-95 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-1.5"
          >
            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            <span>{isLoading ? 'Analyzing...' : 'Run Full Diff Analysis'}</span>
          </button>
        </div>

        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {analysisResult
            ? `Commute verdict: ${analysisResult.verdict}. ${analysisResult.matchedCount} matched disruptions.`
            : isLoading ? 'Checking disruptions for your route.' : ''}
        </p>

        {/* Quick Verdict Summary Card */}
        {analysisResult && (
          <div className={`bg-white backdrop-blur-md rounded-3xl p-5 border shadow-xl relative overflow-hidden ${
            analysisResult.verdict === 'REROUTE NEEDED' ? 'border-rose-200' :
            analysisResult.verdict === 'MINOR DELAY' ? 'border-amber-200' : 'border-emerald-200'
          }`}>
            <div className={`absolute top-0 left-0 right-0 h-1.5 ${
              analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-600' :
              analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-500' : 'bg-emerald-500'
            }`} />

            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-100 text-rose-600' :
                  analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'
                }`}>
                  {analysisResult.verdict === 'REROUTE NEEDED' ? <XCircle className="w-5 h-5" /> :
                   analysisResult.verdict === 'MINOR DELAY' ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">Verdict</span>
                  <h3 className={`text-sm font-black ${
                    analysisResult.verdict === 'REROUTE NEEDED' ? 'text-rose-700' :
                    analysisResult.verdict === 'MINOR DELAY' ? 'text-amber-700' : 'text-emerald-700'
                  }`}>
                    {analysisResult.verdict}
                  </h3>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">Delay</span>
                <p className="text-xs font-bold text-slate-900">{analysisResult.estimatedDelay}</p>
              </div>
            </div>

            <p className="text-xs font-medium text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl mb-3">
              {analysisResult.explanation}
            </p>

            {rainMode && analysisResult.monsoon && (
              <div role="status" className="text-xs text-sky-900 bg-sky-50 border border-sky-200 p-3 rounded-xl mb-3 space-y-1">
                <p className="font-bold">
                  Recommended departure: {analysisResult.timeShifts.find(shift => shift.isBestWindow)?.departureTime}
                </p>
                <ul>
                  {analysisResult.monsoon.hotspots.map(spot => (
                    <li key={spot.id}>{spot.name}: {spot.severity} risk</li>
                  ))}
                </ul>
                <p className="text-[10px]">Estimate from static hotspot data, not live rainfall or flood reports.</p>
              </div>
            )}

            <button
              onClick={() => onJumpView(3)}
              className="w-full py-2 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center space-x-1"
            >
              <span>View Affected Schedules</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      </section>
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-4 rounded-lg border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white shadow-xl"
        >
          <span>{toastMessage}</span>

          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="rounded px-2 py-1 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};