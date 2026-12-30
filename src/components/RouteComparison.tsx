/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { describeDifferences, type RouteSummary } from '../utils/routeComparison';

interface RouteComparisonProps {
  /** The pinned routes, at most two, in the order they were pinned. */
  routes: RouteSummary[];
  onClear: () => void;
}

export const RouteComparison: React.FC<RouteComparisonProps> = ({ routes, onClear }) => (
  <section aria-label="Route comparison" className="p-4 rounded-2xl bg-[#0b0f19] border border-indigo-800 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-xs font-black text-white">Compare routes</h3>
      <button type="button" onClick={onClear} className="text-xs text-indigo-400 font-bold hover:underline">
        Clear comparison
      </button>
    </div>

    {routes.length < 2 && (
      <p className="text-[11px] text-slate-400">
        {routes.length === 0 ? 'Pin two routes below to compare them.' : 'Pin one more route to compare.'}
      </p>
    )}

    {routes.length > 0 && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {routes.map((route) => (
          <div key={route.id} className="p-3 rounded-xl border border-slate-800 bg-slate-900 space-y-2">
            <p className="text-xs font-bold text-white">{route.name}</p>
            <dl className="grid grid-cols-2 gap-y-1 text-[11px] font-mono">
              <dt className="text-slate-400">Departure</dt>
              <dd className="text-right text-slate-200">{route.departure}</dd>
              <dt className="text-slate-400">Duration</dt>
              <dd className="text-right text-slate-200">{route.durationMins} mins</dd>
              <dt className="text-slate-400">Transfers</dt>
              <dd className="text-right text-slate-200">{route.transfers ?? 'Unknown'}</dd>
              <dt className="text-slate-400">Crowd</dt>
              <dd className="text-right text-slate-200">{route.crowd ?? 'Not estimated'}</dd>
              <dt className="text-slate-400">Disruption</dt>
              <dd className="text-right text-slate-200">{route.exposure === 'High' ? 'High (cancelled)' : route.exposure}</dd>
            </dl>
          </div>
        ))}
      </div>
    )}

    {routes.length === 2 && (
      <ul role="status" className="space-y-1 text-[11px] text-slate-200 list-disc pl-4">
        {describeDifferences(routes[0], routes[1]).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    )}
  </section>
);
