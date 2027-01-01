/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Flame, ShieldCheck, Trash2 } from 'lucide-react';
import { LockedTripEntry, summarizeWeeklyCommute } from '../utils/commuteHistory';
import { useI18n } from '../i18n/I18nContext';

interface WeeklyCommuteSnapshotProps {
  history: readonly LockedTripEntry[];
  onClearHistory: () => void;
  nowMs?: number;
}

export const WeeklyCommuteSnapshot: React.FC<WeeklyCommuteSnapshotProps> = ({
  history,
  onClearHistory,
  nowMs,
}) => {
  const { t } = useI18n();
  const [isExpanded, setIsExpanded] = useState(true);
  const summary = useMemo(() => summarizeWeeklyCommute(history, nowMs), [history, nowMs]);

  return (
    <section
      aria-label={t('workbench.weeklySnapshot.ariaLabel')}
      className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl border border-slate-800 p-4 shadow-xl space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-controls="weekly-commute-snapshot-body"
          className="flex-1 flex items-center justify-between gap-2 text-left rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="p-1.5 rounded-xl bg-indigo-500/20 text-indigo-400 shrink-0">
              <Calendar className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-bold text-white truncate">
                {t('workbench.weeklySnapshot.title')}
              </span>
              <span className="block text-[11px] text-slate-400 truncate">
                {t('workbench.weeklySnapshot.subtitle')}
              </span>
            </span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/60 border border-amber-700/50 text-[10px] font-bold text-amber-300">
              <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
              <span>{t('workbench.weeklySnapshot.streakBadge', { days: summary.commuteStreakDays })}</span>
            </span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      {isExpanded && (
        <div id="weekly-commute-snapshot-body" className="space-y-3 pt-1 border-t border-slate-800/80">
          {summary.totalTrips === 0 ? (
            <p className="text-xs text-slate-400 leading-relaxed pt-1">
              {t('workbench.weeklySnapshot.emptyState')}
            </p>
          ) : (
            <dl className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="col-span-2 rounded-2xl bg-[#0b0f19] border border-slate-800 p-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('workbench.weeklySnapshot.topCorridorLabel')}
                </dt>
                <dd className="mt-0.5 font-bold text-white truncate">
                  {summary.topCorridor}
                </dd>
              </div>

              <div className="rounded-2xl bg-[#0b0f19] border border-slate-800 p-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('workbench.weeklySnapshot.plannedTripsLabel')}
                </dt>
                <dd className="mt-0.5 font-mono font-bold text-indigo-300 text-sm">
                  {summary.totalTrips}
                </dd>
              </div>

              <div className="rounded-2xl bg-[#0b0f19] border border-slate-800 p-2.5">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t('workbench.weeklySnapshot.minutesSavedLabel')}
                </dt>
                <dd className="mt-0.5 font-mono font-bold text-emerald-300 text-sm">
                  {t('workbench.weeklySnapshot.minutesSavedValue', { mins: summary.minutesSaved })}
                </dd>
              </div>

              <div className="col-span-2 rounded-2xl bg-[#0b0f19] border border-slate-800 px-2.5 py-2 flex items-center justify-between text-[11px]">
                <dt className="text-slate-400 font-semibold">
                  {t('workbench.weeklySnapshot.peakSplitLabel')}
                </dt>
                <dd className="font-mono font-bold text-slate-200">
                  {t('workbench.weeklySnapshot.peakSplitValue', {
                    peak: summary.peakTrips,
                    offPeak: summary.offPeakTrips,
                  })}
                </dd>
              </div>
            </dl>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{t('workbench.weeklySnapshot.localOnlyNote')}</span>
            </span>

            <button
              type="button"
              onClick={onClearHistory}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-700 bg-[#1f2937] hover:bg-rose-950/60 hover:border-rose-700/60 text-[11px] font-semibold text-rose-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500 shrink-0"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>{t('workbench.weeklySnapshot.clearHistory')}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
