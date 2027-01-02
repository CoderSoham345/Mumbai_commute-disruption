/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { AnalysisResult, CorridorType, MatchedAdvisory, SeverityType, TimeShiftOption } from '../types/commute';
import { MergedNoticesNote } from './MergedNoticesNote';
import { BestFeederStatusPanel, ShareCalendarExport } from './SimulatorVerdictPanel';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import { formatDiffSummary, getRouteOptionDelta, getScheduleDelta } from '../utils/diffSummary';
import { getReliabilityScore } from '../utils/reliability';
import { ReliabilityBadge } from './ReliabilityBadge';

const CORRIDOR_FILTERS: CorridorType[] = ['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST', 'General'];
const SEVERITY_FILTERS: SeverityType[] = ['Block', 'Cancellation', 'Diversion', 'Delay', 'Maintenance', 'General'];

export type AdvisoryImpact = 'High' | 'Medium' | 'Low';
export type AdvisoryImpactFilter = 'All' | AdvisoryImpact;
export const IMPACT_FILTERS: AdvisoryImpactFilter[] = ['All', 'High', 'Medium', 'Low'];

export function getAdvisoryImpact(severity: SeverityType): AdvisoryImpact {
  if (severity === 'Block' || severity === 'Cancellation') return 'High';
  if (severity === 'Diversion' || severity === 'Delay') return 'Medium';
  return 'Low';
}

export function filterMatchedAlerts(
  alerts: MatchedAdvisory[],
  corridors: CorridorType[],
  severities: SeverityType[],
  impactFilter: AdvisoryImpactFilter = 'All',
  highImpactOnly = false,
): MatchedAdvisory[] {
  return alerts.filter(
    (alert) =>
      (corridors.length === 0 || corridors.includes(alert.corridor)) &&
      (severities.length === 0 || severities.includes(alert.severity)) &&
        (impactFilter === 'All' || getAdvisoryImpact(alert.severity) === impactFilter) &&
        (!highImpactOnly || getAdvisoryImpact(alert.severity) === 'High'),
  );
}

interface DiffSimulatorViewProps {
  onFiltersReset?: () => void;
  analysisResult: AnalysisResult;
  selectedTimeShift: TimeShiftOption | null;
  onSelectTimeShift: (shift: TimeShiftOption) => void;
  onUseBestTimeShiftInPing: () => void;
  origin: string;
  destination: string;
  departureTime: string;
  scheduledDate?: string | null;
  onScheduledDateChange?: (date: string | null) => void;
}

