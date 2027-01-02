/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { EndpointRole, NearbyAlternativeGroup } from '../utils/nearbyStations';

interface NearbyAlternativeBannerProps {
  groups: readonly NearbyAlternativeGroup[];
  onReroute: (role: EndpointRole, station: string) => void;
}

export const NearbyAlternativeBanner: React.FC<NearbyAlternativeBannerProps> = ({
  groups,
  onReroute,
}) => {
  const { t } = useI18n();
  if (groups.length === 0) return null;

  return (
    <div
      role="region"
      aria-label={t('planner.step3.nearbyAlternatives.ariaLabel')}
      className="max-w-2xl mx-auto rounded-xl border border-rose-800/70 bg-rose-950/30 px-3.5 py-3 text-left text-xs text-rose-100 space-y-2.5 print:hidden"
    >
      {groups.map((group) => (
        <div key={group.role} className="space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong className="font-bold text-rose-200">
                {t('planner.step3.nearbyAlternatives.heading', { station: group.station })}
              </strong>{' '}
              <span className="text-rose-100/80">
                {group.role === 'origin'
                  ? t('planner.step3.nearbyAlternatives.originHint', { reason: group.reason })
                  : t('planner.step3.nearbyAlternatives.destinationHint', { reason: group.reason })}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 pl-5">
            {group.alternatives.map((alt) => {
              const actionLabel = group.role === 'origin'
                ? t('planner.step3.nearbyAlternatives.rerouteFrom', { station: alt.station })
                : t('planner.step3.nearbyAlternatives.rerouteTo', { station: alt.station });
              return (
                <button
                  key={`${group.role}-${alt.station}`}
                  type="button"
                  onClick={() => onReroute(group.role, alt.station)}
                  aria-label={actionLabel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-700/70 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 transition-colors"
                >
                  <span>{alt.station}</span>
                  <span className="text-rose-200/75 font-normal">
                    {alt.line} · ~{alt.approxKm} km
                  </span>
                  <ArrowRight className="w-3 h-3 text-rose-300" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
