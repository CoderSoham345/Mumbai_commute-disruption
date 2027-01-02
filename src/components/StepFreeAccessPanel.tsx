import React from 'react';
import { Accessibility, CheckCircle2, CircleHelp, TriangleAlert } from 'lucide-react';
import type { StepFreeAccessGuidance, StepFreeAccessStatus } from '../types/commute';

interface StepFreeAccessPanelProps {
  guidance: StepFreeAccessGuidance[] | undefined;
}

const STATUS_LABELS: Record<StepFreeAccessStatus, string> = {
  accessible: 'Verified accessible',
  partial: 'Partial / limited',
  unavailable: 'Unavailable',
  unknown: 'Unknown',
};

const STATUS_CLASSES: Record<StepFreeAccessStatus, string> = {
  accessible: 'border-emerald-800 bg-emerald-950/60 text-emerald-200',
  partial: 'border-amber-800 bg-amber-950/60 text-amber-200',
  unavailable: 'border-rose-800 bg-rose-950/60 text-rose-200',
  unknown: 'border-slate-700 bg-slate-900/80 text-slate-300',
};

export const StepFreeAccessPanel: React.FC<StepFreeAccessPanelProps> = ({ guidance }) => {
  if (!guidance || guidance.length === 0) return null;

  return (
    <section
      aria-labelledby="step-free-access-heading"
      className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl border border-slate-800 p-4 shadow-xl"
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300">
          <Accessibility className="w-4 h-4" />
        </div>
        <div>
          <h3 id="step-free-access-heading" className="text-xs font-black text-white">
            Step-Free Access
          </h3>
          <p className="text-[10px] text-slate-400">Origin, destination, and transfer stations</p>
        </div>
      </div>

      <ul className="space-y-2">
        {guidance.map((item) => (
          <li
            key={`${item.role}-${item.station}`}
            className={`rounded-xl border p-3 ${STATUS_CLASSES[item.status]}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">{item.station}</div>
                <div className="text-[10px] uppercase tracking-wide opacity-70">{item.role}</div>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-black">
                {item.status === 'accessible'
                  ? <CheckCircle2 className="w-3.5 h-3.5" />
                  : item.status === 'unknown'
                    ? <CircleHelp className="w-3.5 h-3.5" />
                    : <TriangleAlert className="w-3.5 h-3.5" />}
                {STATUS_LABELS[item.status]}
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed opacity-90">{item.note}</p>
            {item.status !== 'unknown' && item.source && (
              <div className="mt-2 text-[10px] leading-relaxed opacity-75">
                {item.sourceUrl ? (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2"
                  >
                    {item.source}
                  </a>
                ) : item.source}
                {item.lastVerified && <span> · Last verified {item.lastVerified}</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
