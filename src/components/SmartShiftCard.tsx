/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock } from 'lucide-react';
import type { ShiftSuggestion } from '../utils/shiftSuggestion';

interface SmartShiftCardProps {
  travelTime: string;
  suggestion: ShiftSuggestion;
  onShift: (departureTime: string) => void;
}

export const SmartShiftCard: React.FC<SmartShiftCardProps> = ({ travelTime, suggestion, onShift }) => {
  const { offsetMinutes, departureTime, from, to } = suggestion;
  const delta = offsetMinutes < 0 ? `-${-offsetMinutes} min earlier` : `+${offsetMinutes} min later`;

  return (
    <section
      aria-label="Smart Shift Suggestion"
      className="p-4 rounded-2xl bg-[linear-gradient(to_bottom,#ecfdf5_0%,#f0fdf4_70%,rgba(255,255,255,0.6)_100%)] border border-emerald-200/80 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center space-x-3">
        <Clock className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
        <div>
          <strong className="block font-bold text-slate-900">Smart Shift Suggestion: {delta}</strong>
          <span className="block text-slate-600">
            Leave at {departureTime} instead of {travelTime}
          </span>
          <span className="block text-slate-600">
            Estimated crowd:{' '}
            <strong className="text-slate-900">
              {from} <span aria-hidden="true">→</span><span className="sr-only">to</span> {to}
            </strong>
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onShift(departureTime)}
        aria-label={`Shift Departure to ${departureTime}`}
        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
      >
        Shift Departure
      </button>
    </section>
  );
};
