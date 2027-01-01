/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock } from 'lucide-react';
import type { ShiftSuggestion } from '../utils/shiftSuggestion';
import { useI18n } from '../i18n/I18nContext';

interface SmartShiftCardProps {
  travelTime: string;
  suggestion: ShiftSuggestion;
  onShift: (departureTime: string) => void;
}

export const SmartShiftCard: React.FC<SmartShiftCardProps> = ({ travelTime, suggestion, onShift }) => {
  const { t } = useI18n();
  const { offsetMinutes, departureTime, from, to } = suggestion;
  const delta =
    offsetMinutes < 0
      ? t('planner.smartShift.earlier', { mins: -offsetMinutes })
      : t('planner.smartShift.later', { mins: offsetMinutes });

  return (
    <section
      aria-label={t('planner.smartShift.ariaLabel')}
      className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-800 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center space-x-3">
        <Clock className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
        <div>
          <strong className="block font-bold text-emerald-200">{t('planner.smartShift.heading', { delta })}</strong>
          <span className="block text-slate-300">
            {t('planner.smartShift.leaveInstead', { departure: departureTime, current: travelTime })}
          </span>
          <span className="block text-slate-300">
            {t('planner.smartShift.estimatedCrowd')}{' '}
            <strong className="text-white">
              {from} <span aria-hidden="true">→</span><span className="sr-only">{t('planner.smartShift.toSrOnly')}</span> {to}
            </strong>
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onShift(departureTime)}
        aria-label={t('planner.smartShift.buttonAria', { departure: departureTime })}
        className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
      >
        {t('planner.smartShift.button')}
      </button>
    </section>
  );
};
