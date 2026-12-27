/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { BEST_BUS_ROUTES } from '../data/mumbaiTransitData';
import { ScheduleRow } from '../types/commute';

interface SchedulesViewProps {
  schedules: ScheduleRow[];
  origin: string;
  destination: string;
  travelTime: string;
}

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  schedules, travelTime, origin, destination,
}) => {
  const [serviceFilter, setServiceFilter] = useState<'All' | 'Train' | 'BEST'>('All');
  const [selectedRow, setSelectedRow] = useState<ScheduleRow | null>(null);

  const byMode = useMemo(() => {
    const groups: Record<ScheduleRow['mode'], ScheduleRow[]> = { Train: [], BEST: [] };
    for (const row of schedules) groups[row.mode].push(row);
    return groups;
  }, [schedules]);
  const visibleCount = serviceFilter === 'All' ? schedules.length : byMode[serviceFilter].length;

  return (
    <div className="space-y-6 pb-12">
      
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white backdrop-blur-md rounded-2xl p-4 border border-[#E2E8F0] shadow-md">
        <div>
          <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">INTELLIGENT SCHEDULE WORKBENCH</h2>
          <p className="text-xs text-slate-500">Suburban railway & BEST bus live operational timetable</p>
        </div>

        <div className="flex items-center space-x-4">
          <div role="group" aria-label="Filter schedules by service" className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button type="button" aria-pressed={serviceFilter === 'All'} onClick={() => setServiceFilter('All')} className={`px-3 py-1.5 rounded-lg ${serviceFilter === 'All' ? 'bg-[#2563EB] text-white' : 'text-slate-600'}`}>All Services</button>
            <button type="button" aria-pressed={serviceFilter === 'Train'} onClick={() => setServiceFilter('Train')} className={`px-3 py-1.5 rounded-lg ${serviceFilter === 'Train' ? 'bg-[#2563EB] text-white' : 'text-slate-600'}`}>Suburban Trains</button>
            <button type="button" aria-pressed={serviceFilter === 'BEST'} onClick={() => setServiceFilter('BEST')} className={`px-3 py-1.5 rounded-lg ${serviceFilter === 'BEST' ? 'bg-[#2563EB] text-white' : 'text-slate-600'}`}>BEST Buses</button>
          </div>

          <div className="flex items-center space-x-2 text-xs font-semibold text-slate-700 bg-slate-50 border px-3 py-1.5 rounded-xl">
            <span>Departure Time:</span>
            <strong className="text-slate-900">{travelTime}</strong>
          </div>
        </div>
      </div>

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {serviceFilter === 'All' ? 'All services' : serviceFilter === 'Train' ? 'Suburban trains' : 'BEST buses'}:
        {' '}{visibleCount} available schedule rows.
        {selectedRow ? ` Selected service ${selectedRow.lineOrRoute}, ${selectedRow.status}.` : ''}
      </p>

      {/* Section A — Suburban Railway Timetable */}
      {(serviceFilter === 'All' || serviceFilter === 'Train') && (
        <div className="bg-white backdrop-blur-md rounded-3xl p-6 border border-[#E2E8F0] shadow-xl space-y-4">
          <h3 className="text-sm font-black text-slate-900">Suburban Railway Timetable (Central Line Down)</h3>

          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[900px] table-fixed text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold bg-slate-50">
                  <th className="w-[20%] p-3">Service</th><th className="w-[14%] p-3">Corridor</th><th className="w-[12%] p-3">Scheduled</th><th className="w-[12%] p-3">Adjusted ETA</th><th className="w-[26%] p-3">Platform / Line Note</th><th className="w-[16%] p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byMode.Train.map((row) => (
                  <tr key={row.id} onClick={() => setSelectedRow(row)} className="hover:bg-blue-50/50 transition-colors cursor-pointer">
                    <td className="p-3 font-bold text-slate-900"><button type="button" aria-pressed={selectedRow?.id === row.id} aria-label={`Select train ${row.lineOrRoute}; status ${row.status}`} onClick={() => setSelectedRow(row)} className="text-left hover:underline">{row.lineOrRoute}</button></td><td className="p-3 text-slate-600">{origin} → {destination}</td><td className="p-3 font-mono text-slate-700">{row.scheduledDeparture}</td><td className="p-3 font-mono font-bold text-slate-900">{row.adjustedDeparture}</td><td className="p-3 text-slate-600 truncate">{row.platformOrFrequency} · {row.statusNote}</td><td className="p-3"><span className="inline-block max-w-full whitespace-normal break-words px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-800">{row.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section B — BEST Bus Routes & Timetable with real BEST routes */}
      {(serviceFilter === 'All' || serviceFilter === 'BEST') && (
        <div className="bg-white backdrop-blur-md rounded-3xl p-6 border border-[#E2E8F0] shadow-xl space-y-4">
          <h3 className="text-sm font-black text-slate-900">BEST Bus Routes & Timetable</h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold bg-slate-50">
                  <th className="p-3">Bus No. & Type</th>
                  <th className="p-3">Stop Pair & Corridor</th>
                  <th className="p-3">Frequency</th>
                  <th className="p-3">Scheduled</th>
                  <th className="p-3">Adjusted ETA</th>
                  <th className="p-3">Live Disruption Note & Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byMode.BEST.map((row) => (
                  <tr key={row.id} onClick={() => setSelectedRow(row)} className="hover:bg-amber-50/50 transition-colors cursor-pointer">
                    <td className="p-3 font-bold text-slate-900"><button type="button" aria-pressed={selectedRow?.id === row.id} aria-label={`Select bus ${row.lineOrRoute}; status ${row.status}`} onClick={() => setSelectedRow(row)} className="text-left hover:underline">{row.lineOrRoute}</button></td><td className="p-3 text-slate-600">{row.stopByStop?.map(stop => stop.station).join(' → ')}</td><td className="p-3 text-slate-500">{row.platformOrFrequency}</td><td className="p-3 font-mono text-slate-700">{row.scheduledDeparture}</td><td className="p-3 font-mono font-bold text-slate-900">{row.adjustedDeparture}</td><td className="p-3"><span className="inline-block whitespace-normal px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">{row.status} · {row.statusNote}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected Row Stop-by-Stop Progress Strip */}
      <div className="bg-white backdrop-blur-md rounded-2xl p-4 border border-[#E2E8F0] shadow-xl space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">Selected service details: <strong className="text-slate-900">{selectedRow ? selectedRow.lineOrRoute : 'No service selected'}</strong></span>
          <span className="text-[10px] text-slate-400 uppercase font-bold">Detailed Stop-by-Stop Progress Strip</span>
        </div>
        <div className="p-3 rounded-xl bg-slate-900 text-sky-200 font-mono text-xs flex items-center justify-between overflow-x-auto whitespace-nowrap">
          <span>{selectedRow?.stopByStop?.map(stop => `${stop.station} (+${stop.timeOffsetMins}m)`).join(' → ') ?? `${origin} → ${destination} · ${travelTime}`}</span>
        </div>
      </div>

    </div>
  );
};
