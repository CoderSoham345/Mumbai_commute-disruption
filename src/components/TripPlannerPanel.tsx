/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Slider } from '@ark-ui/react/slider';
import {
  ArrowUpDown,
  Clock,
  MapPin,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  Copy,
  Check,
  Printer
} from 'lucide-react';
import { CORRIDOR_STATIONS } from '../services/commuteAnalyzer';
import { CommuteModeFilter, ScheduleRow } from '../types/commute';
import { StationSelect } from './StationSelect';
import { CorporateSelect } from './CorporateSelect';
import { areSameStation, SAME_STATION_ERROR } from '../utils/stationSelect';
import { CROWD_DISCLAIMER, estimateCrowdComfort, type CrowdLevel } from '../utils/crowdComfort';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import { formatCommuteBrief } from '../utils/commuteBrief';
import { suggestDepartureShift } from '../utils/shiftSuggestion';
import { SmartShiftCard } from './SmartShiftCard';

const CROWD_BADGE_CLASSES: Record<CrowdLevel, string> = {
  Low: 'bg-emerald-50 text-emerald-700',
  Moderate: 'bg-amber-50 text-amber-700',
  High: 'bg-rose-50 text-rose-700',
};

const QUICK_TIME_SLOTS = [
  { value: '08:45 AM', label: '08:45 AM (Rush)' },
  { value: '12:30 PM', label: '12:30 PM (Sunday)' },
  { value: '06:15 PM', label: '06:15 PM (Peak)' },
];

const TRANSIT_MODE_OPTIONS = [
  { value: 'All' as CommuteModeFilter, label: 'All Transit (Train + BEST)' },
  { value: 'Train' as CommuteModeFilter, label: 'Suburban Local Only' },
  { value: 'BEST' as CommuteModeFilter, label: 'BEST Bus Only' },
];

const BUFFER_WINDOW_OPTIONS = [
  { value: 15, label: '±15 mins' },
  { value: 30, label: '±30 mins' },
  { value: 60, label: '±60 mins' },
];

const SLIDER_HOUR_TICKS = [
  300, 360, 420, 480, 540, 600, 660, 720, 780, 840, 900, 960, 1020, 1080, 1140, 1200, 1260, 1320, 1380,
];

