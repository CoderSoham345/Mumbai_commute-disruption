import React, { useEffect, useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw, WifiOff, X } from 'lucide-react';
import type { HealthIssueKind } from '../hooks/useHealthCheck';

export interface HealthBannerProps {
  issueKind: HealthIssueKind | null;
  isRetrying: boolean;
  lastError: string | null;
  lastIngestIST?: string | null;
  onRetry: () => void;
}

const BANNER_CONTENT: Record<
  HealthIssueKind,
  {
    message: string;
    containerClass: string;
    iconClass: string;
    retryClass: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  'browser-offline': {
    message: "You're offline — using local fallback data.",
    containerClass: 'bg-rose-950/60 border-rose-500/35 text-rose-100',
    iconClass: 'text-rose-400',
    retryClass: 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-100 focus-visible:ring-rose-400',
    Icon: WifiOff,
  },
  'service-unavailable': {
    message: 'Live service status unavailable — using local fallback data.',
    containerClass: 'bg-amber-950/60 border-amber-500/35 text-amber-100',
    iconClass: 'text-amber-400',
    retryClass: 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-100 focus-visible:ring-amber-400',
    Icon: CloudOff,
  },
  'ingest-stale': {
    message: 'Transit advisory data may be outdated.',
    containerClass: 'bg-amber-950/45 border-amber-500/30 text-amber-100',
    iconClass: 'text-amber-400',
    retryClass: 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-100 focus-visible:ring-amber-400',
    Icon: AlertTriangle,
  },
  'ingest-error': {
    message: 'Transit advisory updates failed — data may be outdated.',
    containerClass: 'bg-amber-950/55 border-amber-500/35 text-amber-100',
    iconClass: 'text-amber-400',
    retryClass: 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-100 focus-visible:ring-amber-400',
    Icon: AlertTriangle,
  },
};

export const HealthBanner: React.FC<HealthBannerProps> = ({
  issueKind,
  isRetrying,
  lastError,
  lastIngestIST = null,
  onRetry,
}) => {
  const [dismissedKind, setDismissedKind] = useState<HealthIssueKind | null>(null);

  useEffect(() => {
    if (issueKind === null) {
      setDismissedKind(null);
    }
  }, [issueKind]);

  const showBanner = issueKind !== null && dismissedKind !== issueKind;
  const content = issueKind ? BANNER_CONTENT[issueKind] : null;
  const showIngestTimestamp =
    (issueKind === 'ingest-stale' || issueKind === 'ingest-error') && Boolean(lastIngestIST);
  const technicalDetail = issueKind === 'service-unavailable' && lastError ? lastError : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`grid w-full motion-safe:transition-[grid-template-rows] motion-safe:duration-200 motion-safe:ease-out ${
        showBanner && content ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div className="min-h-0 overflow-hidden">
        {showBanner && content ? (
          <div className={`w-full border-b ${content.containerClass}`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-start sm:items-center gap-2 text-xs min-w-0">
                <content.Icon
                  className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${content.iconClass}`}
                  aria-hidden={true}
                />
                <p className="font-medium leading-snug" title={technicalDetail}>
                  <span>{content.message}</span>
                  {showIngestTimestamp ? (
                    <span className="block sm:inline sm:ml-1.5 text-[11px] opacity-80 font-normal">
                      Last updated {lastIngestIST}.
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={onRetry}
                  disabled={isRetrying}
                  aria-busy={isRetrying}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-inset cursor-pointer ${content.retryClass}`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`}
                    aria-hidden={true}
                  />
                  <span>{isRetrying ? 'Retrying...' : 'Retry'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDismissedKind(issueKind)}
                  aria-label="Dismiss status banner"
                  className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden={true} />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