export const DiffSimulatorView: React.FC<DiffSimulatorViewProps> = ({
  onFiltersReset,
  analysisResult,
  selectedTimeShift,
  onSelectTimeShift,
  origin,
  destination,
  departureTime,
  scheduledDate,
  onScheduledDateChange,
}) => {
  const [sliderVal, setSliderVal] = useState(50);
  const [selectedCorridors, setSelectedCorridors] = useState<CorridorType[]>([]);
  const [selectedSeverities, setSelectedSeverities] = useState<SeverityType[]>([]);
  const [impactFilter, setImpactFilter] = useState<AdvisoryImpactFilter>('All');
  const [highImpactOnly, setHighImpactOnly] = useState(false);
  const [diffCopied, setDiffCopied] = useState(false);
  const [diffCopyError, setDiffCopyError] = useState('');
  const copyTimerRef = useRef<number | null>(null);
  const copyRequestRef = useRef(0);
  const isMountedRef = useRef(true);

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

  const handleCopyDiffSummary = async () => {
    const requestId = ++copyRequestRef.current;
    setDiffCopied(false);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setDiffCopyError('');

    const summary = formatDiffSummary(analysisResult, origin, destination);
    const result = await copyTextToClipboard(summary);
    if (!isMountedRef.current || requestId !== copyRequestRef.current) return;

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    if (result.ok) {
      setDiffCopied(true);
      copyTimerRef.current = window.setTimeout(() => {
        if (!isMountedRef.current || requestId !== copyRequestRef.current) return;
        setDiffCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } else {
      setDiffCopied(false);
      setDiffCopyError(COPY_ERROR_MESSAGE);
    }
  };

  const matchedAlerts = analysisResult.matchedAlerts;
  const hasActiveFilters = selectedCorridors.length > 0 || impactFilter !== 'All' || highImpactOnly || selectedSeverities.length > 0;
  const visibleAlerts = filterMatchedAlerts(matchedAlerts, selectedCorridors, selectedSeverities, impactFilter, highImpactOnly);

  const toggleFilter = <T extends string>(current: T[], value: T, setter: React.Dispatch<React.SetStateAction<T[]>>) =>
    setter(current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);

  const handleResetFilters = () => {
    onFiltersReset?.();
    setSelectedCorridors([]);
    setSelectedSeverities([]);
    setImpactFilter('All');
    setHighImpactOnly(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12">

      {/* COLUMN 1: MATCHED DISRUPTION DIFF (col-span-4) */}
      <section className="lg:col-span-4 space-y-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">MATCHED DISRUPTION DIFF</h3>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[11px] font-bold text-[#2563EB] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] rounded"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl space-y-4">
          <div className="space-y-2.5">
            <div role="group" aria-label="Filter disruptions by corridor" className="flex flex-wrap gap-1.5">
              {CORRIDOR_FILTERS.map((corridor) => {
                const active = selectedCorridors.includes(corridor);
                return (
                  <button
                    key={corridor}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFilter(selectedCorridors, corridor, setSelectedCorridors)}
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                      active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {corridor}
                  </button>
                );
              })}
            </div>

            <div role="group" aria-label="Filter advisories by impact" className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Impact</span>
            {IMPACT_FILTERS.map((impact) => (
              <button key={impact} type="button" aria-pressed={impactFilter === impact} onClick={() => setImpactFilter(impact)} className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${impactFilter === impact ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'}`}>{impact}</button>
            ))}
            <button type="button" aria-pressed={highImpactOnly} onClick={() => setHighImpactOnly((value) => !value)} className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${highImpactOnly ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'}`}>High Impact Only</button>
          </div>
          <div role="group" aria-label="Filter disruptions by severity" className="flex flex-wrap gap-1.5">
              {SEVERITY_FILTERS.map((severity) => {
                const active = selectedSeverities.includes(severity);
                return (
                  <button
                    key={severity}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFilter(selectedSeverities, severity, setSelectedSeverities)}
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {severity}
                  </button>
                );
              })}
            </div>
          </div>

          <MergedNoticesNote count={analysisResult.duplicatesMerged} />

          {matchedAlerts.length === 0 ? (
            <p role="status" aria-live="polite" aria-atomic="true" className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs font-semibold text-slate-600">
              No matched disruptions for this route and time window.
            </p>
          ) : visibleAlerts.length === 0 ? (
            <p role="status" aria-live="polite" aria-atomic="true" className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs font-bold text-slate-800">
              No disruptions match your filters
            </p>
          ) : (
            <div className="space-y-4">
              {visibleAlerts.map((alert) => {
                const isSevere = alert.severity === 'Block' || alert.severity === 'Cancellation';
                const isCaution = alert.severity === 'Diversion' || alert.severity === 'Delay';
                const hasSegment = Boolean(alert.affectedSegment?.from?.trim() || alert.affectedSegment?.to?.trim());
                const corridorLabel = alert.corridor === 'BEST' ? 'BEST Bus' : alert.corridor === 'General' ? 'General' : `${alert.corridor} Line`;
                const detailText = alert.rawText?.trim();
                const summaryText = alert.summary?.trim() || detailText || 'Details currently unavailable — check official updates.';
                const matchReason = alert.matchReason?.trim();

                return (
                  <article key={alert.id} className="min-h-40 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900">
                        {corridorLabel}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isSevere ? 'bg-rose-100 text-rose-800' : isCaution ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {alert.severity} · {getAdvisoryImpact(alert.severity)} Impact
                        </span>
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full ${isSevere ? 'bg-rose-600 animate-pulse' : isCaution ? 'bg-amber-500' : 'bg-slate-400'}`}
                        />
                      </div>
                    </div>

                    <p className={`min-h-10 text-xs font-bold leading-5 ${isSevere ? 'text-rose-700' : isCaution ? 'text-amber-800' : 'text-slate-700'}`}>
                      {summaryText}
                    </p>

                    {detailText && detailText !== summaryText && (
                      <p className="text-[11px] text-slate-600 leading-relaxed">{detailText}</p>
                    )}

                    {hasSegment && (
                      <div className="p-2 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] flex items-center justify-between gap-2">
                        <span>{alert.affectedSegment.from?.trim() || '—'}</span>
                        <span className={isSevere ? 'text-rose-400' : isCaution ? 'text-amber-400' : 'text-slate-400'}>--- X ---</span>
                        <span>{alert.affectedSegment.to?.trim() || '—'}</span>
                      </div>
                    )}

                    {matchReason && (
                      <p className="text-[10px] text-slate-500">{matchReason}</p>
                    )}

                    {alert.timeWindow.isSpecified && (
                      <span className="text-[10px] text-slate-400 block pt-1">
                        Parsed Times: {alert.timeWindow.start} -- {alert.timeWindow.end}
                      </span>
                    )}
                  </article>
                );
              })}
            </div>
          )}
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
                  <span className={`font-bold text-xs ${shift.status === 'Avoids Block' ? 'text-emerald-700' : shift.status === 'Minor Impact' ? 'text-amber-700' : 'text-rose-700'}`}>
                    {shift.status === 'Avoids Block' ? '✓ AVOID MEGA-BLOCK' : shift.status === 'Minor Impact' ? '⚠ MONSOON DELAY RISK' : '✕ HITS MEGA-BLOCK'}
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
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider">RANKED ROUTE OPTIONS</h3>
          <button
            type="button"
            onClick={() => void handleCopyDiffSummary()}
            aria-label={diffCopied ? 'Diff summary copied' : 'Copy diff summary'}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors shrink-0 ${
              diffCopied
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {diffCopied ? <Check className="w-3 h-3" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
            <span>{diffCopied ? 'Copied!' : 'Copy Diff Summary'}</span>
          </button>
        </div>

        {diffCopyError && (
          <p role="alert" className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {diffCopyError}
          </p>
        )}

        <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl space-y-3">
          {analysisResult.reroutes.map((route, idx) => {
            const delta = getRouteOptionDelta(route, analysisResult.feederRoutes);
            return (
              <div
                key={route.name}
                className={`p-3.5 rounded-2xl border space-y-1.5 text-xs transition-opacity ${
                  !delta.hasChange
                    ? 'bg-slate-50/70 border-slate-200/70'
                    : idx === 0
                    ? 'bg-sky-50/90 border-sky-300 ring-1 ring-sky-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-bold ${delta.hasChange ? 'text-slate-900' : 'text-slate-600'}`}>#{idx + 1} {route.name}</span>
                  <span className={`font-mono font-bold ${delta.hasChange ? 'text-slate-800' : 'text-slate-500'}`}>{route.travelTimeMins}m</span>
                </div>
                <div className="text-[10px]">
                  <ReliabilityBadge reliability={getReliabilityScore(route, analysisResult)} />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {delta.delayMins > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold">
                      +{delta.delayMins}m
                    </span>
                  )}
                  {delta.statusPill === 'Rerouted' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-bold">
                      Rerouted
                    </span>
                  )}
                  {delta.statusPill === 'Curtailed' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold">
                      Curtailed
                    </span>
                  )}
                  {!delta.hasChange && (
                    <span className="font-semibold text-slate-500">Unchanged</span>
                  )}
                  <span className="text-slate-500 ml-auto">Exposure: {route.disruptionExposure}</span>
                </div>
                {delta.skippedStops.length > 0 && (
                  <p className="text-[10px] font-semibold text-amber-900">
                    Skipped: {delta.skippedStops.join(', ')}
                  </p>
                )}
                <p className="text-[11px] text-slate-600 leading-snug">{route.tradeOff}</p>
              </div>
            );
          })}

          {analysisResult.schedules.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Schedule Deltas</h4>
              <ul className="space-y-1.5">
                {analysisResult.schedules.map((row) => {
                  const delta = getScheduleDelta(row);
                  return (
                    <li
                      key={row.id}
                      className={`p-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-1.5 ${
                        delta.hasChange
                          ? 'bg-slate-50 border-slate-300 text-slate-800'
                          : 'bg-slate-50/60 border-slate-200/70 text-slate-500 opacity-65'
                      }`}
                    >
                      <span className="font-semibold truncate">{row.lineOrRoute}</span>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {delta.durationDeltaMins > 0 && delta.baseDurationMins !== null && delta.adjustedDurationMins !== null ? (
                          <>
                            <span className="font-mono text-[10px] text-slate-500">{delta.baseDurationMins}m → {delta.adjustedDurationMins}m</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                              +{delta.durationDeltaMins}m
                            </span>
                          </>
                        ) : (
                          <span className="font-mono text-[10px]">
                            {delta.adjustedDurationMins !== null ? `${delta.adjustedDurationMins}m` : '—'}
                          </span>
                        )}
                        {delta.statusPill === 'Cancelled' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-bold">
                            Cancelled
                          </span>
                        )}
                        {delta.statusPill === 'Diverted' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-bold">
                            Diverted
                          </span>
                        )}
                        {delta.statusPill === 'Curtailed' && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            Curtailed
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="lg:col-span-12">
        <BestFeederStatusPanel analysisResult={analysisResult} />
      </section>

      <section className="lg:col-span-12">
        <ShareCalendarExport
          analysisResult={analysisResult}
          origin={origin}
          destination={destination}
          selectedTimeShift={selectedTimeShift}
          departureTime={departureTime}
          scheduledDate={scheduledDate}
          onScheduledDateChange={onScheduledDateChange}
        />
      </section>

    </div>
  );
};
