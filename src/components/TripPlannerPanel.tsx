/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { DepartureCountdownBadge } from './DepartureCountdownBadge';
import { 
  ArrowRightLeft, 
  Clock, 
  MapPin, 
  CheckCircle2, 
  BookmarkCheck,
  ArrowRight,
  AlertTriangle,
  Copy,
  Check,
  Printer,
  Compass,
  ChevronDown,
  IndianRupee
} from 'lucide-react';
import { CommuteModeFilter, ScheduleRow } from '../types/commute';
import { STATION_OPTIONS } from '../utils/frequentStations';
import { serviceWindow, CAUTION, FIRST, LAST } from '../engine/serviceWindow';
import { formatClock, normalizeTimeInput, parseClock } from '../services/commuteAnalyzer';
import { computeJourneyDirection } from '../utils/direction';
import { StationSelect } from './StationSelect';
import { areSameStation } from '../utils/stationSelect';
import { estimateCrowdComfort, type CrowdLevel } from '../utils/crowdComfort';
import { copyTextToClipboard } from '../utils/clipboard';
import { formatCommuteBrief } from '../utils/commuteBrief';
import { FEEDER_CONNECTORS, getConnectorById } from '../data/feederConnectors';
import { buildFeederLeg, formatFeederLegLine, getDoorToDoorMinutes } from '../engine/feederLeg';
import type { FeederLeg } from '../types/commute';
import { suggestDepartureShift } from '../utils/shiftSuggestion';
import { TrainMetadataBadges } from './TrainMetadataBadges';
import { CrowdLevelInfo } from './CrowdLevelInfo';
import { normalizeClockInput } from '../utils/timeParser';
import { SmartShiftCard } from './SmartShiftCard';
import { analyzeTripTransfers } from '../engine/multiLegAnalyzer';
import type { WeatherMode } from '../types/commute';
import { useI18n } from '../i18n/I18nContext';
import { getRouteTransferTips } from '../utils/transferTips';
import { countIntermediateStops } from '../utils/stopCount';
import { estimateFares } from '../utils/fareEstimator';
import { buildCandidateDepartures } from '../utils/candidateDepartures';

const CROWD_BADGE_CLASSES: Record<CrowdLevel, string> = {
  Low: 'bg-emerald-950/60 text-emerald-300 border-emerald-800',
  Moderate: 'bg-amber-950/60 text-amber-300 border-amber-800',
  High: 'bg-rose-950/60 text-rose-300 border-rose-800',
};

interface TripPlannerPanelProps {
  origin: string;
  setOrigin: (s: string) => void;
  destination: string;
  setDestination: (s: string) => void;
  onSwapStations: () => void;
  frequentStations?: readonly string[];
  travelTime: string;
  setTravelTime: (t: string) => void;
  bufferMinutes: number;
  setBufferMinutes: (b: number) => void;
  modeFilter: CommuteModeFilter;
  setModeFilter: (m: CommuteModeFilter) => void;
  schedules: ScheduleRow[];
  selectedTrip: ScheduleRow | null;
  onSelectTrip: (trip: ScheduleRow) => void;
  includeFeederLeg?: boolean;
  onToggleFeederLeg?: (enabled: boolean) => void;
  feederConnectorId?: string;
  onChangeFeederConnectorId?: (connectorId: string) => void;
  feederLeg?: FeederLeg | null;
  requestedStep?: { step: number; nonce: number } | null;
  onStepRequestHandled?: () => void;
  onLockPlan: () => void;
  onRecordLockedTrip?: (info: { departureTime: string; shiftedMinutes: number; estimatedMinutesSaved: number }) => void;
  weatherMode?: WeatherMode;
}

