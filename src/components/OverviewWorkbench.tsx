/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../services/commuteAnalyzer';
import { AnalysisResult, CommuteModeFilter, ScheduleRow } from '../types/commute';
import { TripPlannerPanel } from './TripPlannerPanel';

interface OverviewWorkbenchProps {
  origin: string;
  setOrigin: (s: string) => void;
  destination: string;
  setDestination: (s: string) => void;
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
}

export const OverviewWorkbench: React.FC<OverviewWorkbenchProps> = ({
  origin,
  setOrigin,
  destination,
  setDestination,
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
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12">
      
      {/* COLUMN 1 & 2: Trip Planner & Time Selector Experience (col-span-8) */}
      <section className="lg:col-span-8 space-y-6">
        <div className="text-xs font-black text-slate-700 uppercase tracking-wider mb-1">TRIP PLANNER & TIME SELECTOR</div>
        <TripPlannerPanel
          origin={origin}
          setOrigin={setOrigin}
          destination={destination}
          setDestination={setDestination}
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

    </div>
  );
};
