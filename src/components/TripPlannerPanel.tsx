/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  ArrowRightLeft, 
  Clock, 
  MapPin, 
  CheckCircle2, 
  Sliders,
  BookmarkCheck,
  Compass,
  ArrowRight
} from 'lucide-react';
import { CORRIDOR_STATIONS } from '../services/commuteAnalyzer';
import { CommuteModeFilter, ScheduleRow } from '../types/commute';
import { computeJourneyDirection } from '../utils/direction';

interface TripPlannerPanelProps {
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
  schedules: ScheduleRow[];
  selectedTrip: ScheduleRow | null;
  onSelectTrip: (trip: ScheduleRow) => void;
  onLockPlan: () => void;
}

export const TripPlannerPanel: React.FC<TripPlannerPanelProps> = ({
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
  schedules,
  selectedTrip,
  onSelectTrip,
  onLockPlan,
}) => {
  const [plannerStep, setPlannerStep] = useState<number>(1);
  const [savedTrips, setSavedTrips] = useState<Array<{ label: string; origin: string; dest: string; time: string; mode: CommuteModeFilter }>>([
    { label: 'Sunday Mega-Block Test', origin: 'Bhandup', dest: 'CSMT', time: '12:30 PM', mode: 'All' },
    { label: 'Morning Rush Peak', origin: 'Bhandup', dest: 'CSMT', time: '08:45 AM', mode: 'Train' },
    { label: 'BEST Feeder Commute', origin: 'Bhandup Station (W)', dest: 'Powai IIT Main Gate', time: '09:00 AM', mode: 'BEST' },
  ]);

  // Convert time string "12:30 PM" to slider minutes (05:00 AM = 300, 11:30 PM = 1410)
  const timeToSliderVal = (tStr: string): number => {
    const clean = tStr.trim().toUpperCase();
    const isPM = clean.includes('PM');
    const isAM = clean.includes('AM');
    const timeOnly = clean.replace(/AM|PM/g, '').trim();
    const parts = timeOnly.split(':');
    if (parts.length < 2) return 750;
    let h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;
    return h * 60 + m;
  };

  const sliderValToTime = (val: number): string => {
    const h24 = Math.floor(val / 60);
    const m = val % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
  };

  const currentSliderMin = timeToSliderVal(travelTime);
  const journeyDirection = computeJourneyDirection(origin, destination);
  const stationOptions = [...new Set(Object.values(CORRIDOR_STATIONS).flat())];
  const detectNearestStation = () => {
    if (!navigator.geolocation) { window.alert('Location detection is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const known: Record<string, [number, number]> = { CSMT:[18.9398,72.8355], Byculla:[18.9766,72.8330], Dadar:[19.0180,72.8438], Matunga:[19.0274,72.8501], Sion:[19.0390,72.8619], Kurla:[19.0651,72.8791], Ghatkopar:[19.0865,72.9081], Vikhroli:[19.1112,72.9280], Kanjurmarg:[19.1290,72.9285], Bhandup:[19.1438,72.9370], Mulund:[19.1726,72.9565], Thane:[19.1860,72.9750], Churchgate:[18.9322,72.8264], Bandra:[19.0544,72.8402], Andheri:[19.1197,72.8464], Borivali:[19.2290,72.8570], Vashi:[19.0771,72.9986], Panvel:[18.9894,73.1175] };
      const nearest = Object.entries(known).map(([name,[lat,lon]]) => ({ name, d: (lat-coords.latitude)**2 + (lon-coords.longitude)**2 })).sort((a,b) => a.d-b.d)[0];
      if (nearest) setOrigin(nearest.name);
    }, () => window.alert('Could not read your location. Check browser location permission.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  const handleSliderChange = (val: number) => {
    setTravelTime(sliderValToTime(val));
  };

  const adjustMinutes = (delta: number) => {
    const newMins = Math.max(300, Math.min(1410, currentSliderMin + delta));
    setTravelTime(sliderValToTime(newMins));
  };

  // Exact active window calculation
  const baseMins = currentSliderMin;
  const startWindowMins = Math.max(300, baseMins - bufferMinutes);
  const endWindowMins = Math.min(1410, baseMins + bufferMinutes);
  const exactWindowText = `${sliderValToTime(startWindowMins)} – ${sliderValToTime(endWindowMins)}`;

  const handleSaveCurrentTrip = () => {
    const newTrip = { label: `${origin} → ${destination}`, origin, dest: destination, time: travelTime, mode: modeFilter };
    if (!savedTrips.some(s => s.origin === origin && s.dest === destination && s.time === travelTime)) {
      setSavedTrips([newTrip, ...savedTrips.slice(0, 3)]);
    }
  };

  return (
    <div className="bg-white backdrop-blur-md rounded-3xl p-6 border border-[#E2E8F0] shadow-xl space-y-6">
      
      {/* Saved / Recent Planned Trips Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-700">
          <BookmarkCheck className="w-4 h-4 text-[#2563EB]" />
          <span>Saved Planned Trips:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {savedTrips.map((st, idx) => (
            <button
              key={idx}
              onClick={() => {
                setOrigin(st.origin);
                setDestination(st.dest);
                setTravelTime(st.time);
                setModeFilter(st.mode);
              }}
              className="text-[11px] px-3 py-1 rounded-xl bg-white hover:bg-sky-50 text-slate-700 font-semibold border shadow-xs transition-all flex items-center space-x-1"
            >
              <span>{st.label} ({st.time})</span>
            </button>
          ))}
          <button
            onClick={handleSaveCurrentTrip}
            className="text-[11px] px-3 py-1 rounded-xl bg-[#2563EB] text-white font-bold shadow-xs hover:bg-blue-700 transition-all"
          >
            + Save Current
          </button>
        </div>
      </div>

      {/* Step-by-Step Trip Builder Progress Bar */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-bold">
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 1 ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600'}`}>1</span>
            <span className={plannerStep === 1 ? 'text-slate-900' : 'text-slate-400'}>Where & When</span>
          </div>
          <span className="text-slate-300">---</span>
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 2 ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600'}`}>2</span>
            <span className={plannerStep === 2 ? 'text-slate-900' : 'text-slate-400'}>Choose Your Ride</span>
          </div>
          <span className="text-slate-300">---</span>
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 3 ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600'}`}>3</span>
            <span className={plannerStep === 3 ? 'text-slate-900' : 'text-slate-400'}>Adjust & Lock Plan</span>
          </div>
        </div>

        {/* STEP 1 — Where & When */}
        {plannerStep === 1 && (
          <div className="space-y-4 animate-fadeIn pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr,auto,1fr] gap-2 items-center">
              <div>
                <label htmlFor="trip-origin" className="block text-xs font-semibold text-slate-600 mb-1">Origin Station</label>
                <select
                  id="trip-origin"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none"
                >
                  {stationOptions.map(st => <option key={st} value={st}>{st}</option>)}
                </select>
                <button type="button" onClick={detectNearestStation} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800"><MapPin className="h-3.5 w-3.5"/>Detect Nearest Station</button>
              </div>

              <div className="flex justify-center pt-5">
                <button
                  type="button"
                  onClick={onSwapStations}
                  aria-label="Swap origin and destination stations (Alt+S)"
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-sky-100 text-slate-600 border"
                  title="Swap origin and destination stations"
                >
                  <ArrowRightLeft className="w-4 h-4 sm:rotate-90" />
                </button>
              </div>

              <div>
                <label htmlFor="trip-destination" className="block text-xs font-semibold text-slate-600 mb-1">Destination Station</label>
                <select
                  id="trip-destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none"
                >
                  {stationOptions.map(st => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
            </div>

            {/* Derived Journey Direction Indicator */}
            <div
              data-testid="journey-direction-badge"
              className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200/80 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
                <Compass className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                <span>Direction:</span>
                <strong className="font-extrabold">{journeyDirection.label}</strong>
              </span>
              {journeyDirection.corridor && (
                <span className="text-[11px] font-bold text-indigo-700 bg-white px-2 py-0.5 rounded-lg border border-indigo-200">
                  {journeyDirection.corridor}
                </span>
              )}
            </div>

            {/* Mode & Time Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transit Mode</label>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as CommuteModeFilter)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="All">All Transit (Train + BEST)</option>
                  <option value="Train">Suburban Local Only</option>
                  <option value="BEST">BEST Bus Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Buffer Window</label>
                <select
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800"
                >
                  <option value={15}>±15 mins</option>
                  <option value={30}>±30 mins</option>
                  <option value={60}>±60 mins</option>
                </select>
              </div>
            </div>

            {/* Interactive Time Controls (Slider across day, Step buttons, Presets) */}
            <div className="p-4 rounded-2xl bg-slate-50 border space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span className="flex items-center space-x-1.5"><Clock className="w-4 h-4 text-[#2563EB]" /><span>Departure Time: {travelTime}</span></span>
                <span className="text-slate-500 font-mono text-[11px]">Active Window: {exactWindowText}</span>
              </div>

              <input
                type="range"
                min="300"
                max="1410"
                step="5"
                value={currentSliderMin}
                onChange={(e) => handleSliderChange(Number(e.target.value))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center space-x-1">
                  <button onClick={() => adjustMinutes(-30)} className="px-2 py-1 bg-white border rounded text-[11px] font-bold text-slate-700 hover:bg-slate-100">-30m</button>
                  <button onClick={() => adjustMinutes(-15)} className="px-2 py-1 bg-white border rounded text-[11px] font-bold text-slate-700 hover:bg-slate-100">-15m</button>
                  <button onClick={() => adjustMinutes(15)} className="px-2 py-1 bg-white border rounded text-[11px] font-bold text-slate-700 hover:bg-slate-100">+15m</button>
                  <button onClick={() => adjustMinutes(30)} className="px-2 py-1 bg-white border rounded text-[11px] font-bold text-slate-700 hover:bg-slate-100">+30m</button>
                </div>

                <div className="flex items-center space-x-1">
                  <button onClick={() => setTravelTime('08:45 AM')} className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] font-bold">08:45 AM Rush</button>
                  <button onClick={() => setTravelTime('12:30 PM')} className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] font-bold">12:30 PM Sunday</button>
                  <button onClick={() => setTravelTime('06:15 PM')} className="px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] font-bold">06:15 PM Peak</button>
                </div>
              </div>
            </div>

            <button
              onClick={() => setPlannerStep(2)}
              className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-2"
            >
              <span>Next: Choose Your Ride</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2 — Choose Your Ride (Selectable Cards/Rows) */}
        {plannerStep === 2 && (
          <div className="space-y-4 animate-fadeIn pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Select candidate departure for {travelTime}:</span>
              <button onClick={() => setPlannerStep(1)} className="text-xs text-[#2563EB] font-bold hover:underline">← Back to Where & When</button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {schedules.map((sch) => {
                const isSelected = selectedTrip?.id === sch.id;
                return (
                  <div
                    key={sch.id}
                    onClick={() => { onSelectTrip(sch); setTravelTime(sch.adjustedDeparture); }}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                      isSelected 
                        ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-400/40 shadow-sm' 
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs text-slate-900">{sch.lineOrRoute}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          sch.status === 'Available' ? 'bg-emerald-100 text-emerald-800' :
                          sch.status === 'Cancelled' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {sch.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{sch.statusNote}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-black text-slate-900 block">{sch.adjustedDeparture}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{sch.platformOrFrequency}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => { if (selectedTrip) setTravelTime(selectedTrip.adjustedDeparture); setPlannerStep(3); onLockPlan(); }}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Lock Trip Plan & View Diff Simulator</span>
            </button>
          </div>
        )}

        {/* STEP 3 — Adjust & Lock Plan */}
        {plannerStep === 3 && (
          <div className="space-y-4 animate-fadeIn pt-2 text-center py-6">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-base font-black text-slate-900">Trip Plan Locked Successfully!</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Your active trip (<strong className="text-slate-900">{origin} → {destination} at {travelTime}</strong>) has been synchronized across the Interactive Map, Live Schedules, and Disruption Diff Simulator.
            </p>

            <div className="pt-4 flex items-center justify-center space-x-3">
              <button
                onClick={() => setPlannerStep(1)}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Edit Trip Parameters
              </button>
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