export const TripPlannerPanel: React.FC<TripPlannerPanelProps> = ({
  origin,
  setOrigin,
  destination,
  setDestination,
  onSwapStations,
  frequentStations,
  travelTime,
  setTravelTime,
  bufferMinutes,
  setBufferMinutes,
  modeFilter,
  setModeFilter,
  schedules,
  selectedTrip,
  onSelectTrip,
  includeFeederLeg,
  onToggleFeederLeg,
  feederConnectorId,
  onChangeFeederConnectorId,
  feederLeg = null,
  requestedStep = null,
  onStepRequestHandled,
  onLockPlan,
  onRecordLockedTrip,
  weatherMode = 'normal',
}) => {
  const { t } = useI18n();
  const [plannerStep, setPlannerStep] = useState<number>(1);
  const [stationValidationError, setStationValidationError] = useState<boolean>(false);
  const [copiedTripId, setCopiedTripId] = useState<string | null>(null);
  const [copyErrorTripId, setCopyErrorTripId] = useState<string | null>(null);
  const [localIncludeFeeder, setLocalIncludeFeeder] = useState<boolean>(false);
  const [localConnectorId, setLocalConnectorId] = useState<string>(FEEDER_CONNECTORS[0]?.id ?? '');
  const isFeederEnabled = includeFeederLeg ?? localIncludeFeeder;
  const activeConnectorId = feederConnectorId || localConnectorId || FEEDER_CONNECTORS[0]?.id || '';
  const handleToggleFeeder = (enabled: boolean) => {
    if (onToggleFeederLeg) onToggleFeederLeg(enabled);
    else setLocalIncludeFeeder(enabled);
  };
  const handleSelectConnector = (id: string) => {
    if (onChangeFeederConnectorId) onChangeFeederConnectorId(id);
    else setLocalConnectorId(id);
  };
  const activeConnector = getConnectorById(activeConnectorId) ?? FEEDER_CONNECTORS[0];
  const resolvedFeederLeg: FeederLeg | null = isFeederEnabled
    ? (feederLeg ?? (activeConnector ? buildFeederLeg(activeConnector) : null))
    : null;
  const sortedFeederConnectors = [...FEEDER_CONNECTORS].sort((a, b) => {
    const dest = destination.trim().toLowerCase();
    const aMatch = a.station.toLowerCase() === dest ? 0 : 1;
    const bMatch = b.station.toLowerCase() === dest ? 0 : 1;
    return aMatch - bMatch;
  });
  const [fareOpen, setFareOpen] = useState<boolean>(false);
  const [fareView, setFareView] = useState<'rail' | 'best'>(modeFilter === 'BEST' ? 'best' : 'rail');
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const lastHandledStepNonceRef = useRef<number | null>(null);
  const chooseRideHeadingRef = useRef<HTMLSpanElement | null>(null);
  const pendingShiftRef = useRef<{ time: string; oldSchedules: ScheduleRow[] } | null>(null);
  const acceptedShiftRef = useRef<{ departureTime: string; shiftedMinutes: number; estimatedMinutesSaved: number } | null>(null);

  useEffect(() => {
    setFareView(modeFilter === 'BEST' ? 'best' : 'rail');
  }, [modeFilter]);

  useEffect(() => {
    if (!requestedStep || requestedStep.nonce === lastHandledStepNonceRef.current) return;
    // Wait for the station input to mount when / returns from a later step.
    if (plannerStep !== requestedStep.step) {
      setPlannerStep(requestedStep.step);
      return;
    }
    lastHandledStepNonceRef.current = requestedStep.nonce;
    if (requestedStep.step === 1) {
      const input = document.querySelector<HTMLInputElement>('#trip-origin');
      input?.focus();
      input?.select();
    }
    onStepRequestHandled?.();
  }, [requestedStep, plannerStep, onStepRequestHandled]);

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

    const result = await copyTextToClipboard(
      formatCommuteBrief(sch, origin, destination, 'en-IN', resolvedFeederLeg),
    );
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
  const isTimeFormatValid = normalizeClockInput(travelTime) !== null;

  const currentSliderMin = parseClock(travelTime) ?? 750;
  const journeyDirection = computeJourneyDirection(origin, destination);
  const isLateNight = currentSliderMin >= 1425 || currentSliderMin <= 30; // 23:45 to 00:30
  const fare = estimateFares(origin, destination);

  const detectNearestStation = () => {
    if (!navigator.geolocation) { window.alert(t('planner.errors.geolocationUnavailable')); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const known: Record<string, [number, number]> = { CSMT:[18.9398,72.8355], Byculla:[18.9766,72.8330], Dadar:[19.0180,72.8438], Matunga:[19.0274,72.8501], Sion:[19.0390,72.8619], Kurla:[19.0651,72.8791], Ghatkopar:[19.0865,72.9081], Vikhroli:[19.1112,72.9280], Kanjurmarg:[19.1290,72.9285], Bhandup:[19.1438,72.9370], Mulund:[19.1726,72.9565], Thane:[19.1860,72.9750], Churchgate:[18.9322,72.8264], Bandra:[19.0544,72.8402], Andheri:[19.1197,72.8464], Borivali:[19.2290,72.8570], Vashi:[19.0771,72.9986], Panvel:[18.9894,73.1175] };
      const nearest = Object.entries(known).map(([name,[lat,lon]]) => ({ name, d: (lat-coords.latitude)**2 + (lon-coords.longitude)**2 })).sort((a,b) => a.d-b.d)[0];
      if (nearest) setOrigin(nearest.name);
    }, () => window.alert(t('planner.errors.geolocationFailed')), { enableHighAccuracy: true, timeout: 10000 });
  };

  const handlePlannerSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (areSameStation(origin, destination)) {
      setStationValidationError(true);
      return;
    }
    setStationValidationError(false);
    setPlannerStep(2);
  };

  const handleSliderChange = (val: number) => {
    setTravelTime(formatClock(val));
  };

  const adjustMinutes = (delta: number) => {
    const newMins = currentSliderMin + delta;
    setTravelTime(formatClock(newMins));
  };

  const shiftSuggestion = modeFilter === 'BEST' ? null : suggestDepartureShift(travelTime, origin, destination);

  const handleShiftDeparture = (departureTime: string) => {
    pendingShiftRef.current = { time: departureTime, oldSchedules: schedules };
    if (shiftSuggestion) {
      const crowdBonus =
        shiftSuggestion.from === 'High' && shiftSuggestion.to === 'Low'
          ? 10
          : shiftSuggestion.from !== shiftSuggestion.to
            ? 5
            : 0;
      acceptedShiftRef.current = {
        departureTime,
        shiftedMinutes: Math.abs(shiftSuggestion.offsetMinutes),
        estimatedMinutesSaved: Math.abs(shiftSuggestion.offsetMinutes) + crowdBonus,
      };
    }
    setTravelTime(departureTime);
    // The card disappears after a shift, so keep keyboard focus in this step.
    chooseRideHeadingRef.current?.focus();
  };

  const handleLockPlan = () => {
    // Until the shifted train is selected, selectedTrip still holds the old departure.
    const isShiftPending = pendingShiftRef.current?.time === travelTime;
    const lockedDeparture = selectedTrip && !isShiftPending ? selectedTrip.adjustedDeparture : travelTime;
    if (selectedTrip && !isShiftPending) setTravelTime(selectedTrip.adjustedDeparture);
    const matchingShift =
      acceptedShiftRef.current && acceptedShiftRef.current.departureTime === lockedDeparture
        ? acceptedShiftRef.current
        : null;
    acceptedShiftRef.current = null;
    onRecordLockedTrip?.({
      departureTime: lockedDeparture,
      shiftedMinutes: matchingShift?.shiftedMinutes ?? 0,
      estimatedMinutesSaved: matchingShift?.estimatedMinutesSaved ?? 0,
    });
    setPlannerStep(3);
    onLockPlan();
  };

  const baseMins = currentSliderMin;
  const startWindowMins = baseMins - bufferMinutes;
  const endWindowMins = baseMins + bufferMinutes;
  const exactWindowText = `${formatClock(startWindowMins)} – ${formatClock(endWindowMins)}`;

  // Step 2 always gets cards to choose from, or an empty state when the mode filter hides everything.
  const candidateDepartures = buildCandidateDepartures(schedules, {
    origin,
    destination,
    travelMinutes: currentSliderMin,
    modeFilter,
    formatTime: formatClock,
  });
  const candidateSchedules = candidateDepartures.candidates;
  const activeDeparture =
    selectedTrip && travelTime.trim()
      ? travelTime
      : selectedTrip?.adjustedDeparture ?? travelTime;
  const transferPlan = selectedTrip?.mode === 'Train'
    ? analyzeTripTransfers({
        origin,
        destination,
        routePath: selectedTrip.routePath,
        crowdLevel:
          estimateCrowdComfort(
            { ...selectedTrip, adjustedDeparture: activeDeparture },
            origin,
            destination,
          )?.level ?? 'Moderate',
        weatherMode,
        departureTime: activeDeparture,
      })
    : null;
  const selectedDeparture = selectedTrip
    ? normalizeTimeInput(activeDeparture)
    : null;
  const selectedDuration = selectedTrip?.adjustedDurationMins;
  const hasValidSelectedDuration =
    typeof selectedDuration === 'number' &&
    Number.isFinite(selectedDuration) &&
    selectedDuration > 0;
  const railWithTransfersMins =
    hasValidSelectedDuration
      ? selectedDuration + (transferPlan?.totalTransferBufferMins ?? 0)
      : null;
  const estimatedJourneyMins =
    railWithTransfersMins !== null
      ? getDoorToDoorMinutes(railWithTransfersMins, resolvedFeederLeg)
      : null;
  const estimatedArrival =
    selectedDeparture !== null && estimatedJourneyMins !== null
      ? formatClock(selectedDeparture + estimatedJourneyMins)
      : null;
  const transferTips = getRouteTransferTips({
    origin,
    destination,
    transferPlan,
    selectedTrip,
  });
  const primaryTransferTip = transferTips[0] ?? null;

  // The simulator refreshes its schedule around a selected departure. An
  // old row ID can then point to a different time or even a previous trip.
  const matchingRides = candidateSchedules.filter(row =>
    parseClock(row.adjustedDeparture) === currentSliderMin && (modeFilter === 'All' || row.mode === modeFilter)
  );
  const ride = matchingRides.find(row => row.id === selectedTrip?.id) ?? matchingRides[0];
  const risks = isSameStation || modeFilter === 'BEST' ? [] : serviceWindow(
    origin, destination, currentSliderMin, ride ?? { mode: 'Train', adjustedDurationMins: 45 }
  );

  // Round down to a slider step before the final risky boarding.
  const lastBoarding = risks.at(-1);
  const earlier = lastBoarding && currentSliderMin >= FIRST
    ? Math.floor((CAUTION - 1 - (lastBoarding.ready - currentSliderMin)) / 5) * 5
    : null;

  return (
    <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-6 border border-slate-800 shadow-2xl space-y-6 print:bg-white print:backdrop-blur-none print:border-0 print:shadow-none print:rounded-none print:p-0 print:space-y-0">
      
      {/* Step-by-Step Trip Builder Progress Bar */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-bold print:hidden">
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 1 ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' : 'bg-slate-800 text-slate-400'}`}>1</span>
            <span className={plannerStep === 1 ? 'text-white' : 'text-slate-400'}>{t('planner.steps.step1')}</span>
          </div>
          <span className="text-slate-700">---</span>
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 2 ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' : 'bg-slate-800 text-slate-400'}`}>2</span>
            <span className={plannerStep === 2 ? 'text-white' : 'text-slate-400'}>{t('planner.steps.step2')}</span>
          </div>
          <span className="text-slate-700">---</span>
          <div className="flex items-center space-x-2">
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${plannerStep === 3 ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' : 'bg-slate-800 text-slate-400'}`}>3</span>
            <span className={plannerStep === 3 ? 'text-white' : 'text-slate-400'}>{t('planner.steps.step3')}</span>
          </div>
        </div>

        <div role="status" aria-live="polite" aria-atomic="true">
          {risks.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-700 bg-amber-950/70 p-4 text-xs leading-relaxed text-amber-100">
              <strong className="flex items-center gap-2 text-sm text-amber-300">
                <AlertTriangle aria-hidden="true" className="h-4 w-4" /> Last Train Risk
              </strong>
              <ul className="my-2 space-y-1">
                {risks.map(risk => (
                  <li key={risk.station}>
                    <b>{risk.station} · {risk.corridor}</b> — {risk.buffer > 0
                      ? `arrive ${formatClock(risk.arrival)}, allow ${risk.buffer} min to transfer, ready at `
                      : 'depart at '}
                    {formatClock(risk.ready)}{risk.ready >= 1440 ? ' next day' : ''} IST.
                    {risk.outside ? ' Outside estimated service hours.' : ' Last trains may be limited.'}
                  </li>
                ))}
              </ul>
              <p>
                {earlier !== null && earlier >= FIRST
                  ? `Try leaving by ${formatClock(earlier)} IST. `
                  : 'Consider waiting for morning service. '}
                Check road options or confirm whether a BEST night bus serves this route.
              </p>
              <p className="mt-1 text-amber-200/90">Estimated rail hours: {formatClock(FIRST)} to {formatClock(LAST)} IST. Confirm actual departures before travel.</p>
            </div>
          )}
        </div>

        {/* STEP 1 — Where & When */}
        {plannerStep === 1 && (
          <div className="space-y-5 animate-fadeIn pt-2">
            <form
              id="trip-planner-form"
              onSubmit={handlePlannerSubmit}
              className="grid grid-cols-1 sm:grid-cols-[1fr,auto,1fr] gap-3 items-center"
            >
              <div>
                <label htmlFor="trip-origin" className="block text-xs font-semibold text-slate-400 mb-1">{t('planner.fields.originLabel')}</label>
                <StationSelect
                  id="trip-origin"
                  value={origin}
                  options={STATION_OPTIONS}
                  quickPicks={frequentStations}
                  onChange={(station) => {
                    setOrigin(station);
                    if (!areSameStation(station, destination)) setStationValidationError(false);
                  }}
                />
                <button type="button" onClick={detectNearestStation} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-sky-800 bg-sky-950/40 px-2.5 py-1.5 text-[11px] font-bold text-sky-300"><MapPin className="h-3.5 w-3.5"/>{t('planner.fields.detectNearest')}</button>
              </div>

              <div className="flex justify-center pt-5">
                <button
                  type="button"
                  onClick={onSwapStations}
                  aria-label={t('planner.fields.swapAria')}
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-indigo-900/50 text-indigo-300 border border-slate-700 transition-all shadow-md"
                  title={t('planner.fields.swapTitle')}
                >
                  <ArrowRightLeft className="w-4 h-4 sm:rotate-90" />
                </button>
              </div>

              <div>
                <label htmlFor="trip-destination" className="block text-xs font-semibold text-slate-400 mb-1">{t('planner.fields.destinationLabel')}</label>
                <StationSelect
                  id="trip-destination"
                  value={destination}
                  options={STATION_OPTIONS}
                  quickPicks={frequentStations}
                  onChange={(station) => {
                    setDestination(station);
                    if (!areSameStation(origin, station)) setStationValidationError(false);
                  }}
                />
              </div>
            </form>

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
                <label className="block text-xs font-semibold text-slate-400 mb-1">{t('planner.fields.transitMode')}</label>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value as CommuteModeFilter)}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="All">{t('planner.fields.modeAll')}</option>
                  <option value="Train">{t('planner.fields.modeTrain')}</option>
                  <option value="BEST">{t('planner.fields.modeBest')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">{t('planner.fields.bufferWindow')}</label>
                <select
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value={15}>{t('planner.fields.bufferMins', { mins: 15 })}</option>
                  <option value={30}>{t('planner.fields.bufferMins', { mins: 30 })}</option>
                  <option value={60}>{t('planner.fields.bufferMins', { mins: 60 })}</option>
                </select>
              </div>
            </div>

            {/* Optional BEST Feeder Leg (Last-Mile Connector) */}
            <div className="p-4 rounded-2xl bg-[#0b0f19] border border-slate-800 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  id="include-best-feeder-toggle"
                  checked={isFeederEnabled}
                  onChange={(e) => handleToggleFeeder(e.target.checked)}
                  className="mt-0.5 rounded bg-slate-800 border-slate-600 text-amber-500 focus:ring-2 focus:ring-amber-500 w-4 h-4 shrink-0"
                />
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-100">
                    {t('planner.feeder.toggleLabel')}
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    {t('planner.feeder.toggleHint')}
                  </span>
                </span>
              </label>

              {isFeederEnabled && (
                <div className="space-y-2 pt-1 border-t border-slate-800">
                  <label
                    htmlFor="best-feeder-connector"
                    className="block text-[11px] font-semibold text-slate-300"
                  >
                    {t('planner.feeder.connectorLabel')}
                  </label>
                  <select
                    id="best-feeder-connector"
                    value={activeConnectorId}
                    onChange={(e) => handleSelectConnector(e.target.value)}
                    className="w-full bg-[#111827] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {sortedFeederConnectors.map((connector) => {
                      const total = connector.rideMinutes + connector.bufferMinutes;
                      const routeTag = connector.routeNo ? ` · Route ${connector.routeNo}` : '';
                      return (
                        <option key={connector.id} value={connector.id}>
                          {`${connector.station} → ${connector.stopName}${routeTag} (+${total} min)`}
                        </option>
                      );
                    })}
                  </select>
                  {resolvedFeederLeg && (
                    <p className="text-[11px] font-mono text-amber-300">
                      {t('planner.feeder.breakdown', {
                        ride: resolvedFeederLeg.rideMinutes,
                        buffer: resolvedFeederLeg.bufferMinutes,
                        total: resolvedFeederLeg.totalMinutes,
                      })}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Time Controls */}
            <div className="p-4 rounded-2xl bg-[#0b0f19] border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-slate-200">
                <span className="flex items-center space-x-1.5"><Clock className="w-4 h-4 text-indigo-400" /><span>{t('planner.fields.departureTime', { time: travelTime })}</span></span>
                <span className="text-slate-400 font-mono text-[11px]">{t('planner.fields.activeWindow', { window: exactWindowText })}</span>
              </div>

              <input
                type="range"
                aria-label="Departure time (IST)"
                aria-valuetext={travelTime}
                min="0"
                max="1435"
                step="5"
                value={currentSliderMin}
                onChange={(e) => handleSliderChange(Number(e.target.value))}
                className="w-full accent-indigo-500 cursor-pointer"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center space-x-1">
                  <button onClick={() => adjustMinutes(-30)} className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[11px] font-bold text-slate-300 hover:bg-slate-700">-30m</button>
                  <button onClick={() => adjustMinutes(-15)} className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[11px] font-bold text-slate-300 hover:bg-slate-700">-15m</button>
                  <button onClick={() => adjustMinutes(15)} className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[11px] font-bold text-slate-300 hover:bg-slate-700">+15m</button>
                  <button onClick={() => adjustMinutes(30)} className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[11px] font-bold text-slate-300 hover:bg-slate-700">+30m</button>
                </div>

                <div className="flex items-center space-x-1">
                  <button onClick={() => setTravelTime('08:45 AM')} className="px-2.5 py-1 bg-indigo-950/60 text-indigo-300 border border-indigo-800 rounded text-[10px] font-bold">{t('planner.fields.rushPreset')}</button>
                  <button onClick={() => setTravelTime('12:30 PM')} className="px-2.5 py-1 bg-indigo-950/60 text-indigo-300 border border-indigo-800 rounded text-[10px] font-bold">{t('planner.fields.sundayPreset')}</button>
                  <button onClick={() => setTravelTime('06:15 PM')} className="px-2.5 py-1 bg-indigo-950/60 text-indigo-300 border border-indigo-800 rounded text-[10px] font-bold">{t('planner.fields.peakPreset')}</button>
                </div>
              </div>
            </div>

            {!isTimeFormatValid && (
              <p
                role="alert"
                className="text-xs font-semibold text-amber-200 bg-amber-950/60 border border-amber-700 rounded-xl px-3.5 py-2"
              >
                {t('planner.errors.invalidTimeFormat')}
              </p>
            )}

            {(stationValidationError || isSameStation) && (
              <p
                role="alert"
                className="text-xs font-semibold text-rose-300 bg-rose-950/60 border border-rose-800 rounded-xl px-3.5 py-2"
              >
                {t('planner.errors.sameStation')}
              </p>
            )}

            <button
              type="submit"
              form="trip-planner-form"
              disabled={isSameStation}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:opacity-95 disabled:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center space-x-2"
            >
              <span>{t('planner.actions.nextChooseRide')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2 — Choose Your Ride */}
        {plannerStep === 2 && (
          <div className="space-y-4 animate-fadeIn pt-2">
            <div className="flex items-center justify-between">
              <span ref={chooseRideHeadingRef} tabIndex={-1} className="text-xs font-bold text-slate-300">{t('planner.step2.selectCandidate', { time: travelTime })}</span>
              <button onClick={() => setPlannerStep(1)} className="text-xs text-indigo-400 font-bold hover:underline">{t('planner.actions.backToStep1')}</button>
            </div>


            {/* First/Last Train Risk Warning Banner if late night */}
            {isLateNight && (
              <div role="status" className="p-3.5 rounded-2xl bg-amber-950/70 border border-amber-700 flex items-center space-x-3 text-amber-200 text-xs">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <strong className="block font-bold">{t('planner.step2.lateNightTitle')}</strong>
                  <span>{t('planner.step2.lateNightBody', { time: travelTime })}</span>
                </div>
              </div>
            )}

            {shiftSuggestion && (
              <SmartShiftCard travelTime={travelTime} suggestion={shiftSuggestion} onShift={handleShiftDeparture} />
            )}

            {candidateDepartures.kind === 'filtered-out' ? (
              <div role="status" className="p-5 rounded-2xl bg-[#0b0f19] border border-slate-800 text-center space-y-3">
                <p className="text-sm font-bold text-white">{t('planner.step2.emptyTitle')}</p>
                <p className="text-xs text-slate-400">{t('planner.step2.emptyBody')}</p>
                <button
                  type="button"
                  onClick={() => setModeFilter('All')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  {t('planner.actions.resetFilters')}
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {candidateSchedules.map((sch) => {
                const isSelected = ride?.id === sch.id;
                const departure = parseClock(sch.adjustedDeparture);
                const atRisk = departure !== null && modeFilter !== 'BEST' &&
                  serviceWindow(origin, destination, departure, sch).length > 0;
                const crowd = estimateCrowdComfort(sch, origin, destination);
                const intermediateStops = countIntermediateStops(sch, origin, destination);
                const isCopied = copiedTripId === sch.id;
                const hasCopyError = copyErrorTripId === sch.id;
                return (
                  <div
                    key={sch.id}
                    onClick={() => { onSelectTrip(sch); setTravelTime(sch.adjustedDeparture); }}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between space-y-3 ${
                      isSelected 
                        ? 'bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-500/40 shadow-xl'
                        : 'bg-[#0b0f19] border-slate-800 hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className="font-bold text-xs text-white">{sch.lineOrRoute}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          sch.status === 'On Time' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}>
                          {sch.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{sch.statusNote}</p>
                      <TrainMetadataBadges schedule={sch} className="mt-1.5" />
                      {atRisk && <p className="mt-1 text-xs font-bold text-amber-300">Last Train Risk</p>}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400">{t('planner.step2.departureLabel')}</span>
                        <span className="font-black text-white">{sch.adjustedDeparture}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400">{t('planner.step2.durationLabel')}</span>
                        <span className="font-bold text-slate-200">{t('planner.step2.mins', { mins: sch.adjustedDurationMins })}</span>
                      </div>
                      {resolvedFeederLeg && (
                        <div className="flex items-center justify-between text-[11px] font-mono text-amber-300">
                          <span>{t('planner.feeder.doorToDoorLabel')}</span>
                          <span className="font-bold">
                            {t('planner.step2.mins', {
                              mins: getDoorToDoorMinutes(sch.adjustedDurationMins, resolvedFeederLeg),
                            })}
                          </span>
                        </div>
                      )}
                      {intermediateStops !== null && (
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-slate-400">{t('planner.step2.stopsLabel')}</span>
                          <span className="font-bold text-slate-200">{t('planner.step2.stopsCount', { count: intermediateStops })}</span>
                        </div>
                      )}
                      {crowd && (
                        <div className="pt-1">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              title={crowd.reason}
                              className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${CROWD_BADGE_CLASSES[crowd.level]}`}
                            >
                              {crowd.label}
                            </span>
                            <CrowdLevelInfo />
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSelectTrip(sch); setTravelTime(sch.adjustedDeparture); }}
                        className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${
                          isSelected ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {isSelected ? t('planner.actions.selected') : t('planner.actions.selectRoute')}
                      </button>

                      <button
                        type="button"
                        onClick={(event) => void handleCopySummary(event, sch)}
                        aria-label={
                          isCopied
                            ? t('planner.actions.summaryCopiedAria', { route: sch.lineOrRoute })
                            : t('planner.actions.copySummaryAria', { route: sch.lineOrRoute })
                        }
                        className={`w-full py-1.5 rounded-xl border text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 ${
                          isCopied
                            ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{isCopied ? t('planner.actions.copied') : t('planner.actions.copySummary')}</span>
                      </button>

                      {hasCopyError && (
                        <p role="alert" className="text-[10px] font-semibold text-rose-300 text-center">
                          {t('planner.errors.copyFailed')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}

            <p className="text-[10px] text-slate-400 leading-relaxed">{t('planner.step2.crowdDisclaimer')}</p>

            <button
              onClick={handleLockPlan}
              disabled={candidateDepartures.kind === 'filtered-out'}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('planner.actions.lockPlan')}</span>
            </button>
          </div>
        )}

        {/* STEP 3 — Adjust & Lock Plan */}
        {plannerStep === 3 && (
          <div className="printable-itinerary space-y-4 animate-fadeIn pt-2 text-center py-6 print:max-w-[660px] print:w-full print:mx-auto print:my-4 print:rounded-xl print:border print:border-slate-300 print:border-t-4 print:border-t-[#1d4ed8] print:bg-white print:p-8 print:text-left print:space-y-6">
            {/* Screen confirmation header */}
            <div className="print:hidden">
              <div className="w-14 h-14 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-700 flex items-center justify-center mx-auto mb-3 shadow-lg">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-base font-black text-white">{t('planner.step3.lockedTitle')}</h3>
              <p className="text-xs text-slate-300 max-w-md mx-auto mt-1">
                {t('planner.step3.lockedDescriptionPrefix')}<strong className="text-white">{origin} → {destination} {t('planner.step3.atTime')} {travelTime}</strong>{t('planner.step3.lockedDescriptionSuffix')}
              </p>
              <div className="flex justify-center mt-2"><DepartureCountdownBadge departureTime={travelTime} /></div>
            </div>
            {transferPlan?.transferDetails.length ? (
              <section
                aria-label="Transfer Breakdown"
                className="max-w-2xl mx-auto rounded-2xl border border-sky-800 bg-slate-950/70 p-4 text-left space-y-3 print:max-w-none print:mx-0 print:rounded-lg print:border-slate-200 print:bg-[#f8fafc] print:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-sky-200 print:text-[#0f172a]">
                      Transfer Breakdown
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-400 print:text-slate-600">
                      {transferPlan.routeProvenance === 'confirmed'
                        ? 'Transfer details from confirmed service route metadata.'
                        : 'Corridor path inferred from trip endpoints; this is not a confirmed train itinerary.'}
                    </p>
                  </div>
                  <span className="rounded-full border border-sky-800 bg-sky-950/60 px-2.5 py-1 text-[11px] font-bold text-sky-200 print:border-slate-300 print:bg-white print:text-[#0f172a]">
                    Total transfer buffer: {transferPlan.totalTransferBufferMins} mins
                  </span>
                </div>
                <ol className="space-y-2">
                  {transferPlan.transferDetails.map((transfer, index) => {
                    const adjustments = [
                      transfer.crowdAdjustmentMins > 0 &&
                        `+${transfer.crowdAdjustmentMins} min crowd`,
                      transfer.peakAdjustmentMins > 0 &&
                        `+${transfer.peakAdjustmentMins} min peak`,
                      transfer.weatherAdjustmentMins > 0 &&
                        `+${transfer.weatherAdjustmentMins} min weather`,
                    ].filter(Boolean);
                    return (
                      <li
                        key={`${transfer.hub}-${transfer.fromLine}-${transfer.toLine}-${index}`}
                        className="rounded-xl border border-slate-800 bg-[#0b0f19] p-3 print:border-slate-200 print:bg-white"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <span className="text-xs font-bold text-white print:text-[#0f172a]">
                            {transfer.hub}
                          </span>
                          <span className="text-[11px] font-mono text-slate-300 print:text-slate-700">
                            {transfer.fromLine} → {transfer.toLine}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-400 print:text-slate-600">
                            Base walking time: {transfer.baseWalkingMins} min
                            {adjustments.length > 0
                              ? ` · ${adjustments.join(' · ')}`
                              : ' · No crowd, peak, or weather adjustment'}
                          </span>
                          <span className="font-bold text-sky-200 print:text-[#0f172a]">
                            {transfer.totalMins} min
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {estimatedJourneyMins !== null && (
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-800 pt-3 text-xs print:border-slate-200">
                    <span className="font-semibold text-slate-200 print:text-[#0f172a]">
                      {resolvedFeederLeg
                        ? t('planner.feeder.overallEtaWithFeeder')
                        : 'Overall journey ETA (ride + transfers)'}
                    </span>
                    <span className="font-mono font-bold text-white print:text-[#0f172a]">
                      {estimatedJourneyMins} mins
                      {estimatedArrival ? ` · arrival approx. ${estimatedArrival}` : ''}
                    </span>
                  </div>
                )}
              </section>
            ) : null}

            {resolvedFeederLeg && (
              <section
                aria-label={t('planner.feeder.summaryTitle')}
                className="max-w-2xl mx-auto rounded-2xl border border-amber-700/70 bg-amber-950/30 p-4 text-left space-y-2 print:max-w-none print:mx-0 print:rounded-lg print:border-slate-300 print:bg-[#f8fafc] print:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-200 print:text-[#0f172a]">
                    {t('planner.feeder.summaryTitle')}
                  </span>
                  <span className="rounded-full border border-amber-700/70 bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-mono font-bold text-amber-200 print:border-slate-300 print:bg-white print:text-[#0f172a]">
                    +{resolvedFeederLeg.totalMinutes} min
                  </span>
                </div>
                <p className="text-xs text-slate-200 print:text-slate-700">
                  {formatFeederLegLine(resolvedFeederLeg)}
                </p>
                {estimatedJourneyMins !== null && (
                  <p className="text-[11px] font-mono font-bold text-amber-100 print:text-[#0f172a]">
                    {t('planner.feeder.doorToDoorEta', {
                      mins: estimatedJourneyMins,
                      arrival: estimatedArrival ?? '—',
                    })}
                  </p>
                )}
              </section>
            )}

            {primaryTransferTip && (
              <div
                role="note"
                aria-label={t('planner.step3.transferTips.ariaLabel')}
                className="max-w-2xl mx-auto rounded-xl border border-amber-800/70 bg-amber-950/30 px-3.5 py-2.5 text-left text-xs text-amber-100 flex items-start gap-2 print:max-w-none print:mx-0 print:border-slate-300 print:bg-[#f8fafc] print:text-[#0f172a]"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5 print:text-[#1d4ed8]" aria-hidden="true" />
                <p className="leading-relaxed">
                  <strong className="font-bold text-amber-300 print:text-[#0f172a]">
                    {t('planner.step3.transferTips.label', { hub: primaryTransferTip.hub })}
                  </strong>{' '}
                  <span>{t(primaryTransferTip.tipKey)}</span>
                </p>
              </div>
            )}

            {/* Estimated Fare (collapsible) */}
            <section
              aria-label={t('planner.fare.title')}
              className="max-w-2xl mx-auto rounded-2xl border border-slate-800 bg-slate-950/70 text-left print:max-w-none print:mx-0 print:rounded-lg print:border-slate-200 print:bg-[#f8fafc]"
            >
              <button
                type="button"
                onClick={() => setFareOpen((v) => !v)}
                aria-expanded={fareOpen}
                aria-controls="fare-estimator-panel"
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-emerald-400 print:text-[#0f172a]" aria-hidden="true" />
                  <span className="text-sm font-bold text-white print:text-[#0f172a]">{t('planner.fare.title')}</span>
                  <span className="text-[10px] font-semibold text-slate-400 print:text-slate-600">
                    ({fare.distanceKm === null ? t('planner.fare.distanceUnknown') : t('planner.fare.distanceApprox', { km: String(fare.distanceKm) })})
                  </span>
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${fareOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              <div
                id="fare-estimator-panel"
                className={fareOpen ? 'px-4 pb-4 space-y-3' : 'hidden print:block px-4 pb-4 space-y-3'}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-400 print:text-slate-600">{t('planner.fare.compare')}</span>
                  <button
                    type="button"
                    onClick={() => setFareView('rail')}
                    aria-pressed={fareView === 'rail'}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${fareView === 'rail' ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'}`}
                  >
                    {t('planner.fare.railOnly')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFareView('best')}
                    aria-pressed={fareView === 'best'}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${fareView === 'best' ? 'bg-amber-600 text-white border-amber-500' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'}`}
                  >
                    {t('planner.fare.bestFeeder')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className={`rounded-xl border p-3 ${fareView === 'rail' ? 'border-indigo-700 bg-indigo-950/30' : 'border-slate-800 bg-[#0b0f19] print:border-slate-200 print:bg-white'}`}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 print:text-slate-600">{t('planner.fare.railSingle')}</p>
                    <dl className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.secondClass')}</dt>
                        <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.secondClass}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.firstClass')}</dt>
                        <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.firstClass}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.acLocal')}</dt>
                        <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.acLocal}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-1.5 print:border-slate-200">
                        <dt className="text-slate-400 print:text-slate-600">{t('planner.fare.returnLabel')}</dt>
                        <dd className="font-mono font-semibold text-slate-200 print:text-[#0f172a]">₹{fare.secondClass * 2} / ₹{fare.firstClass * 2}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className={`rounded-xl border p-3 ${fareView === 'best' ? 'border-amber-700 bg-amber-950/20' : 'border-slate-800 bg-[#0b0f19] print:border-slate-200 print:bg-white'}`}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 print:text-slate-600">{t('planner.fare.bestSingle')}</p>
                    <dl className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.nonAcBus')}</dt>
                        <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.bestBus}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.acBusTypical')}</dt>
                        <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{Math.max(fare.bestBus * 2, 12)}</dd>
                      </div>
                      <p className="text-[10px] text-slate-500 pt-1 print:text-slate-600">{t('planner.fare.bestNote')}</p>
                    </dl>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0b0f19] p-3 print:border-slate-200 print:bg-white">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 print:text-slate-600">{t('planner.fare.monthlyPass')}</p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.monthlySecond')}</dt>
                      <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.monthlySecondClass}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-300 print:text-slate-700">{t('planner.fare.monthlyFirst')}</dt>
                      <dd className="font-mono font-bold text-white print:text-[#0f172a]">₹{fare.monthlyFirstClass}</dd>
                    </div>
                  </dl>
                </div>

                <p className="text-[10px] leading-relaxed text-slate-500 print:text-slate-600">
                  {t('planner.fare.indicativeNote')}
                </p>
              </div>
            </section>
            {/* Print-only ticket header */}
            <header className="hidden print:flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1d4ed8]">
                  {t('planner.step3.printBrand')}
                </p>
                <h2 className="text-xl font-bold tracking-[0.04em] text-[#0f172a] mt-1">
                  {t('planner.step3.printTitle')}
                </h2>
              </div>
              {selectedTrip && (
                <span className="px-2.5 py-1 rounded-full border border-slate-300 bg-[#f8fafc] text-[#0f172a] text-[11px] font-semibold tracking-wide shrink-0 mt-1">
                  {selectedTrip.status}
                </span>
              )}
            </header>

            {/* Print-only journey focus section */}
            <section aria-label={t('planner.step3.journeySummaryAria')} className="hidden print:block space-y-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    {t('planner.step3.originHeading')}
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
                    {t('planner.step3.destinationHeading')}
                  </p>
                  <p className="text-2xl font-bold leading-tight text-[#0f172a] mt-1 break-words">
                    {destination}
                  </p>
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  {t('planner.step3.plannedDeparture')}
                </span>
                <span className="font-mono text-base font-semibold text-[#0f172a]">
                  {travelTime}
                </span>
              </div>
            </section>

            {/* Selected service card */}
            {selectedTrip ? (
              <section
                aria-label={t('planner.step3.selectedServiceAria')}
                className="max-w-md mx-auto p-3 rounded-2xl bg-[#0b0f19] border border-slate-800 text-xs text-left space-y-2.5 print:max-w-none print:mx-0 print:p-5 print:rounded-lg print:bg-[#f8fafc] print:border-slate-200 print:text-[#0f172a] print:space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-white block print:text-base print:text-[#0f172a]">
                      {selectedTrip.lineOrRoute}
                    </span>
                    <span className="text-[11px] text-slate-400 print:hidden">
                      {[selectedTrip.mode, selectedTrip.platformOrFrequency, selectedTrip.statusNote]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="hidden print:inline-block mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1d4ed8]">
                      {selectedTrip.mode}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-950/80 text-indigo-300 border border-indigo-800 text-[10px] font-black shrink-0 print:hidden">
                    {selectedTrip.status}
                  </span>
                </div>

                {/* Timings & platform/frequency grid */}
                {(selectedTrip.scheduledDeparture ||
                  selectedTrip.adjustedDeparture ||
                  (Number.isFinite(selectedTrip.adjustedDurationMins) && selectedTrip.adjustedDurationMins > 0) ||
                  selectedTrip.platformOrFrequency) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-3 gap-2 print:gap-4 pt-2 print:pt-3 border-t border-slate-800 print:border-slate-200 text-[11px] print:text-xs">
                    {(selectedTrip.scheduledDeparture || selectedTrip.adjustedDeparture) && (
                      <div>
                        <dt className="text-slate-400 font-semibold print:text-[10px] print:uppercase print:tracking-[0.12em] print:text-slate-500">
                          {t('planner.step3.departure')}
                        </dt>
                        <dd className="font-mono font-bold text-slate-100 print:text-sm print:font-semibold print:text-[#0f172a] print:mt-0.5">
                          {selectedTrip.adjustedDeparture || selectedTrip.scheduledDeparture}
                        </dd>
                        {selectedTrip.scheduledDeparture &&
                          selectedTrip.adjustedDeparture &&
                          selectedTrip.scheduledDeparture !== selectedTrip.adjustedDeparture && (
                            <dd className="font-mono text-[10px] text-slate-400 print:text-[11px] print:text-slate-500 print:mt-0.5">
                              {t('planner.step3.scheduled', { value: selectedTrip.scheduledDeparture })}
                            </dd>
                          )}
                      </div>
                    )}
                    {Number.isFinite(selectedTrip.adjustedDurationMins) && selectedTrip.adjustedDurationMins > 0 && (
                      <div>
                        <dt className="text-slate-400 font-semibold print:text-[10px] print:uppercase print:tracking-[0.12em] print:text-slate-500">
                          {t('planner.step3.duration')}
                        </dt>
                        <dd className="font-mono font-bold text-slate-100 print:text-sm print:font-semibold print:text-[#0f172a] print:mt-0.5">
                          {t('planner.step2.mins', { mins: selectedTrip.adjustedDurationMins })}
                        </dd>
                        {Number.isFinite(selectedTrip.durationMins) &&
                          selectedTrip.durationMins > 0 &&
                          selectedTrip.durationMins !== selectedTrip.adjustedDurationMins && (
                            <dd className="font-mono text-[10px] text-slate-400 print:text-[11px] print:text-slate-500 print:mt-0.5">
                              {t('planner.step3.scheduled', { value: t('planner.step2.mins', { mins: selectedTrip.durationMins }) })}
                            </dd>
                          )}
                      </div>
                    )}
                    {selectedTrip.platformOrFrequency && (
                      <div className="hidden print:block">
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          {selectedTrip.mode === 'BEST' ? t('planner.step3.frequency') : t('planner.step3.platform')}
                        </dt>
                        <dd className="text-sm font-semibold text-[#0f172a] mt-0.5">
                          {selectedTrip.platformOrFrequency}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {/* Print-only status row */}
                {selectedTrip.statusNote && (
                  <div className="hidden print:flex items-baseline justify-between gap-4 pt-3 border-t border-slate-200 text-xs">
                    <p className="text-slate-700 leading-relaxed">
                      <span className="font-semibold text-[#0f172a] mr-1.5">{t('planner.step3.noteLabel')}</span>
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
                {t('planner.step3.noServiceSelected')}
              </p>
            )}

            {/* Print-only vertical stops timeline (only when real stopByStop data exists) */}
            {selectedTrip?.stopByStop && selectedTrip.stopByStop.length > 0 && (
              <section aria-label={t('planner.step3.stopsTimelineAria')} className="hidden print:block pt-1">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 mb-3">
                  {t('planner.step3.stopsHeading')}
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
                              {t('planner.step3.offsetMin', { mins: stop.timeOffsetMins })}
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
                {t('planner.step3.printFooterBrand')}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                {t('planner.step3.printFooterDisclaimer')}
              </p>
            </footer>

            <div className="pt-4 flex flex-wrap items-center justify-center gap-3 print:hidden">
              <button
                type="button"
                onClick={() => setPlannerStep(1)}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 cursor-pointer"
              >
                {t('planner.actions.editParams')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && typeof window.print === 'function') {
                    window.print();
                  }
                }}
                className="py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs border border-indigo-500 inline-flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('planner.actions.printSavePdf')}</span>
              </button>
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