function formatTickLabel(mins: number): string {
  const h24 = Math.floor(mins / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = h24 >= 12 ? 'p' : 'a';
  return `${h12}${suffix}`;
}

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
  requestedStep?: { step: number; nonce: number } | null;
  onStepRequestHandled?: () => void;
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
  requestedStep = null,
  onStepRequestHandled,
  onLockPlan,
}) => {
  const [plannerStep, setPlannerStep] = useState<number>(1);
  const [stationValidationError, setStationValidationError] = useState<string | null>(null);
  const [copiedTripId, setCopiedTripId] = useState<string | null>(null);
  const [copyErrorTripId, setCopyErrorTripId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const lastHandledStepNonceRef = useRef<number | null>(null);
  const prevStepRef = useRef<number>(1);
  const slideDirection = plannerStep >= prevStepRef.current ? 1 : -1;

  useEffect(() => {
    prevStepRef.current = plannerStep;
  }, [plannerStep]);
  const chooseRideHeadingRef = useRef<HTMLSpanElement | null>(null);
  const pendingShiftRef = useRef<{ time: string; oldSchedules: ScheduleRow[] } | null>(null);

  useEffect(() => {
    if (!requestedStep || requestedStep.nonce === lastHandledStepNonceRef.current) return;
    lastHandledStepNonceRef.current = requestedStep.nonce;
    setPlannerStep(requestedStep.step);
    onStepRequestHandled?.();
  }, [requestedStep, onStepRequestHandled]);

  // After a Smart Shift, select the train at the new time once the recalculated schedules arrive.
  useEffect(() => {
    const pending = pendingShiftRef.current;
    if (!pending || schedules === pending.oldSchedules) return;
    if (pending.time !== travelTime) {
      pendingShiftRef.current = null;
      return;
    }
    const shiftedTrip = schedules.find((sch) => sch.mode === 'Train' && sch.adjustedDeparture === pending.time);
    if (!shiftedTrip) return;
    pendingShiftRef.current = null;
    onSelectTrip(shiftedTrip);
  }, [schedules, travelTime, onSelectTrip]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handleCopySummary = async (event: React.MouseEvent<HTMLButtonElement>, sch: ScheduleRow) => {
    event.stopPropagation();
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopyErrorTripId(null);

    const result = await copyTextToClipboard(formatCommuteBrief(sch, origin, destination));
    if (!isMountedRef.current) return;

    if (result.ok) {
      setCopyErrorTripId(null);
      setCopiedTripId(sch.id);
      copyTimerRef.current = window.setTimeout(() => {
        if (!isMountedRef.current) return;
        setCopiedTripId(null);
        copyTimerRef.current = null;
      }, 2000);
    } else {
      setCopiedTripId(null);
      setCopyErrorTripId(sch.id);
    }
  };
  const isSameStation = areSameStation(origin, destination);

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
  const isLateNight = currentSliderMin >= 1425 || currentSliderMin <= 30; // 23:45 to 00:30

  const stationOptions = [
  ...new Set([
    ...Object.values(CORRIDOR_STATIONS).flat(),
    'BKC',
    'Lokmanya Tilak Terminus',
  ]),
];
  const detectNearestStation = () => {
    if (!navigator.geolocation) { window.alert('Location detection is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const known: Record<string, [number, number]> = { CSMT:[18.9398,72.8355], Byculla:[18.9766,72.8330], Dadar:[19.0180,72.8438], Matunga:[19.0274,72.8501], Sion:[19.0390,72.8619], Kurla:[19.0651,72.8791], Ghatkopar:[19.0865,72.9081], Vikhroli:[19.1112,72.9280], Kanjurmarg:[19.1290,72.9285], Bhandup:[19.1438,72.9370], Mulund:[19.1726,72.9565], Thane:[19.1860,72.9750], Churchgate:[18.9322,72.8264], Bandra:[19.0544,72.8402], Andheri:[19.1197,72.8464], Borivali:[19.2290,72.8570], Vashi:[19.0771,72.9986], Panvel:[18.9894,73.1175] };
      const nearest = Object.entries(known).map(([name,[lat,lon]]) => ({ name, d: (lat-coords.latitude)**2 + (lon-coords.longitude)**2 })).sort((a,b) => a.d-b.d)[0];
      if (nearest) setOrigin(nearest.name);
    }, () => window.alert('Could not read your location. Check browser location permission.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  const handlePlannerSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (areSameStation(origin, destination)) {
      setStationValidationError(SAME_STATION_ERROR);
      return;
    }
    setStationValidationError(null);
    setPlannerStep(2);
  };

  const handleSliderChange = (val: number) => {
    setTravelTime(sliderValToTime(val));
  };

  const adjustMinutes = (delta: number) => {
    const newMins = Math.max(300, Math.min(1410, currentSliderMin + delta));
    setTravelTime(sliderValToTime(newMins));
  };

  const shiftSuggestion = modeFilter === 'BEST' ? null : suggestDepartureShift(travelTime, origin, destination);

  const handleShiftDeparture = (departureTime: string) => {
    pendingShiftRef.current = { time: departureTime, oldSchedules: schedules };
    setTravelTime(departureTime);
    // The card disappears after a shift, so keep keyboard focus in this step.
    chooseRideHeadingRef.current?.focus();
  };

  const handleLockPlan = () => {
    // Until the shifted train is selected, selectedTrip still holds the old departure.
    const isShiftPending = pendingShiftRef.current?.time === travelTime;
    if (selectedTrip && !isShiftPending) setTravelTime(selectedTrip.adjustedDeparture);
    setPlannerStep(3);
    onLockPlan();
  };

  const baseMins = currentSliderMin;
  const startWindowMins = Math.max(300, baseMins - bufferMinutes);
  const endWindowMins = Math.min(1410, baseMins + bufferMinutes);
  const exactWindowText = `${sliderValToTime(startWindowMins)} – ${sliderValToTime(endWindowMins)}`;
  const hasQuickTimeMatch = QUICK_TIME_SLOTS.some((slot) => slot.value === travelTime);
  const timeSlotOptions = hasQuickTimeMatch
    ? QUICK_TIME_SLOTS
    : [{ value: travelTime, label: travelTime }, ...QUICK_TIME_SLOTS];

  // Ensure we always have at least 3 candidate schedules even if backend/service returns empty
  const candidateSchedules = schedules.length > 0 ? schedules : [
    {
      id: 'fallback-1',
      mode: 'Train' as const,
      lineOrRoute: 'Fast Local (CSMT Fast)',
      scheduledDeparture: travelTime,
      adjustedDeparture: travelTime,
      durationMins: 38,
      adjustedDurationMins: 42,
      status: 'On Time' as const,
      statusNote: 'On Time (Diverted via slow line)',
      platformOrFrequency: 'Platform 2',
      stopByStop: [{ station: origin, timeOffsetMins: 0 }, { station: destination, timeOffsetMins: 42 }]
    },
    {
      id: 'fallback-2',
      mode: 'Train' as const,
      lineOrRoute: 'Slow Local (CSMT Slow)',
      scheduledDeparture: sliderValToTime(currentSliderMin + 6),
      adjustedDeparture: sliderValToTime(currentSliderMin + 6),
      durationMins: 46,
      adjustedDurationMins: 50,
      status: 'Delayed' as const,
      statusNote: 'Minor 4-min delay expected',
      platformOrFrequency: 'Platform 1',
      stopByStop: [{ station: origin, timeOffsetMins: 0 }, { station: destination, timeOffsetMins: 50 }]
    },
    {
      id: 'fallback-3',
      mode: 'Train' as const,
      lineOrRoute: 'Fast Local (CSMT Fast)',
      scheduledDeparture: sliderValToTime(currentSliderMin + 14),
      adjustedDeparture: sliderValToTime(currentSliderMin + 14),
      durationMins: 39,
      adjustedDurationMins: 45,
      status: 'Delayed' as const,
      statusNote: 'Running 6 mins late',
      platformOrFrequency: 'Platform 3',
      stopByStop: [{ station: origin, timeOffsetMins: 0 }, { station: destination, timeOffsetMins: 45 }]
    }
  ];

  const STEP_TITLES = ['Where & When', 'Choose Your Ride', 'Adjust & Lock Plan'] as const;
  const activeIdx = plannerStep - 1;
  const prevTitle = STEP_TITLES[(activeIdx + 2) % 3];
  const currentTaskTitle = STEP_TITLES[activeIdx];
  const nextTitle = STEP_TITLES[(activeIdx + 1) % 3];

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Side-Sliding Task Title Strip */}
      <div className="overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_16%,black_84%,transparent)] print:hidden">
        <motion.div
          key={plannerStep}
          initial={{ x: slideDirection * 80, opacity: 0.35 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 sm:gap-12"
        >
          <span
            aria-hidden="true"
            className="text-right text-sm font-bold tracking-tight text-slate-300 whitespace-nowrap select-none"
          >
            {prevTitle}
          </span>
          <h2 className="text-center text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            {currentTaskTitle}
          </h2>
          <span
            aria-hidden="true"
            className="text-left text-sm font-bold tracking-tight text-slate-300 whitespace-nowrap select-none"
          >
            {nextTitle}
          </span>
        </motion.div>
      </div>

      {/* Fixed-footprint Stage Body so switching steps or re-rendering never shifts sections below */}
      <div className="min-h-[470px]">
      {/* STEP 1 — Where & When */}
      {plannerStep === 1 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="space-y-6"
        >
          {/* PRESERVED PLACE SELECTION: Partially Gradient Fade-Up Origin & Destination Cards */}
          <form id="trip-planner-form" onSubmit={handlePlannerSubmit} className="relative space-y-4">
            {/* TOP CARD: Origin (Start) */}
            <div className="relative z-10 focus-within:z-30 bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_60%,rgba(255,255,255,0)_100%)] backdrop-blur-sm rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div className="flex items-center space-x-2.5">
                  <span className="w-4 h-4 rounded-full bg-[#3563E9]/20 flex items-center justify-center shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[#3563E9]" />
                  </span>
                  <span className="text-sm font-bold text-slate-900 tracking-tight">Origin</span>
                </div>

                <button
                  type="button"
                  onClick={detectNearestStation}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 hover:text-[#3563E9] transition-colors cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#3563E9]" aria-hidden="true" />
                  <span>Detect Nearest Station</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-slate-200/80">
                <div className="md:pr-5">
                  <label htmlFor="trip-origin" className="block text-xs font-bold text-slate-900 mb-1">
                    Location
                  </label>
                  <StationSelect
                    id="trip-origin"
                    value={origin}
                    options={stationOptions}
                    variant="borderless"
                    onChange={(station) => {
                      setOrigin(station);
                      if (!areSameStation(station, destination)) setStationValidationError(null);
                    }}
                  />
                </div>

                <div className="md:px-5">
                  <span id="trip-transit-mode-label" className="block text-xs font-bold text-slate-900 mb-1">
                    Transit Mode
                  </span>
                  <CorporateSelect
                    id="trip-transit-mode"
                    labelId="trip-transit-mode-label"
                    value={modeFilter}
                    options={TRANSIT_MODE_OPTIONS}
                    onChange={setModeFilter}
                  />
                </div>

                <div className="md:pl-5">
                  <span id="trip-time-slot-label" className="block text-xs font-bold text-slate-900 mb-1">
                    Time
                  </span>
                  <CorporateSelect
                    id="trip-time-slot"
                    labelId="trip-time-slot-label"
                    value={travelTime}
                    options={timeSlotOptions}
                    onChange={setTravelTime}
                  />
                </div>
              </div>
            </div>

            {/* FLOATING SWAP BUTTON */}
            <div className="relative z-20 flex justify-center -my-7 pointer-events-none">
              <button
                type="button"
                onClick={onSwapStations}
                aria-label="Swap origin and destination stations (Alt+S)"
                className="pointer-events-auto w-11 h-11 rounded-xl bg-[#3563E9] hover:bg-[#2563EB] text-white shadow-lg shadow-blue-600/30 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                title="Swap origin and destination stations (Alt+S)"
              >
                <ArrowUpDown className="w-4 h-4" />
              </button>
            </div>

            {/* BOTTOM CARD: Destination (Drop-Off) */}
            <div className="relative z-10 focus-within:z-30 bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_60%,rgba(255,255,255,0)_100%)] backdrop-blur-sm rounded-2xl p-6">
              <div className="flex items-center space-x-2.5 mb-5">
                <span className="w-4 h-4 rounded-full bg-slate-400/25 flex items-center justify-center shrink-0">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                </span>
                <span className="text-sm font-bold text-slate-900 tracking-tight">Destination</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-slate-200/80">
                <div className="md:pr-5">
                  <label htmlFor="trip-destination" className="block text-xs font-bold text-slate-900 mb-1">
                    Location
                  </label>
                  <StationSelect
                    id="trip-destination"
                    value={destination}
                    options={stationOptions}
                    variant="borderless"
                    onChange={(station) => {
                      setDestination(station);
                      if (!areSameStation(origin, station)) setStationValidationError(null);
                    }}
                  />
                </div>

                <div className="md:px-5">
                  <span id="trip-buffer-window-label" className="block text-xs font-bold text-slate-900 mb-1">
                    Buffer Window
                  </span>
                  <CorporateSelect
                    id="trip-buffer-window"
                    labelId="trip-buffer-window-label"
                    value={bufferMinutes}
                    options={BUFFER_WINDOW_OPTIONS}
                    onChange={setBufferMinutes}
                  />
                </div>

                <div className="md:pl-5">
                  <span className="block text-xs font-bold text-slate-900 mb-1">Active Window</span>
                  <div className="py-1.5 text-xs font-mono font-medium text-slate-500 tabular-nums">
                    {exactWindowText}
                  </div>
                </div>
              </div>
            </div>
          </form>

          {/* Redesigned Departure Schedule Control */}
          <div className="pt-4 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-[#3563E9]" aria-hidden="true" />
                  <span>Departure Schedule</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
                    {travelTime}
                  </span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    Window: {exactWindowText}
                  </span>
                </div>
              </div>

              {/* Joined Segmented Time Nudger */}
              <div className="inline-flex items-center rounded-xl bg-slate-100/90 p-1 self-start sm:self-auto">
                {[
                  { delta: -30, label: '-30m' },
                  { delta: -15, label: '-15m' },
                  { delta: 15, label: '+15m' },
                  { delta: 30, label: '+30m' },
                ].map(({ delta, label }) => (
                  <motion.button
                    key={label}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => adjustMinutes(delta)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg transition-colors cursor-pointer tabular-nums"
                  >
                    {label}
                  </motion.button>
                ))}
              </div>
            </div>

            <div className="pb-6">
              <Slider.Root
                min={300}
                max={1410}
                step={5}
                value={[currentSliderMin]}
                onValueChange={(details) => {
                  const next = details.value[0];
                  if (typeof next === 'number') handleSliderChange(next);
                }}
                className="w-full"
              >
                <Slider.Control className="relative flex items-center h-5">
                  <Slider.Track className="relative flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <Slider.Range className="absolute h-full bg-blue-600 rounded-full" />
                  </Slider.Track>
                  <Slider.Thumb
                    index={0}
                    aria-label="Departure time selector"
                    className="relative w-5 h-5 bg-white border-2 border-blue-600 rounded-full shadow-sm outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 z-10 cursor-pointer"
                  >
                    <Slider.HiddenInput />
                  </Slider.Thumb>
                </Slider.Control>
                <Slider.MarkerGroup className="mt-2 flex justify-between text-xs text-gray-500">
                  {SLIDER_HOUR_TICKS.map((value) => {
                    const isMajor = (value - 300) % 180 === 0;
                    return (
                      <Slider.Marker
                        key={value}
                        value={value}
                        className={`relative before:absolute before:-top-3 before:left-1/2 before:transform before:-translate-x-1/2 before:bg-gray-400 before:data-[state=under-value]:bg-white before:w-px mt-2 ${
                          isMajor ? 'before:h-1.5' : 'before:h-1'
                        }`}
                      >
                        {isMajor ? formatTickLabel(value) : ''}
                      </Slider.Marker>
                    );
                  })}
                </Slider.MarkerGroup>
              </Slider.Root>
            </div>

            {(stationValidationError || isSameStation) && (
              <p
                role="alert"
                className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg px-4 py-2.5"
              >
                {SAME_STATION_ERROR}
              </p>
            )}

            {/* Action Footer: Primary Corporate CTA */}
            <div className="flex justify-end pt-2">
              <motion.button
                type="submit"
                form="trip-planner-form"
                disabled={isSameStation}
                whileHover={isSameStation ? undefined : { scale: 1.01 }}
                whileTap={isSameStation ? undefined : { scale: 0.98 }}
                className="px-6 py-3 rounded-lg bg-[#3563E9] hover:bg-[#2563EB] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs shadow-sm transition-colors inline-flex items-center justify-center space-x-2 cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                <span>Next: Choose Your Ride</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}

      {/* STEP 2 — Choose Your Ride (Redesigned Fade-Up Corporate Cards) */}
      {plannerStep === 2 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                Available Departures
              </span>
              <span
                ref={chooseRideHeadingRef}
                tabIndex={-1}
                className="text-sm font-bold text-slate-900 focus:outline-none"
              >
                Select candidate departure for {travelTime}:
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPlannerStep(1)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-xs text-slate-700 font-semibold transition-colors cursor-pointer"
            >
              ← Back to Where &amp; When
            </button>
          </div>

          {isLateNight && (
            <div role="status" className="p-4 rounded-xl bg-amber-50 flex items-start space-x-3 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">First / Last Train Risk Warning</strong>
                <span className="text-amber-800">Selected travel time ({travelTime}) is near midnight cutoff (23:45–00:30 IST). Verify final connection before locking plan.</span>
              </div>
            </div>
          )}

          {shiftSuggestion && (
            <SmartShiftCard travelTime={travelTime} suggestion={shiftSuggestion} onShift={handleShiftDeparture} />
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {candidateSchedules.slice(0, 3).map((sch) => {
              const isSelected = selectedTrip?.id === sch.id;
              const crowd = estimateCrowdComfort(sch, origin, destination);
              const isCopied = copiedTripId === sch.id;
              const hasCopyError = copyErrorTripId === sch.id;
              const statusBadgeClass =
                sch.status === 'On Time' || sch.status === 'Available'
                  ? 'bg-emerald-50 text-emerald-700'
                  : sch.status === 'Cancelled'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-amber-50 text-amber-700';

              return (
                <div
                  key={sch.id}
                  onClick={() => { onSelectTrip(sch); setTravelTime(sch.adjustedDeparture); }}
                  className={`rounded-2xl p-5 cursor-pointer transition-all flex flex-col justify-between space-y-4 ${
                    isSelected
                      ? 'bg-[linear-gradient(to_bottom,#e0e7ff_0%,#eff6ff_65%,rgba(255,255,255,0)_100%)] ring-1 ring-[#3563E9]/30'
                      : 'bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_65%,rgba(255,255,255,0)_100%)] hover:bg-[linear-gradient(to_bottom,#e2e8f0_0%,#f1f5f9_65%,rgba(255,255,255,0)_100%)]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900 leading-snug">{sch.lineOrRoute}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadgeClass}`}>
                        {sch.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-snug min-h-[32px]">{sch.statusNote}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Departure</span>
                      <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">{sch.adjustedDeparture}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Duration</span>
                      <span className="font-mono font-semibold text-slate-700 text-sm tabular-nums">{sch.adjustedDurationMins} mins</span>
                    </div>
                  </div>

                  <div className="min-h-[22px]">
                    {crowd && (
                      <span
                        title={crowd.reason}
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${CROWD_BADGE_CLASSES[crowd.level]}`}
                      >
                        {crowd.label}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onSelectTrip(sch); setTravelTime(sch.adjustedDeparture); }}
                      className={`w-full py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#3563E9] text-white'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Select Route'}
                    </button>

                    <button
                      type="button"
                      onClick={(event) => void handleCopySummary(event, sch)}
                      aria-label={isCopied ? `Summary copied for ${sch.lineOrRoute}` : `Copy summary for ${sch.lineOrRoute}`}
                      className={`w-full py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{isCopied ? 'Copied!' : 'Copy Summary'}</span>
                    </button>

                    {hasCopyError && (
                      <p role="alert" className="text-[11px] font-semibold text-rose-600 text-center">
                        {COPY_ERROR_MESSAGE}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">{CROWD_DISCLAIMER}</p>

            <motion.button
              type="button"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleLockPlan}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors inline-flex items-center justify-center space-x-2 cursor-pointer shrink-0 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Lock Trip Plan &amp; View Diff Simulator</span>
            </motion.button>
          </div>
        </motion.div>
      )}

      {/* STEP 3 — Adjust & Lock Plan (Redesigned Fade-Up Corporate Dispatch Ticket + Printable Itinerary) */}
      {plannerStep === 3 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="pt-2 print:pt-0"
        >
          <div className="printable-itinerary bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_68%,rgba(255,255,255,0)_100%)] rounded-2xl p-6 sm:p-8 space-y-6 print:max-w-[660px] print:w-full print:mx-auto print:my-4 print:rounded-xl print:border print:border-slate-300 print:border-t-4 print:border-t-[#1d4ed8] print:bg-white print:bg-none print:p-8 print:text-left print:space-y-6">
            {/* Screen confirmation header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
              <div className="flex items-start space-x-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700 block">
                    Dispatch Synchronized
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    Trip Plan Locked Successfully!
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0 print:hidden">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setPlannerStep(1)}
                  className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Edit Trip Parameters
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (typeof window !== 'undefined' && typeof window.print === 'function') {
                      window.print();
                    }
                  }}
                  className="py-2.5 px-4 rounded-xl bg-[#3563E9] hover:bg-[#2563EB] text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print / Save as PDF</span>
                </motion.button>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed print:hidden">
              Your active trip (<strong className="text-slate-900">{origin} → {destination} at {travelTime}</strong>) has been synchronized across the Interactive Map, Live Schedules, and Disruption Diff Simulator.
            </p>

            {/* Print-only ticket header */}
            <header className="hidden print:flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1d4ed8]">
                  AURA Commute Intelligence
                </p>
                <h2 className="text-xl font-bold tracking-[0.04em] text-[#0f172a] mt-1">
                  COMMUTE ITINERARY
                </h2>
              </div>
              {selectedTrip && (
                <span className="px-2.5 py-1 rounded-full border border-slate-300 bg-[#f8fafc] text-[#0f172a] text-[11px] font-semibold tracking-wide shrink-0 mt-1">
                  {selectedTrip.status}
                </span>
              )}
            </header>

            {/* Print-only journey focus section */}
            <section aria-label="Journey summary" className="hidden print:block space-y-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Origin
                  </p>
                  <p className="text-2xl font-bold leading-tight text-[#0f172a] mt-1 break-words">
                    {origin}
                  </p>
                </div>

                <div aria-hidden="true" className="flex items-center w-20 px-1 pt-4">
                  <span className="w-2 h-2 rounded-full border-2 border-[#1d4ed8] bg-white shrink-0" />
                  <span className="h-px flex-1 bg-[#1d4ed8]/60" />
                  <span className="w-2 h-2 border-r-2 border-t-2 border-[#1d4ed8] rotate-45 -ml-1.5 shrink-0" />
                </div>

                <div className="min-w-0 text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Destination
                  </p>
                  <p className="text-2xl font-bold leading-tight text-[#0f172a] mt-1 break-words">
                    {destination}
                  </p>
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Planned Departure
                </span>
                <span className="font-mono text-base font-semibold text-[#0f172a]">
                  {travelTime}
                </span>
              </div>
            </section>

            {/* Selected service card (Screen Corporate Columns + Print Ticket Card) */}
            {selectedTrip ? (
              <section
                aria-label="Selected service details"
                className="pt-4 border-t border-slate-200/70 print:border-t-0 print:p-5 print:rounded-lg print:bg-[#f8fafc] print:border print:border-slate-200 print:text-[#0f172a] print:space-y-4"
              >
                {/* Screen corporate summary grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-slate-200/80 print:hidden">
                  <div className="md:pr-5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Selected Service
                    </span>
                    <span className="font-bold text-slate-900 text-sm">{selectedTrip.lineOrRoute}</span>
                    {selectedTrip.mode && (
                      <span className="block text-[11px] text-slate-500 mt-0.5">{selectedTrip.mode}</span>
                    )}
                  </div>

                  <div className="md:px-5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Platform &amp; Advisory
                    </span>
                    <span className="text-xs font-medium text-slate-600 block">
                      {[selectedTrip.platformOrFrequency, selectedTrip.statusNote].filter(Boolean).join(' · ')}
                    </span>
                    {(selectedTrip.adjustedDeparture || selectedTrip.scheduledDeparture) && (
                      <span className="block text-[11px] font-mono text-slate-500 mt-1">
                        {selectedTrip.adjustedDeparture || selectedTrip.scheduledDeparture}
                        {Number.isFinite(selectedTrip.adjustedDurationMins) && selectedTrip.adjustedDurationMins > 0
                          ? ` · ${selectedTrip.adjustedDurationMins} mins`
                          : ''}
                      </span>
                    )}
                  </div>

                  <div className="md:pl-5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Service Status
                    </span>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-[#3563E9] text-[11px] font-bold">
                      {selectedTrip.status}
                    </span>
                  </div>
                </div>

                {/* Print-only service header & timings grid */}
                <div className="hidden print:flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold block text-base text-[#0f172a]">
                      {selectedTrip.lineOrRoute}
                    </span>
                    <span className="inline-block mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1d4ed8]">
                      {selectedTrip.mode}
                    </span>
                  </div>
                </div>

                {(selectedTrip.scheduledDeparture ||
                  selectedTrip.adjustedDeparture ||
                  (Number.isFinite(selectedTrip.adjustedDurationMins) && selectedTrip.adjustedDurationMins > 0) ||
                  selectedTrip.platformOrFrequency) && (
                  <dl className="hidden print:grid print:grid-cols-3 gap-4 pt-3 border-t border-slate-200 text-xs">
                    {(selectedTrip.scheduledDeparture || selectedTrip.adjustedDeparture) && (
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          Departure
                        </dt>
                        <dd className="font-mono text-sm font-semibold text-[#0f172a] mt-0.5">
                          {selectedTrip.adjustedDeparture || selectedTrip.scheduledDeparture}
                        </dd>
                        {selectedTrip.scheduledDeparture &&
                          selectedTrip.adjustedDeparture &&
                          selectedTrip.scheduledDeparture !== selectedTrip.adjustedDeparture && (
                            <dd className="font-mono text-[11px] text-slate-500 mt-0.5">
                              Scheduled {selectedTrip.scheduledDeparture}
                            </dd>
                          )}
                      </div>
                    )}
                    {Number.isFinite(selectedTrip.adjustedDurationMins) && selectedTrip.adjustedDurationMins > 0 && (
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          Duration
                        </dt>
                        <dd className="font-mono text-sm font-semibold text-[#0f172a] mt-0.5">
                          {selectedTrip.adjustedDurationMins} mins
                        </dd>
                        {Number.isFinite(selectedTrip.durationMins) &&
                          selectedTrip.durationMins > 0 &&
                          selectedTrip.durationMins !== selectedTrip.adjustedDurationMins && (
                            <dd className="font-mono text-[11px] text-slate-500 mt-0.5">
                              Scheduled {selectedTrip.durationMins} mins
                            </dd>
                          )}
                      </div>
                    )}
                    {selectedTrip.platformOrFrequency && (
                      <div>
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          {selectedTrip.mode === 'BEST' ? 'Frequency' : 'Platform'}
                        </dt>
                        <dd className="text-sm font-semibold text-[#0f172a] mt-0.5">
                          {selectedTrip.platformOrFrequency}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {selectedTrip.statusNote && (
                  <div className="hidden print:flex items-baseline justify-between gap-4 pt-3 border-t border-slate-200 text-xs">
                    <p className="text-slate-700 leading-relaxed">
                      <span className="font-semibold text-[#0f172a] mr-1.5">Note:</span>
                      {selectedTrip.statusNote}
                    </p>
                    <span className="font-semibold text-slate-600 shrink-0">
                      {selectedTrip.status}
                    </span>
                  </div>
                )}
              </section>
            ) : (
              <p className="hidden print:block rounded-lg border border-slate-200 bg-[#f8fafc] p-5 text-sm text-slate-700">
                No specific service selected. Showing planned origin, destination, and departure time only.
              </p>
            )}

            {/* Print-only vertical stops timeline */}
            {selectedTrip?.stopByStop && selectedTrip.stopByStop.length > 0 && (
              <section aria-label="Stops timeline" className="hidden print:block pt-1">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 mb-3">
                  Stops
                </h3>
                <ol className="space-y-0">
                  {selectedTrip.stopByStop.map((stop, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === selectedTrip.stopByStop!.length - 1;
                    return (
                      <li key={`${stop.station}-${idx}`} className="flex items-stretch gap-3">
                        <div aria-hidden="true" className="flex flex-col items-center w-3 shrink-0">
                          <span className={`w-px flex-1 ${isFirst ? 'bg-transparent' : 'bg-slate-300'}`} />
                          <span
                            className={`w-2.5 h-2.5 rounded-full border-2 border-[#1d4ed8] shrink-0 ${
                              isFirst || isLast ? 'bg-[#1d4ed8]' : 'bg-white'
                            }`}
                          />
                          <span className={`w-px flex-1 ${isLast ? 'bg-transparent' : 'bg-slate-300'}`} />
                        </div>
                        <div className="flex-1 flex items-baseline justify-between gap-4 py-1.5 border-b border-slate-100 last:border-b-0">
                          <span
                            className={`text-sm text-[#0f172a] ${
                              isFirst || isLast ? 'font-semibold' : 'font-normal'
                            }`}
                          >
                            {stop.station}
                          </span>
                          {Number.isFinite(stop.timeOffsetMins) && (
                            <span className="font-mono text-xs text-slate-500 shrink-0">
                              +{stop.timeOffsetMins} min
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* Print-only ticket footer */}
            <footer className="hidden print:block border-t border-slate-200 pt-4 text-left">
              <p className="text-[11px] font-semibold text-[#0f172a]">
                Generated by AURA Commute Intelligence
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                Timings and service status reflect the available commute analysis at the time of printing. Please verify live station announcements before boarding.
              </p>
            </footer>
          </div>
        </motion.div>
      )}
      </div>
    </div>
  );
};
