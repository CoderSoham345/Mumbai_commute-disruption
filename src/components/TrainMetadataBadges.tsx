/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Snowflake } from 'lucide-react';
import type { ScheduleRow, TrainMetadataTag } from '../types/commute';

const TAG_STYLES: Record<TrainMetadataTag, { className: string; title: string }> = {
  '12-Car': {
    className: 'bg-slate-900/90 text-slate-300 border-slate-700',
    title: '12-car suburban rake',
  },
  '15-Car': {
    className: 'bg-indigo-950/70 text-indigo-300 border-indigo-800',
    title: '15-car high-capacity rake',
  },
  'AC Local': {
    className: 'bg-sky-950/70 text-sky-300 border-sky-800',
    title: 'Air-conditioned local service',
  },
  'Ladies Special': {
    className: 'bg-fuchsia-950/70 text-fuchsia-300 border-fuchsia-800',
    title: 'Ladies Special departure',
  },
};

/**
 * Resolves unique metadata tags for a schedule row, including 'AC Local' when
 * `trainType` is `'AC Local'`.
 */
export function getScheduleMetadataTags(
  schedule: Pick<ScheduleRow, 'mode' | 'trainType' | 'metadataTags'>,
): TrainMetadataTag[] {
  const tags: TrainMetadataTag[] = [];
  if (schedule.metadataTags) {
    for (const tag of schedule.metadataTags) {
      if (!tags.includes(tag)) tags.push(tag);
    }
  }
  if (schedule.mode === 'Train' && schedule.trainType === 'AC Local' && !tags.includes('AC Local')) {
    tags.push('AC Local');
  }
  return tags;
}

interface TrainMetadataBadgesProps {
  schedule: Pick<ScheduleRow, 'mode' | 'trainType' | 'metadataTags'>;
  className?: string;
}

/** Compact, wrapping metadata badges for Live Schedules and Step 2 route cards. */
export const TrainMetadataBadges: React.FC<TrainMetadataBadgesProps> = ({ schedule, className = '' }) => {
  const tags = getScheduleMetadataTags(schedule);
  if (tags.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`.trim()}>
      {tags.map((tag) => {
        const style = TAG_STYLES[tag];
        return (
          <span
            key={tag}
            title={style.title}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-bold leading-none whitespace-nowrap ${style.className}`}
          >
            {tag === 'AC Local' && <Snowflake className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
            <span>{tag}</span>
          </span>
        );
      })}
    </div>
  );
};
