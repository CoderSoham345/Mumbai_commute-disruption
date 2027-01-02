/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';
import { useOutsideClick } from '../hooks/useOutsideClick';
import { CROWD_DISCLAIMER, type CrowdLevel } from '../utils/crowdComfort';

const LEVEL_NOTES: { level: CrowdLevel; note: string }[] = [
  { level: 'Low', note: 'Seats likely, even by the doors.' },
  { level: 'Moderate', note: 'Standing room in the aisles, doors still reachable.' },
  { level: 'High', note: 'Packed coaches; expect to let one or two go past.' },
];

export const CROWD_LEVEL_INFO_ID = 'crowd-level-info';

/**
 * The (i) beside the crowd filter. Says plainly that the badges are estimated
 * from the timetable and the advisories on screen, not read from sensors.
 */
export const CrowdLevelInfo: React.FC = () => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useOutsideClick(wrapperRef, () => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <span ref={wrapperRef} className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={CROWD_LEVEL_INFO_ID}
        aria-label="How crowd levels are estimated"
        title="How crowd levels are estimated"
        onClick={() => setOpen((value) => !value)}
        className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-700/80 bg-[#0b0f19] text-slate-400 transition-colors hover:border-indigo-500/60 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <Info className="h-3.5 w-3.5" aria-hidden={true} />
      </button>

      {open && (
        <div
          id={CROWD_LEVEL_INFO_ID}
          role="dialog"
          aria-label="How crowd levels are estimated"
          className="absolute right-0 top-8 z-50 w-72 rounded-2xl border border-slate-700/70 bg-[#0f172a]/95 p-3 text-[11px] leading-relaxed text-slate-300 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-slate-100">How we estimate crowd</p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
              }}
              aria-label="Close crowd level explanation"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-3 w-3" aria-hidden={true} />
            </button>
          </div>
          <p className="mb-2">{CROWD_DISCLAIMER}</p>
          <dl className="space-y-1.5">
            {LEVEL_NOTES.map(({ level, note }) => (
              <div key={level} className="flex gap-2">
                <dt className="w-16 shrink-0 font-bold text-slate-200">{level}</dt>
                <dd className="min-w-0 flex-1">{note}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 border-t border-slate-700/60 pt-2 text-slate-400">
            Peak-hour curves, corridor type and any active disruption penalty feed the estimate, so it moves as the
            advisories above change.
          </p>
        </div>
      )}
    </span>
  );
};
