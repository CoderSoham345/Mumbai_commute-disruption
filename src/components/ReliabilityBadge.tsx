import React, { useId, useState } from 'react';
import type { ReliabilityScore } from '../utils/reliability';

const STYLES: Record<ReliabilityScore['level'], string> = {
  'High Reliability': 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Moderate: 'bg-amber-100 text-amber-900 border-amber-300',
  Risky: 'bg-rose-100 text-rose-800 border-rose-300',
};

export const ReliabilityBadge: React.FC<{ reliability: ReliabilityScore }> = ({ reliability }) => {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const { score, level, breakdown } = reliability;

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={tooltipId}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
        className={`px-2 py-0.5 rounded-full border font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${STYLES[level]}`}
      >
        {level} · {score}/100
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`absolute left-0 top-full z-20 w-56 pt-1 ${open ? 'block' : 'hidden'}`}
      >
        <span className="block rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700 shadow-lg">
          <span className="block font-bold text-slate-900">Starts at 100</span>
          {breakdown.length === 0 && <span className="block">No deductions</span>}
          {breakdown.map((item) => (
            <span key={item.label} className="flex justify-between gap-2">
              <span>{item.label}</span>
              <span className="font-mono">−{item.points}</span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
};
