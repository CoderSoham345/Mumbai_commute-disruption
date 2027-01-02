/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import { CORRIDOR_CHIP_LABELS, type MapCorridor } from '../utils/corridorFilter';
import type { CorridorHealthItem, CorridorHealthStatus } from '../utils/corridorHealth';

const STATUS_STYLES: Record<CorridorHealthStatus, { dot: string; text: string }> = {
  Normal: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
  Delayed: { dot: 'bg-amber-400', text: 'text-amber-300' },
  Disrupted: { dot: 'bg-rose-500', text: 'text-rose-300' },
};

interface CorridorHealthStripProps {
  health: readonly CorridorHealthItem[];
  onSelectCorridor: (corridor: MapCorridor) => void;
}

export const CorridorHealthStrip: React.FC<CorridorHealthStripProps> = ({ health, onSelectCorridor }) => {
  const { t } = useI18n();

  return (
    <div className="border-t border-slate-800/60 bg-[#0b0f19]/50">
      <div
        role="group"
        aria-label={t('navbar.corridorHealth.ariaLabel')}
        className="mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6 lg:px-8 py-1.5 flex items-center gap-1.5 overflow-x-auto scrollbar-none"
      >
        {health.map(({ corridor, status }) => {
          const label = CORRIDOR_CHIP_LABELS[corridor];
          const statusLabel = t(`navbar.corridorHealth.status.${status.toLowerCase()}`);
          const styles = STATUS_STYLES[status];
          return (
            <button
              key={corridor}
              type="button"
              onClick={() => onSelectCorridor(corridor)}
              title={`${label}: ${statusLabel}`}
              aria-label={`${label}: ${statusLabel}`}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-700/80 bg-[#111827]/80 px-2.5 py-1 text-[10px] font-bold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${styles.dot}`} />
              <span>{label}</span>
              <span className={`text-[9px] font-semibold ${styles.text}`}>{statusLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
