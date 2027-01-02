/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Sparkles,
  ArrowRight,
  BookmarkPlus,
  RotateCcw,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../services/commuteAnalyzer';
import { loadAllPresets, saveCustomPreset, deleteCustomPreset, reorderSavedTrips, type CommutePreset } from '../data/presets';
import { AnalysisResult, CommuteModeFilter, FeederLeg, ScheduleRow, WeatherMode } from '../types/commute';
import { formatFeederLegLine } from '../engine/feederLeg';
import { getWaterloggingHubInfo } from '../services/waterloggingRisk';
import { shouldShowMonsoonNudge } from '../utils/monsoonNudge';
import { TripPlannerPanel } from './TripPlannerPanel';
import { AdvisoryList } from './AdvisoryList';
import { ParserDiagnostics } from './ParserDiagnostics';
import { EMPTY_ADVISORY_SAMPLES } from '../utils/emptyAdvisorySamples';
import { StepFreeAccessPanel } from './StepFreeAccessPanel';
import { WeeklyCommuteSnapshot } from './WeeklyCommuteSnapshot';
import type { LockedTripEntry } from '../utils/commuteHistory';
import { useI18n } from '../i18n/I18nContext';
import {
  AUTO_REFRESH_OPTIONS,
  AutoRefreshInterval,
  formatCountdown,
  useAutoRefresh,
} from '../hooks/useAutoRefresh';

interface OverviewWorkbenchProps {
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
  rawAdvisoriesText: string;
  setRawAdvisoriesText: (t: string) => void;
  advisoryTimeline?: React.ReactNode;
  analysisResult: AnalysisResult | null;
  isLoading: boolean;
  onAnalyze: () => void;
  onAutoRefresh?: () => void;
  resultsFocusTrigger?: number;
  onJumpView: (viewId: number) => void;
  selectedTrip: ScheduleRow | null;
  onSelectTrip: (trip: ScheduleRow) => void;
  includeFeederLeg?: boolean;
  onToggleFeederLeg?: (enabled: boolean) => void;
  feederConnectorId?: string;
  onChangeFeederConnectorId?: (connectorId: string) => void;
  feederLeg?: FeederLeg | null;
  requestedStep?: { step: number; nonce: number } | null;
  onStepRequestHandled?: () => void;
  weatherMode: WeatherMode;
  setWeatherMode: (mode: WeatherMode) => void;
  onResetWorkbench?: () => void;
  monsoonNudgeDismissed?: boolean;
  onDismissMonsoonNudge?: () => void;
  currentDate?: Date;
  commuteHistory?: readonly LockedTripEntry[];
  onClearCommuteHistory?: () => void;
  onRecordLockedTrip?: (info: { departureTime: string; shiftedMinutes: number; estimatedMinutesSaved: number }) => void;
}

