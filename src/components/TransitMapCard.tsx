/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Train, Bus, AlertTriangle, Clock } from 'lucide-react';
import { SCHEMATIC_NODES, CORRIDOR_LINES } from '../data/mumbaiTransitData';
import { ScheduleRow, MapSegmentAlert } from '../types/commute';

interface TransitMapCardProps {
  origin: string;
  destination: string;
  travelTime: string;
  mapModeFilter: 'All' | 'Railway' | 'BEST';
  setMapModeFilter: (mode: 'All' | 'Railway' | 'BEST') => void;
  schedules: ScheduleRow[];
  mapAlerts: MapSegmentAlert[];
  onSelectSchedule?: (sch: ScheduleRow) => void;
}

export const TransitMapCard: React.FC<TransitMapCardProps> = ({
  origin,
  destination,
  travelTime,
  mapModeFilter,
  setMapModeFilter,
  schedules,
  mapAlerts,
  onSelectSchedule,
}) => {
  const getNodeCoord = (name: string) => {
    const found = SCHEMATIC_NODES.find(n => n.name.toLowerCase() === name.toLowerCase() || n.id.toLowerCase() === name.toLowerCase());
    return found ? { x: found.x, y: found.y } : { x: 500, y: 400 };
  };

  const origCoord = getNodeCoord(origin);
  const destCoord = getNodeCoord(destination);

  return (
    <div className="space-y-5">
      {/* Card 1: Interactive Transit Corridor Map */}
      <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl shadow-slate-200/40 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-teal-500 to-sky-600" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">Card 1: Interactive Transit Corridor Map</h2>
          
          {/* Explicit Press Buttons for Railway vs BEST Bus */}
          <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setMapModeFilter('Railway')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                mapModeFilter === 'Railway' 
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-500/25 ring-2 ring-sky-400/50' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Railway (Local Trains)
            </button>
            <button
              onClick={() => setMapModeFilter('BEST')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                mapModeFilter === 'BEST' 
                  ? 'bg-amber-600 text-white shadow-md shadow-amber-500/25 ring-2 ring-amber-400/50' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              BEST Bus
            </button>
            <button
              onClick={() => setMapModeFilter('All')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                mapModeFilter === 'All' 
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25 ring-2 ring-indigo-400/50' 
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Transit
            </button>
          </div>
        </div>

        {/* SVG Map Container with clear min-h-[340px] and zero floating overlays on top */}
        <div className="relative w-full min-h-[340px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-inner flex items-center justify-center p-4">
          <svg viewBox="0 0 1000 850" className="w-full h-full">
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#334155" />
            </pattern>
            <rect width="1000" height="850" fill="url(#grid)" />

            {/* Corridor Lines */}
            {CORRIDOR_LINES.map((line) => {
              const isBest = line.name === 'BEST';
              if (mapModeFilter === 'Railway' && isBest) return null;
              if (mapModeFilter === 'BEST' && !isBest) return null;

              const pts = line.nodes.map(nodeName => {
                const c = getNodeCoord(nodeName);
                return `${c.x},${c.y}`;
              }).join(' ');

              return (
                <polyline
                  key={line.name}
                  points={pts}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={isBest ? '3' : '6'}
                  strokeDasharray={isBest ? '6,6' : 'none'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={mapModeFilter === 'All' ? 0.85 : 1}
                />
              );
            })}

            {/* Active Route Highlight Line */}
            <line
              x1={origCoord.x}
              y1={origCoord.y}
              x2={destCoord.x}
              y2={destCoord.y}
              stroke="#38bdf8"
              strokeWidth="8"
              strokeLinecap="round"
              opacity={0.9}
              className="animate-pulse"
            />

            {/* Station Nodes */}
            {SCHEMATIC_NODES.map((node) => {
              const isOrig = node.name.toLowerCase() === origin.toLowerCase();
              const isDest = node.name.toLowerCase() === destination.toLowerCase();

              return (
                <g key={node.id} className="cursor-pointer">
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isOrig || isDest ? 10 : 5}
                    fill={isOrig ? '#22c55e' : isDest ? '#a855f7' : '#94a3b8'}
                    stroke="#1e293b"
                    strokeWidth="2.5"
                  />
                  <text
                    x={node.x}
                    y={node.y - 14}
                    fill="#f8fafc"
                    fontSize="12"
                    fontWeight="bold"
                    textAnchor="middle"
                    className="select-none drop-shadow-md"
                  >
                    {node.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Clean Legend Strip Below Canvas with generous padding */}
        <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="font-bold text-slate-700">Map Legend:</span>
            <div className="flex items-center space-x-1.5"><span className="w-3.5 h-1.5 bg-[#2563EB] rounded" /><span>Central</span></div>
            <div className="flex items-center space-x-1.5"><span className="w-3.5 h-1.5 bg-[#DC2626] rounded" /><span>Western</span></div>
            <div className="flex items-center space-x-1.5"><span className="w-3.5 h-1.5 bg-[#0D9488] rounded" /><span>Harbour</span></div>
            <div className="flex items-center space-x-1.5"><span className="w-3.5 h-1.5 bg-[#D97706] rounded border border-dashed" /><span>BEST Bus</span></div>
          </div>

          <div className="flex items-center space-x-2 text-rose-700 font-bold bg-rose-50 px-3 py-1.5 rounded-xl border border-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Active Disruption: Matunga-Mulund Mega-Block</span>
          </div>
        </div>
      </div>

      {/* Card 2: Upcoming Train & BEST Bus Schedule */}
      <div className="bg-white/90 backdrop-blur-md rounded-3xl p-5 border border-slate-200/80 shadow-xl shadow-slate-200/40">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <span>Upcoming Train & BEST Bus Schedule ({travelTime})</span>
          </h2>
          <span className="text-xs text-slate-500 font-semibold">{schedules.length} departures</span>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {schedules.map((sch) => (
            <div
              key={sch.id}
              onClick={() => onSelectSchedule && onSelectSchedule(sch)}
              className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                sch.status === 'Cancelled' ? 'bg-rose-50/80 border-rose-200 hover:bg-rose-100' :
                sch.status === 'Delayed' ? 'bg-amber-50/80 border-amber-200 hover:bg-amber-100' :
                'bg-slate-50 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-xl ${sch.mode === 'Train' ? 'bg-sky-100 text-sky-700' : 'bg-amber-100 text-amber-700'}`}>
                  {sch.mode === 'Train' ? <Train className="w-4 h-4" /> : <Bus className="w-4 h-4" />}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900">{sch.lineOrRoute}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-slate-200 text-slate-700">{sch.platformOrFrequency}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{sch.statusNote}</p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="flex items-center space-x-1.5 justify-end">
                  {sch.adjustedDeparture !== sch.scheduledDeparture && (
                    <span className="text-[11px] text-slate-400 line-through">{sch.scheduledDeparture}</span>
                  )}
                  <span className="text-xs font-black text-slate-900">{sch.adjustedDeparture}</span>
                </div>
                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mt-0.5 ${
                  sch.status === 'Available' ? 'bg-emerald-100 text-emerald-800' :
                  sch.status === 'Delayed' ? 'bg-amber-100 text-amber-800' :
                  sch.status === 'Cancelled' ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-700'
                }`}>
                  {sch.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
