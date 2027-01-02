/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getAdvisoryAge, isStaleAdvisory, type AdvisoryTimelineEntry } from '../utils/advisoryTimeline';

interface AdvisoryTimelineProps {
  entries: readonly AdvisoryTimelineEntry[];
  nowMs: number;
  onClearStale: () => void;
}

export const AdvisoryTimeline: React.FC<AdvisoryTimelineProps> = ({ entries, nowMs, onClearStale }) => {
  const { t } = useI18n();
  const newestFirst = [...entries].sort((a, b) => b.timestampMs - a.timestampMs);
  const staleCount = entries.filter((entry) => isStaleAdvisory(entry, nowMs)).length;

  const ageLabel = (timestampMs: number) => {
    const age = getAdvisoryAge(timestampMs, nowMs);
    if (age.unit === 'now') return t('workbench.advisory.ageNow');
    return t(age.unit === 'minutes' ? 'workbench.advisory.ageMinutes' : 'workbench.advisory.ageHours', { count: age.count });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="advisory-timeline-title" className="text-xs font-bold text-slate-300">{t('workbench.advisory.timelineTitle')}</h3>
        <button
          type="button"
          onClick={onClearStale}
          disabled={staleCount === 0}
          className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#1f2937] hover:bg-slate-700 text-rose-300 border border-slate-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-[#1f2937]"
        >
          {staleCount > 0 ? t('workbench.advisory.clearStaleCount', { count: staleCount }) : t('workbench.advisory.clearStale')}
        </button>
      </div>
      {newestFirst.length === 0 ? (
        <p className="text-xs text-slate-400">{t('workbench.advisory.timelineEmpty')}</p>
      ) : (
        <ul aria-labelledby="advisory-timeline-title" className="max-h-40 overflow-y-auto space-y-1.5">
          {newestFirst.map((entry, index) => (
            <li key={`${index}-${entry.text}`} className="flex items-start justify-between gap-3 text-xs">
              <span title={entry.text} className="min-w-0 truncate text-slate-300">{entry.text}</span>
              <time
                dateTime={new Date(entry.timestampMs).toISOString()}
                className={`shrink-0 inline-flex items-center gap-1 ${isStaleAdvisory(entry, nowMs) ? 'text-rose-300' : 'text-slate-400'}`}
              >
                <Clock aria-hidden="true" className="w-3 h-3" />
                {ageLabel(entry.timestampMs)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
