/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Map as MapIcon,
  CloudRain
} from 'lucide-react';
import { SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../services/commuteAnalyzer';
import { AnalysisResult, CommuteModeFilter, ScheduleRow, WeatherMode } from '../types/commute';
import { getWaterloggingHubInfo } from '../services/waterloggingRisk';
import { TripPlannerPanel } from './TripPlannerPanel';
import { WorldMap, type WorldMapDot } from './WorldMap';
import { ChapterScrubber, type Chapter } from './ChapterScrubber';
import { ThreadSummary, type ThreadSummaryPoint, type ThreadSummaryFile } from './ThreadSummary';

const CORRIDOR_CONNECTIVITY_DOTS: WorldMapDot[] = [
  {
    start: { lat: 64.2008, lng: -149.4937 },
    end: { lat: 34.0522, lng: -118.2437 },
  },
  {
    start: { lat: 64.2008, lng: -149.4937 },
    end: { lat: -15.7975, lng: -47.8919 },
  },
  {
    start: { lat: -15.7975, lng: -47.8919 },
    end: { lat: 38.7223, lng: -9.1393 },
  },
  {
    start: { lat: 51.5074, lng: -0.1278 },
    end: { lat: 28.6139, lng: 77.209 },
  },
  {
    start: { lat: 28.6139, lng: 77.209 },
    end: { lat: 43.1332, lng: 131.9113 },
  },
  {
    start: { lat: 28.6139, lng: 77.209 },
    end: { lat: -1.2921, lng: 36.8219 },
  },
];

const WATERLOGGING_ALERT_PACK =
  '[Central Line] Monsoon waterlogging alert near Sion and Kurla. Trains running 15 mins late.';

const WEATHER_CHAPTERS: Array<Chapter & { id: WeatherMode; badge: string }> = [
  {
    id: 'normal',
    title: 'Normal',
    meta: '1.0x Baseline',
    badge: 'Dry',
    description: 'Dry-weather defaults with standard corridor running times.',
  },
  {
    id: 'light_rain',
    title: 'Light Rain',
    meta: '0.5x Surcharge · +5m',
    badge: '+5m',
    description: 'Reduced monsoon delay multipliers across waterlogging-prone hubs.',
  },
  {
    id: 'heavy_rain',
    title: 'Heavy Rain',
    meta: '1.8x Max · +10m',
    badge: '+10m',
    description: 'Full corridor waterlogging multipliers active on Central, Western & Harbour.',
  },
];

const ADVISORY_PACKS: Array<Chapter & { id: 'sunday' | 'weekday' | 'monsoon'; text: string }> = [
  {
    id: 'sunday',
    title: 'Sunday Mega-Block Pack',
    meta: 'Central + Western',
    description: 'Matunga–Mulund fast line block and Goregaon–Borivali jumbo block.',
    text: SUNDAY_MEGA_BLOCK_PACK,
  },
  {
    id: 'weekday',
    title: 'Weekday Peak Delays',
    meta: 'Peak Rush',
    description: 'Morning rush congestion and staggered suburban headway delays.',
    text: WEEKDAY_PEAK_PACK,
  },
  {
    id: 'monsoon',
    title: 'Monsoon Waterlogging Alert',
    meta: 'Sion & Kurla',
    description: 'Waterlogging near Sion and Kurla causing 15-minute Central Line delays.',
    text: WATERLOGGING_ALERT_PACK,
  },
];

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
  const [activePack, setActivePack] = useState<'sunday' | 'weekday' | 'monsoon'>('sunday');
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

  const weatherIndex = Math.max(0, WEATHER_CHAPTERS.findIndex((c) => c.id === weatherMode));

  const selectAdvisoryPack = (pack: (typeof ADVISORY_PACKS)[number]) => {
    setActivePack(pack.id);
    setRawAdvisoriesText(pack.text);
    onAnalyze();
  };

  const parsedAdvisoryPoints: ThreadSummaryPoint[] = rawAdvisoriesText
    .split(/\n---\n|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== '---')
    .map((line, i) => ({
      id: `raw-adv-${i}`,
      text: line,
      messageId: 'diff',
    }));

  const matchedDecisions: ThreadSummaryPoint[] = (analysisResult?.matchedAlerts ?? []).map((a, i) => ({
    id: `matched-${a.id ?? i}`,
    text: `${a.corridor} (${a.severity}): ${a.summary || a.rawText}`,
    messageId: 'diff',
  }));

  const filteredQuestions: ThreadSummaryPoint[] = (analysisResult?.filteredAlerts ?? []).map((a, i) => ({
    id: `filtered-${a.id ?? i}`,
    text: `${a.corridor}: ${a.summary || a.rawText}`,
  }));

  const affectedFiles: ThreadSummaryFile[] = Array.from(
    new Map(
      (analysisResult?.matchedAlerts ?? []).map((a) => [
        a.corridor,
        {
          path: `corridors/${a.corridor.toLowerCase().replace(/\s+/g, '-')}.advisory`,
          status: (a.severity === 'Cancellation' ? 'deleted' : a.severity === 'Block' ? 'modified' : 'renamed') as ThreadSummaryFile['status'],
          messageId: 'diff',
        },
      ])
    ).values()
  );

  const activePackLabel = ADVISORY_PACKS.find((p) => p.id === activePack)?.title ?? 'Custom Feed';

  return (
    <div className="pb-20 print:pb-0">
      {/* PINNED STICKY HERO: Smart Routing + WorldMap stay stationary while scrolling */}
      <div className="sticky top-16 z-0 pt-6 sm:pt-10 pointer-events-none select-none print:hidden">
        <div className="max-w-7xl mx-auto text-center px-4 pb-6">
          <p className="font-bold text-3xl sm:text-4xl md:text-5xl text-black tracking-tight">
            Smart{' '}
            <span className="text-neutral-400">
              {'Routing'.split('').map((word, idx) => (
                <motion.span
                  key={idx}
                  className="inline-block"
                  initial={{ x: -10, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: 0.5, delay: idx * 0.04 }}
                >
                  {word}
                </motion.span>
              ))}
            </span>
          </p>
          <p className="text-base md:text-lg text-neutral-500 max-w-xl mx-auto pt-3 leading-relaxed">
            Suburban rail &amp; BEST corridor intelligence.
          </p>
        </div>

        <div className="relative w-full">
          <WorldMap
            dots={CORRIDOR_CONNECTIVITY_DOTS}
            lineColor="#0ea5e9"
            theme="light"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-b from-transparent via-white/75 to-white"
          />
        </div>
      </div>

      {/* SCROLLING FOREGROUND: Rises smoothly over the pinned hero with a vertical white gradient curtain */}
      <div className="relative z-10 -mt-[20%] pt-4 bg-[linear-gradient(to_bottom,rgba(255,255,255,0)_0px,rgba(255,255,255,0.92)_90px,#ffffff_170px)] print:mt-0 print:pt-0 print:bg-none">
        <div className="max-w-4xl mx-auto px-2 sm:px-4 print:max-w-none print:px-0">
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
        </div>

        {/* LOWER CORPORATE SECTIONS (Aligned cleanly to max-w-4xl, zero cards, motion components) */}
        <div className="max-w-4xl mx-auto px-2 sm:px-4 mt-14 space-y-12 print:hidden">
        {/* SECTION 1: Cohesive Corporate Fade-Up Cards for Impact Summary & Weather Mode */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          {/* Left (8 cols): Impact Summary Card */}
          {analysisResult && (
            <div
              ref={resultsCardRef}
              className="lg:col-span-8 bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_65%,rgba(255,255,255,0)_100%)] rounded-2xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      analysisResult.verdict === 'REROUTE NEEDED'
                        ? 'bg-rose-500/20'
                        : analysisResult.verdict === 'MINOR DELAY'
                          ? 'bg-amber-500/20'
                          : 'bg-emerald-500/20'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        analysisResult.verdict === 'REROUTE NEEDED'
                          ? 'bg-rose-600'
                          : analysisResult.verdict === 'MINOR DELAY'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                    />
                  </span>
                  <h3
                    ref={resultsHeadingRef}
                    tabIndex={-1}
                    className="text-sm font-bold text-slate-900 tracking-tight whitespace-nowrap"
                  >
                    Impact Summary
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide whitespace-nowrap shrink-0 ${
                      analysisResult.verdict === 'REROUTE NEEDED'
                        ? 'bg-rose-50 text-rose-700'
                        : analysisResult.verdict === 'MINOR DELAY'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {analysisResult.verdict}
                  </span>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onJumpView(4)}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold text-[#3563E9] hover:text-[#2563EB] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>View Disruption Diff &amp; Simulator</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>

              {analysisResult.apiError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="leading-snug">{analysisResult.apiError.message}</p>
                  </div>
                  {analysisResult.apiError.retryable && (
                    <button
                      type="button"
                      onClick={onAnalyze}
                      disabled={isLoading}
                      className="inline-flex items-center justify-center gap-1 shrink-0 px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/70 text-[11px] font-semibold text-amber-900 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>{isLoading ? 'Retrying...' : 'Retry'}</span>
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x sm:divide-slate-200/80">
                <div className="sm:pr-5">
                  <span className="block text-xs font-bold text-slate-900 mb-1">
                    Central Line Slow
                  </span>
                  <span className="block text-2xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
                    {analysisResult.estimatedDelay}
                  </span>
                </div>

                <div className="sm:px-5">
                  <span className="block text-xs font-bold text-slate-900 mb-1">
                    Central Line Fast
                  </span>
                  <span className="block text-xs font-medium text-slate-600 py-1.5">
                    Diverted to Slow
                  </span>
                </div>

                <div className="sm:pl-5">
                  <span className="block text-xs font-bold text-slate-900 mb-1">
                    Alternate Suggested
                  </span>
                  <span className="block text-xs font-semibold text-[#3563E9] py-1.5">
                    BEST Feeder · {origin}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Right (4 cols): Weather Mode Card with ChapterScrubber */}
          <div
            className={`${
              analysisResult ? 'lg:col-span-4' : 'lg:col-span-12'
            } bg-[linear-gradient(to_bottom,#f1f5f9_0%,#f8fafc_65%,rgba(255,255,255,0)_100%)] rounded-2xl p-6 flex flex-col justify-between space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <CloudRain className="w-4 h-4 text-[#3563E9]" aria-hidden="true" />
                <span className="text-sm font-bold text-slate-900 tracking-tight">
                  Weather Mode
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-white/90 text-[#3563E9] text-[10px] font-mono font-bold shadow-2xs">
                {WEATHER_CHAPTERS[weatherIndex]?.badge}
              </span>
              <span id="rain-mode-help" className="sr-only">
                {WEATHER_CHAPTERS[weatherIndex]?.description}
              </span>
            </div>

            <div className="flex items-start justify-between gap-3" aria-describedby="rain-mode-help">
              <div className="flex flex-col flex-1 min-w-0">
                {WEATHER_CHAPTERS.map((option) => {
                  const active = weatherMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setWeatherMode(option.id)}
                      className={`h-[26px] flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'font-bold text-[#3563E9]'
                          : 'font-medium text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <span className="truncate">{option.title}</span>
                      <span className={`text-[10px] font-mono tabular-nums ${active ? 'text-[#3563E9]' : 'text-slate-400'}`}>
                        {option.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              <ChapterScrubber
                chapters={WEATHER_CHAPTERS}
                side="left"
                rowHeight={26}
                restLength={16}
                peakLength={44}
                radius={2}
                currentIndex={weatherIndex}
                onSelect={(_, index) => {
                  const chosen = WEATHER_CHAPTERS[index];
                  if (chosen) setWeatherMode(chosen.id);
                }}
                label="Monsoon weather mode"
              />
            </div>

            <div className="min-h-[26px] flex flex-wrap gap-1.5">
              {affectedHubs.map(hub => (
                <span
                  key={hub.station}
                  title={hub.tooltip}
                  tabIndex={0}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap"
                >
                  <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>{hub.station}{hub.activeBufferMins > 0 ? ` +${hub.activeBufferMins}m` : ''}</span>
                </span>
              ))}
            </div>
          </div>
        </motion.section>

        {/* SECTION 2: Complete Advisory Feed powered by chatcn ThreadSummary */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: 'easeOut' }}
        >
          <ThreadSummary
            title="Advisory Feed"
            meta={`${activePackLabel} · ${analysisResult ? `${analysisResult.matchedCount} matched` : 'Ready'}`}
            status={isLoading ? 'loading' : 'done'}
            loadingText="Analyzing advisories"
            collapsedCount={3}
            onRegenerate={onAnalyze}
            onJump={() => onJumpView(4)}
            className="max-w-none"
            toolbar={
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5 mr-1">
                {ADVISORY_PACKS.map((pack) => {
                  const isSelected = activePack === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => selectAdvisoryPack(pack)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-white text-[#3563E9] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {pack.title}
                    </button>
                  );
                })}
              </div>
            }
            summary={parsedAdvisoryPoints}
            decisions={matchedDecisions}
            questions={filteredQuestions}
            files={affectedFiles}
            extraHiddenLabel="raw notice editor"
            extraPanelContent={
              <div className="space-y-2 pt-1">
                <label htmlFor="raw-advisory-editor" className="block text-[11px] font-medium text-slate-500">
                  Raw Advisory Input
                </label>
                <textarea
                  id="raw-advisory-editor"
                  rows={4}
                  aria-label="Raw transit advisory input"
                  value={rawAdvisoriesText}
                  onChange={(e) => setRawAdvisoriesText(e.target.value)}
                  className="w-full bg-slate-50 focus:bg-slate-100/80 rounded-xl p-3.5 text-xs font-mono text-slate-800 focus:outline-none leading-relaxed transition-colors"
                />
              </div>
            }
            actionBar={
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onJumpView(2)}
                  className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-[#3563E9] transition-colors cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#3563E9]" aria-hidden="true" />
                  <span>Interactive Map →</span>
                </button>

                <button
                  type="button"
                  onClick={onAnalyze}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-lg bg-[#3563E9] hover:bg-[#2563EB] disabled:opacity-60 text-white font-semibold text-xs transition-colors inline-flex items-center space-x-1.5 cursor-pointer"
                >
                  {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                  <span>{isLoading ? 'Analyzing...' : 'Run Full Diff Analysis'}</span>
                </button>
              </div>
            }
          />
        </motion.section>
        </div>
      </div>
    </div>
  );
};
