/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnalysisResult, TimeShiftOption } from '../types/commute';
import { BestFeederStatusPanel, ShareCalendarExport } from './SimulatorVerdictPanel';

interface DiffSimulatorViewProps {
  analysisResult: AnalysisResult;
  selectedTimeShift: TimeShiftOption | null;
  onSelectTimeShift: (shift: TimeShiftOption) => void;
  onUseBestTimeShiftInPing: () => void;
  origin: string;
  destination: string;
  departureTime: string;
}

export const DiffSimulatorView: React.FC<DiffSimulatorViewProps> = ({
  analysisResult,
  selectedTimeShift,
  onSelectTimeShift,
  origin,
  destination,
  departureTime,
}) => {
  const [sliderVal, setSliderVal] = useState(50);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12">
      
      {/* COLUMN 1: MATCHED DISRUPTION DIFF (col-span-4) */}
      <section className="lg:col-span-4 space-y-6">
        <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">MATCHED DISRUPTION DIFF</h3>

        <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl space-y-4">
          <div className="p-4 rounded-2xl bg-slate-50 border space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">Central Line (Bhandup → CSMT)</span>
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
            </div>
            <p className="text-xs text-rose-700 font-bold">Matunga-Mulund mega-block</p>
            <div className="p-2 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] flex items-center justify-between">
              <span>Bhandup</span>
              <span className="text-rose-400">--- X ---</span>
              <span>Dadar</span>
              <span>---</span>
              <span>CSMT</span>
            </div>
            <span className="text-[10px] text-slate-400 block pt-1">Parsed Times: 11:05 AM -- 3:55 PM</span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">BEST Bus (398 Ltd)</span>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            </div>
            <p className="text-xs text-amber-800 font-bold">JVLR diversion, JVlber Prartiod, Inega Matunga-Mulund mega-block.</p>
            <div className="p-2 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] flex items-center justify-between">
              <span>Bhandup</span>
              <span className="text-amber-400">--- X ---</span>
              <span>Dadar</span>
              <span>---</span>
              <span>CSMT</span>
            </div>
            <span className="text-[10px] text-slate-400 block pt-1">Parsed Times: 10:00 AM -- 4:00 PM</span>
          </div>
        </div>
      </section>

      {/* COLUMN 2: DEPARTURE TIME-SHIFT SIMULATOR (col-span-5) */}
      <section className="lg:col-span-5 space-y-6">
        <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">DEPARTURE TIME-SHIFT SIMULATOR</h3>

        <div className="bg-white/90 backdrop-blur-md rounded-3xl p-6 border border-slate-200/80 shadow-xl space-y-5">
          <div className="flex items-center justify-between bg-slate-100 p-3 rounded-2xl border">
            <span className="text-xs font-bold text-slate-800">12:30 PM</span>
            <input
              type="range"
              min="0"
              max="100"
              value={sliderVal}
              onChange={(e) => setSliderVal(Number(e.target.value))}
              className="w-48 accent-sky-600 cursor-pointer"
            />
            <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-1 rounded-lg border">+/- 30m</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {analysisResult.timeShifts.map((shift, idx) => {
              const isSelected = selectedTimeShift?.label === shift.label;
              return (
                <div
                  key={idx}
                  onClick={() => onSelectTimeShift(shift)}
                  className={`p-4 rounded-2xl border text-xs cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                    shift.isBestWindow 
                      ? 'bg-emerald-50/90 border-emerald-300 ring-2 ring-emerald-400/40 shadow-sm' 
                      : isSelected 
                      ? 'bg-sky-50 border-sky-300' 
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-slate-900">{shift.departureTime}</span>
                    {shift.isBestWindow && <span className="text-[9px] bg-emerald-600 text-white px-2 py-0.5 rounded font-black">BEST WINDOW</span>}
                  </div>
                  <span className={`font-bold text-xs ${shift.status === 'Avoids Block' ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {shift.status === 'Avoids Block' ? '✓ AVOID MEGA-BLOCK' : '✕ HITS MEGA-BLOCK'}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Arrive {shift.arrivalTime} ({shift.delayMins === 0 ? '+0m delay' : `+${shift.delayMins}m delay`})</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* COLUMN 3: SIDE-BY-SIDE REROUTE DIFF (col-span-3) */}
      <section className="lg:col-span-3 space-y-6">
        <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">SIDE-BY-SIDE REROUTE DIFF</h3>

        <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 border space-y-2 text-xs">
              <span className="font-bold text-slate-900 block">Current Route (Central Slow)</span>
              <p className="text-rose-600 font-bold text-[11px]">Blocked - X +15MFW</p>
              <p className="text-rose-700 font-bold text-[11px]">Blocked Delay +25m</p>
              <div className="w-full h-16 bg-rose-100 rounded-xl flex items-center justify-center font-mono text-xs text-rose-800 font-bold">
                Blocked
              </div>
              <span className="text-[10px] text-slate-400 block">Central Fast ... 70m • 70m (+25m delay)</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-2 text-xs">
              <span className="font-bold text-sky-950 block">Reroute Suggestion (Fast + BEST)</span>
              <p className="text-emerald-700 font-bold text-[11px]">Central Fast → Dadar</p>
              <div className="w-full h-16 bg-sky-100 rounded-xl flex items-center justify-center font-mono text-xs text-sky-900 font-bold">
                Central Fast
              </div>
              <span className="text-[10px] text-slate-500 block">Central Fast ... BEST 3rd Ltn -15m</span>
            </div>
          </div>
        </div>
      </section>

      <section className="lg:col-span-12">
        <BestFeederStatusPanel analysisResult={analysisResult} />
      </section>

      <section className="lg:col-span-12">
        <ShareCalendarExport analysisResult={analysisResult} origin={origin} destination={destination} selectedTimeShift={selectedTimeShift} departureTime={departureTime} />
      </section>

    </div>
  );
};