export const OverviewWorkbench: React.FC<OverviewWorkbenchProps> = ({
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
  rawAdvisoriesText,
  setRawAdvisoriesText,
  advisoryTimeline,
  analysisResult,
  isLoading,
  onAnalyze,
  onAutoRefresh,
  resultsFocusTrigger = 0,
  onJumpView,
  selectedTrip,
  onSelectTrip,
  includeFeederLeg = false,
  onToggleFeederLeg,
  feederConnectorId = '',
  onChangeFeederConnectorId,
  feederLeg = null,
  requestedStep = null,
  onStepRequestHandled,
  weatherMode,
  setWeatherMode,
  onResetWorkbench,
  monsoonNudgeDismissed,
  onDismissMonsoonNudge,
  currentDate,
  commuteHistory = [],
  onClearCommuteHistory = () => {},
  onRecordLockedTrip,
}) => {
  const { t } = useI18n();
  const {
    intervalMinutes: autoRefreshMinutes,
    setIntervalMinutes: setAutoRefreshMinutes,
    remainingSeconds: autoRefreshRemaining,
    isPaused: isAutoRefreshPaused,
    resetCountdown,
  } = useAutoRefresh({ onRefresh: onAutoRefresh ?? onAnalyze });
  const [localNudgeDismissed, setLocalNudgeDismissed] = useState(false);
  const isNudgeDismissed = monsoonNudgeDismissed ?? localNudgeDismissed;
  const showMonsoonNudge = shouldShowMonsoonNudge({
    weatherMode,
    dismissed: isNudgeDismissed,
    now: currentDate,
  });
  const handleDismissNudge = () => {
    setLocalNudgeDismissed(true);
    onDismissMonsoonNudge?.();
  };
  const originHub = getWaterloggingHubInfo(origin, weatherMode);
  const destinationHub = getWaterloggingHubInfo(destination, weatherMode);
  const affectedHubs = [originHub, destinationHub].filter((hub): hub is NonNullable<typeof hub> => Boolean(hub));
  const [presets, setPresets] = useState<CommutePreset[]>(() => loadAllPresets());
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [dragOverPresetId, setDragOverPresetId] = useState<string | null>(null);
  const [presetAnnouncement, setPresetAnnouncement] = useState('');
  const draggedPresetIdRef = useRef<string | null>(null);
  const pendingPresetFocusRef = useRef<string | null>(null);
  const presetControlRefs = useRef(new Map<string, HTMLButtonElement>());
  const savedTrips = presets.filter(preset => preset.isCustom);
  const resultsCardRef = useRef<HTMLDivElement | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const lastHandledTriggerRef = useRef(resultsFocusTrigger);

  useEffect(() => {
    if (!resultsFocusTrigger || resultsFocusTrigger === lastHandledTriggerRef.current || !analysisResult) return;
    lastHandledTriggerRef.current = resultsFocusTrigger;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    resultsCardRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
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

  useEffect(() => {
    const key = pendingPresetFocusRef.current;
    if (!key) return;
    pendingPresetFocusRef.current = null;
    presetControlRefs.current.get(key)?.focus();
  }, [presets]);

  const setPresetControlRef = (key: string, el: HTMLButtonElement | null) => {
    if (el) presetControlRefs.current.set(key, el);
    else presetControlRefs.current.delete(key);
  };

  const applySavedOrder = (order: string[], movedId: string) => {
    setPresets(reorderSavedTrips(order));
    const moved = presets.find(preset => preset.id === movedId);
    if (moved) {
      setPresetAnnouncement(t('workbench.savedTrips.moveAnnouncement', {
        label: moved.label,
        position: order.indexOf(movedId) + 1,
        total: order.length,
      }));
    }
  };

  const moveSavedTrip = (id: string, delta: -1 | 1) => {
    const order = savedTrips.map(preset => preset.id);
    const from = order.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    // If the pressed button becomes disabled at an end, keep focus on the opposite control.
    const control = delta < 0
      ? (to > 0 ? 'left' : 'right')
      : (to < order.length - 1 ? 'right' : 'left');
    pendingPresetFocusRef.current = `${id}:${control}`;
    applySavedOrder(order, id);
  };

  const handlePresetDragStart = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    draggedPresetIdRef.current = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handlePresetDragOver = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    if (!draggedPresetIdRef.current || draggedPresetIdRef.current === id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverPresetId(prev => (prev === id ? prev : id));
  };

  const handlePresetDragLeave = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOverPresetId(prev => (prev === id ? null : prev));
  };

  const handlePresetDrop = (e: React.DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedPresetIdRef.current || e.dataTransfer.getData('text/plain');
    draggedPresetIdRef.current = null;
    setDragOverPresetId(null);
    if (!sourceId || sourceId === targetId) return;
    const order = savedTrips.map(preset => preset.id);
    const from = order.indexOf(sourceId);
    const to = order.indexOf(targetId);
    if (from < 0 || to < 0) return;
    order.splice(from, 1);
    order.splice(to, 0, sourceId);
    pendingPresetFocusRef.current = `${sourceId}:apply`;
    applySavedOrder(order, sourceId);
  };

  const handlePresetDragEnd = () => {
    draggedPresetIdRef.current = null;
    setDragOverPresetId(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12 print:block print:pb-0">
      
      {/* COLUMN 1 & 2: Trip Planner & Time Selector Experience (col-span-8) */}
      <section className="lg:col-span-8 space-y-6 print:w-full print:space-y-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1 print:hidden">
          <div className="text-xs font-black text-slate-400 uppercase tracking-wider">{t('workbench.sectionTitle')}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-indigo-300 border border-slate-700 transition-colors"
            >
              {t('workbench.quickPacks.sundayMegaBlock')}
            </button>
            <button
              type="button"
              onClick={() => { setRawAdvisoriesText(WEEKDAY_PEAK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors"
            >
              {t('workbench.quickPacks.morningRush')}
            </button>
            <button
              type="button"
              onClick={() => { setOrigin('Bhandup Station (W)'); setDestination('Powai IIT Main Gate'); setModeFilter('BEST'); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors"
            >
              {t('workbench.quickPacks.bestFeeder')}
            </button>
            {onResetWorkbench && (
              <button
                type="button"
                onClick={onResetWorkbench}
                aria-label="Reset workbench to defaults"
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#1f2937] hover:bg-rose-950/60 text-rose-300 border border-slate-700 hover:border-rose-700/60 transition-colors inline-flex items-center gap-1 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset Workbench</span>
              </button>
            )}
          </div>
        </div>

        {/* Saved Trips Bar */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-2xl border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xl print:hidden">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-300">
            <span>{t('workbench.savedTrips.label')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {presets.map(preset => {
              const savedIndex = preset.isCustom ? savedTrips.findIndex(trip => trip.id === preset.id) : -1;
              const isDragOver = preset.isCustom && dragOverPresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  draggable={Boolean(preset.isCustom)}
                  onDragStart={preset.isCustom ? e => handlePresetDragStart(e, preset.id) : undefined}
                  onDragOver={preset.isCustom ? e => handlePresetDragOver(e, preset.id) : undefined}
                  onDragLeave={preset.isCustom ? e => handlePresetDragLeave(e, preset.id) : undefined}
                  onDrop={preset.isCustom ? e => handlePresetDrop(e, preset.id) : undefined}
                  onDragEnd={preset.isCustom ? handlePresetDragEnd : undefined}
                  className={`inline-flex items-center rounded-full border text-[11px] font-medium transition-colors ${
                    preset.isCustom
                      ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300 cursor-grab active:cursor-grabbing'
                      : 'bg-[#1f2937] border-slate-700 text-slate-300'
                  } ${isDragOver ? 'ring-2 ring-indigo-400' : ''}`}
                >
                  <button
                    type="button"
                    ref={el => setPresetControlRef(`${preset.id}:apply`, el)}
                    onClick={() => handleApplyPreset(preset)}
                    className="px-2.5 py-1 hover:underline text-left"
                  >
                    {preset.label}
                  </button>
                  {preset.isCustom && (
                    <>
                      <button
                        type="button"
                        ref={el => setPresetControlRef(`${preset.id}:left`, el)}
                        onClick={() => moveSavedTrip(preset.id, -1)}
                        disabled={savedIndex <= 0}
                        aria-label={t('workbench.savedTrips.moveLeftAria', { label: preset.label })}
                        className="pl-0.5 pr-0 py-1 text-emerald-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        ref={el => setPresetControlRef(`${preset.id}:right`, el)}
                        onClick={() => moveSavedTrip(preset.id, 1)}
                        disabled={savedIndex < 0 || savedIndex >= savedTrips.length - 1}
                        aria-label={t('workbench.savedTrips.moveRightAria', { label: preset.label })}
                        className="pl-0 pr-0.5 py-1 text-emerald-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(preset.id)}
                        aria-label={t('workbench.savedTrips.deletePresetAria', { label: preset.label })}
                        className="pr-2 pl-0.5 py-1 text-emerald-400 hover:text-rose-400 transition-colors"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
            {!isSavingPreset ? (
              <button
                type="button"
                onClick={() => setIsSavingPreset(true)}
                className="text-[11px] font-bold px-3 py-1 rounded-full bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/30 transition-colors flex items-center gap-1"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{t('workbench.savedTrips.saveCurrent')}</span>
              </button>
            ) : (
              <form onSubmit={handleSavePreset} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={e => setNewPresetName(e.target.value)}
                  placeholder={t('workbench.savedTrips.presetPlaceholder')}
                  className="text-xs px-2.5 py-1 rounded-lg border border-slate-700 bg-[#0b0f19] text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  autoFocus
                />
                <button
                  type="submit"
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
                >
                  {t('workbench.savedTrips.save')}
                </button>
                <button
                  type="button"
                  onClick={() => { setIsSavingPreset(false); setNewPresetName(''); }}
                  className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  {t('workbench.savedTrips.cancel')}
                </button>
              </form>
            )}
          </div>
          <span role="status" aria-live="polite" className="sr-only">{presetAnnouncement}</span>
        </div>

        <TripPlannerPanel
          origin={origin}
          setOrigin={setOrigin}
          destination={destination}
          setDestination={setDestination}
          onSwapStations={onSwapStations}
          frequentStations={frequentStations}
          travelTime={travelTime}
          setTravelTime={setTravelTime}
          bufferMinutes={bufferMinutes}
          setBufferMinutes={setBufferMinutes}
          modeFilter={modeFilter}
          setModeFilter={setModeFilter}
          schedules={analysisResult?.schedules || []}
          selectedTrip={selectedTrip}
          onSelectTrip={onSelectTrip}
          includeFeederLeg={includeFeederLeg}
          onToggleFeederLeg={onToggleFeederLeg}
          feederConnectorId={feederConnectorId}
          onChangeFeederConnectorId={onChangeFeederConnectorId}
          feederLeg={feederLeg}
          requestedStep={requestedStep}
          onStepRequestHandled={onStepRequestHandled}
          weatherMode={weatherMode}
          onLockPlan={() => onAnalyze()}
          onRecordLockedTrip={onRecordLockedTrip}
        />
      </section>

      {/* COLUMN 3: Intelligent Advisory Hub Sidebar (col-span-4) */}
      <section className="lg:col-span-4 space-y-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="text-xs font-black text-slate-400 uppercase tracking-wider">
            {t('workbench.advisoryHubTitle')}
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <RefreshCw
                className={`w-3 h-3 text-indigo-400 ${autoRefreshMinutes > 0 && !isAutoRefreshPaused && isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="text-slate-400">{t('workbench.autoRefresh.label')}</span>
              <select
                aria-label={t('workbench.autoRefresh.ariaLabel')}
                value={autoRefreshMinutes}
                onChange={(e) => setAutoRefreshMinutes(Number(e.target.value) as AutoRefreshInterval)}
                className="bg-[#0b0f19] border border-slate-700/80 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                {AUTO_REFRESH_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 0
                      ? t('workbench.autoRefresh.off')
                      : t('workbench.autoRefresh.minutes', { count: opt })}
                  </option>
                ))}
              </select>
            </label>
            {autoRefreshMinutes > 0 && (
              <span
                className="text-[10px] font-mono text-slate-400"
                data-testid="auto-refresh-countdown"
              >
                {isAutoRefreshPaused
                  ? t('workbench.autoRefresh.paused')
                  : t('workbench.autoRefresh.nextCheck', {
                      time: formatCountdown(autoRefreshRemaining),
                    })}
              </span>
            )}
          </div>
        </div>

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

        <StepFreeAccessPanel guidance={analysisResult?.stepFreeAccess} />

        <WeeklyCommuteSnapshot
          history={commuteHistory}
          onClearHistory={onClearCommuteHistory}
        />

        {/* Monsoon / Weather Mode Toggle */}
        <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl border border-slate-800 p-4 shadow-xl space-y-3">
          <div>
            <span className="block text-xs font-bold text-white">{t('workbench.weather.title')}</span>
            <span id="rain-mode-help" className="block text-[11px] text-slate-400">
              {weatherMode === 'normal'
                ? t('workbench.weather.helpNormal')
                : weatherMode === 'light_rain'
                  ? t('workbench.weather.helpLight')
                  : t('workbench.weather.helpHeavy')}
            </span>
          </div>
          <div role="radiogroup" aria-label={t('workbench.weather.ariaLabel')} aria-describedby="rain-mode-help" className="grid grid-cols-3 gap-1.5 bg-[#0b0f19] p-1 rounded-2xl border border-slate-800">
            {([
              { id: 'normal', label: t('workbench.weather.normal') },
              { id: 'light_rain', label: t('workbench.weather.lightRain') },
              { id: 'heavy_rain', label: t('workbench.weather.heavyRain') },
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
          {showMonsoonNudge && (
            <div
              role="status"
              aria-live="polite"
              data-testid="monsoon-nudge-chip"
              className="flex items-center justify-between gap-2 rounded-2xl border border-sky-500/40 bg-sky-950/50 px-3 py-2 text-[11px] text-sky-200"
            >
              <button
                type="button"
                onClick={() => setWeatherMode('heavy_rain')}
                aria-label={t('workbench.weather.switchToHeavyAria')}
                className="flex-1 text-left font-semibold hover:text-white underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-sky-400 rounded"
              >
                {t('workbench.weather.monsoonNudge')}
              </button>
              <button
                type="button"
                onClick={handleDismissNudge}
                aria-label={t('workbench.weather.dismissNudgeAria')}
                className="p-0.5 rounded text-sky-300 hover:text-white hover:bg-sky-900/60 focus:outline-none focus:ring-2 focus:ring-sky-400 shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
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
                  <span>
                    {hub.activeBufferMins > 0
                      ? t('workbench.weather.waterloggingHubWithBuffer', {
                          station: hub.station,
                          mins: hub.activeBufferMins,
                        })
                      : t('workbench.weather.waterloggingHub', { station: hub.station })}
                  </span>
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
              <h2 className="text-sm font-bold text-white">{t('workbench.advisory.title')}</h2>
              <p className="text-xs text-slate-400">{t('workbench.advisory.subtitle')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => { setRawAdvisoriesText(SUNDAY_MEGA_BLOCK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-indigo-300 border border-slate-700 transition-colors flex items-center space-x-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>{t('workbench.advisory.sundayPack')}</span>
            </button>
            <button
              onClick={() => { setRawAdvisoriesText(WEEKDAY_PEAK_PACK); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors"
            >
              {t('workbench.advisory.weekdayPack')}
            </button>
            <button
              onClick={() => { setRawAdvisoriesText(`[Central Line] Monsoon waterlogging alert near Sion and Kurla. Trains running 15 mins late.`); onAnalyze(); }}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-amber-300 border border-slate-700 transition-colors"
            >
              {t('workbench.advisory.monsoonPack')}
            </button>
          </div>

          <textarea
            rows={4}
            value={rawAdvisoriesText}
            onChange={(e) => setRawAdvisoriesText(e.target.value)}
            className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed shadow-inner"
          />

          {!rawAdvisoriesText.trim() && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick-start sample advisories">
              {EMPTY_ADVISORY_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setRawAdvisoriesText(sample.text);
                    onAnalyze();
                  }}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 transition-colors cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}

          <ParserDiagnostics text={rawAdvisoriesText} />

          {advisoryTimeline}

          <button
            onClick={() => {
              resetCountdown();
              onAnalyze();
            }}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:opacity-95 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center space-x-1.5"
          >
            {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            <span>{isLoading ? t('workbench.advisory.analyzing') : t('workbench.advisory.runAnalysis')}</span>
          </button>
        </div>

        <AdvisoryList alerts={analysisResult?.matchedAlerts ?? []} />

        {/* Real-Time Impact Summary Card */}
        {analysisResult && (
          <div
            ref={resultsCardRef}
            className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-5 border border-slate-800 shadow-xl relative overflow-hidden space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">{t('workbench.impact.title')}</h3>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                analysisResult.verdict === 'REROUTE NEEDED' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                analysisResult.verdict === 'MINOR DELAY' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              }`}>
                {analysisResult.verdict}
              </span>
            </div>

            {analysisResult.apiError && (
              <div
                role="alert"
                aria-live="polite"
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-950/50 px-3 py-2 text-xs text-amber-100"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-snug">{analysisResult.apiError.message}</p>
                </div>
                {analysisResult.apiError.retryable && (
                  <button
                    type="button"
                    onClick={onAnalyze}
                    disabled={isLoading}
                    className="inline-flex items-center justify-center gap-1 shrink-0 px-2.5 py-1 rounded-lg border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-bold text-amber-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{isLoading ? t('workbench.impact.retrying') : t('workbench.impact.retry')}</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-1.5 text-xs text-slate-300 font-mono">
              <p>{t('workbench.impact.centralSlow', { delay: analysisResult.estimatedDelay })}</p>
              <p>{t('workbench.impact.centralFast')}</p>
              <p className="text-indigo-300 font-semibold">{t('workbench.impact.alternateSuggested', { origin })}</p>
              {analysisResult.feederLeg && (
                <p className="text-amber-300 font-semibold">{formatFeederLegLine(analysisResult.feederLeg)}</p>
              )}
            </div>

            <button
              onClick={() => onJumpView(4)}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center space-x-1"
            >
              <span>{t('workbench.impact.viewSimulator')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      </section>

    </div>
  );
};
