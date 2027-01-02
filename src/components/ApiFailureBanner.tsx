/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, RefreshCw, Timer, ZapOff } from 'lucide-react';
import type { AnalyzeApiError } from '../types/commute';

export interface ApiFailureBannerProps {
  /** The failure the analyzer reported, or null when the last analysis was clean. */
  error: AnalyzeApiError | null;
  isRetrying?: boolean;
  onRetry: () => void;
}

type BannerStyle = {
  containerClass: string;
  iconClass: string;
  retryClass: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  title: string;
};

const BANNER_STYLES: Record<AnalyzeApiError['kind'], BannerStyle> = {
  validation: {
    containerClass: 'bg-rose-950/60 border-rose-500/35 text-rose-100',
    iconClass: 'text-rose-400',
    retryClass: 'border-rose-400/40 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100',
    Icon: AlertTriangle,
    title: 'The route could not be checked',
  },
  'rate-limit': {
    containerClass: 'bg-amber-950/60 border-amber-500/35 text-amber-100',
    iconClass: 'text-amber-400',
    retryClass: 'border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100',
    Icon: Timer,
    title: 'Too many requests',
  },
  server: {
    containerClass: 'bg-amber-950/55 border-amber-500/30 text-amber-100',
    iconClass: 'text-amber-400',
    retryClass: 'border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100',
    Icon: AlertTriangle,
    title: 'Showing local results',
  },
  malformed: {
    containerClass: 'bg-slate-900/80 border-slate-600/60 text-slate-200',
    iconClass: 'text-slate-400',
    retryClass: 'border-slate-500/50 bg-slate-700/40 hover:bg-slate-700/60 text-slate-100',
    Icon: AlertTriangle,
    title: 'Unexpected response',
  },
  network: {
    containerClass: 'bg-slate-900/80 border-slate-600/60 text-slate-200',
    iconClass: 'text-slate-400',
    retryClass: 'border-slate-500/50 bg-slate-700/40 hover:bg-slate-700/60 text-slate-100',
    Icon: ZapOff,
    title: 'Cannot reach the analysis service',
  },
};

/**
 * Tells the commuter when the backend analysis failed and the planner fell back
 * to local results, instead of leaving a silently different verdict on screen.
 */
export const ApiFailureBanner: React.FC<ApiFailureBannerProps> = ({
  error,
  isRetrying = false,
  onRetry,
}) => {
  if (!error) return null;
  const style = BANNER_STYLES[error.kind] ?? BANNER_STYLES.malformed;
  const { Icon } = style;

  return (
    <div
      role="alert"
      className={`mx-auto mt-3 flex w-full max-w-[1440px] items-start gap-3 rounded-2xl border px-4 py-3 shadow-lg ${style.containerClass}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`} aria-hidden={true} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold">{style.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed opacity-90">{error.message}</p>
      </div>
      {error.retryable && (
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${style.retryClass}`}
        >
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`} aria-hidden={true} />
            {isRetrying ? 'Retrying' : 'Retry'}
          </span>
        </button>
      )}
    </div>
  );
};
