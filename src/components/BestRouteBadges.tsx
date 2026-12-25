/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Snowflake, Zap, Scissors, TrafficCone } from 'lucide-react';
import type { BestRouteStatus, BestServiceType } from '../types/commute';

const SERVICE_BADGES: Record<BestServiceType, { text: string; label: string; className: string }> = {
  AC: { text: 'AC', label: 'Air-conditioned service, AC fare applies', className: 'bg-sky-100 text-sky-900 border-sky-300' },
  'NON-AC': { text: 'NON-AC', label: 'Regular non-AC service', className: 'bg-slate-100 text-slate-800 border-slate-300' },
  LIMITED: { text: 'LTD', label: 'Limited-stop service, skips some stops', className: 'bg-violet-100 text-violet-900 border-violet-300' },
};

const STATUS_BADGES: Record<Exclude<BestRouteStatus, 'ACTIVE'>, { text: string; label: string; className: string }> = {
  CURTAILED: { text: 'CURTAILED', label: 'Route shortened, no longer runs to its full terminus', className: 'bg-amber-100 text-amber-900 border-amber-400' },
  DIVERTED: { text: 'DIVERTED', label: 'Route is on an active road diversion', className: 'bg-rose-100 text-rose-900 border-rose-400' },
};

const base = 'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-black leading-none';

/** AC / NON-AC / LTD badge. Always shows text so meaning never depends on colour alone. */
export const ServiceTypeBadge: React.FC<{ serviceType: BestServiceType }> = ({ serviceType }) => {
  const badge = SERVICE_BADGES[serviceType];
  return (
    <span className={`${base} ${badge.className}`} role="img" aria-label={badge.label} title={badge.label}>
      {serviceType === 'AC' ? <Snowflake className="w-3 h-3" aria-hidden="true" /> : serviceType === 'LIMITED' ? <Zap className="w-3 h-3" aria-hidden="true" /> : null}
      <span aria-hidden="true">{badge.text}</span>
    </span>
  );
};

/** CURTAILED / DIVERTED badge. Renders nothing for ACTIVE routes. */
export const RouteStatusBadge: React.FC<{ status: BestRouteStatus }> = ({ status }) => {
  if (status === 'ACTIVE') return null;
  const badge = STATUS_BADGES[status];
  return (
    <span className={`${base} ${badge.className}`} role="img" aria-label={badge.label} title={badge.label}>
      {status === 'DIVERTED' ? <TrafficCone className="w-3 h-3" aria-hidden="true" /> : <Scissors className="w-3 h-3" aria-hidden="true" />}
      <span aria-hidden="true">{badge.text}</span>
    </span>
  );
};
