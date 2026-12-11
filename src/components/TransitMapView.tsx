/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { SCHEMATIC_NODES, CORRIDOR_LINES, BEST_ROUTE_PATHS, WATERLOGGING_HOTSPOTS } from '../data/mumbaiTransitData';
import { MapSegmentAlert, TimeShiftOption } from '../types/commute';

interface TransitMapViewProps {
  origin: string;
  setOrigin: (s: string) => void;
  destination: string;
  setDestination: (s: string) => void;
  mapAlerts: MapSegmentAlert[];
  timeShifts: TimeShiftOption[];
}

export const TransitMapView: React.FC<TransitMapViewProps> = ({
  origin,
  destination,
  mapAlerts,
  timeShifts,
}) => {
  const [mapModeFilter, setMapModeFilter] = useState<'All' | 'Railway' | 'BEST'>('All');
  const [showMonsoonHotspots, setShowMonsoonHotspots] = useState(true);
  const [sliderTime, setSliderTime] = useState(750); // 12:30 PM in minutes

  const getNodeCoord = (name: string) => {
    const found = SCHEMATIC_NODES.find(n => n.name.toLowerCase() === name.toLowerCase() || n.id.toLowerCase() === name.toLowerCase());
    return found ? { x: found.x, y: found.y } : { x: 500, y: 400 };
  };

  const origCoord = getNodeCoord(origin);
  const destCoord = getNodeCoord(destination);

  return (
    <div className="space-y-6 pb-12">
      
      {/* Interactive Map Workspace matching image 2 */}
      <div className="relative w-full min-h-[760px] overflow-hidden bg-[#f1f5f9] rounded-3xl border border-slate-300/80 shadow-2xl p-6 flex flex-col">
        
        {/* Top Right Floating Toolbar (RAIL, BUS, ALL TRANSIT + Time-Shift Slider Simulation) */}
        <div className="absolute top-6 right-6 z-20 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-slate-200 shadow-xl space-y-3 w-80">
          <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-center">
            <button
              onClick={() => setMapModeFilter('Railway')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${mapModeFilter === 'Railway' ? 'bg-[#1e293b] text-white shadow-xs' : 'text-slate-600'}`}
            >
              RAIL
            </button>
            <button
              onClick={() => setMapModeFilter('BEST')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${mapModeFilter === 'BEST' ? 'bg-[#1e293b] text-white shadow-xs' : 'text-slate-600'}`}
            >
              BUS
            </button>
            <button
              onClick={() => setMapModeFilter('All')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${mapModeFilter === 'All' ? 'bg-[#1e293b] text-white shadow-xs' : 'text-slate-600'}`}
            >
              ALL TRANSIT
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>TIME-SHIFT SIMULATION</span>
              <span className="font-mono text-sky-700">12:30 PM</span>
            </div>
            <input
              type="range"
              min="480"
              max="1200"
              value={sliderTime}
              onChange={(e) => setSliderTime(Number(e.target.value))}
              className="w-full accent-sky-600 cursor-pointer"
            />
          </div>
          <div className="space-y-1">
            <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer pt-1 border-t border-slate-100">
              <span>MONSOON WATERLOGGING OVERLAY</span>
              <input
                type="checkbox"
                checked={showMonsoonHotspots}
                onChange={(e) => setShowMonsoonHotspots(e.target.checked)}
                className="accent-sky-600 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Legend Box at bottom-left */}
        <div className="relative z-20 mt-auto mb-4 self-start bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-slate-200 shadow-xl text-xs space-y-1.5 w-60">
          <span className="font-black text-slate-900 block mb-1">Legend</span>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#2563EB] rounded" /><span>Central-Blue</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#DC2626] rounded" /><span>Western-Red</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#0D9488] rounded" /><span>Harbour-Teal</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#7C3AED] rounded" /><span>Trans-Harbour-Purple</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#D97706] rounded border border-dashed" /><span>Amber Amber</span></div>
          <div className="flex items-center space-x-2 pt-1 border-t"><span className="w-3 h-3 bg-rose-600 rounded-full inline-block" /><span>Bus Feeder</span></div>
        </div>

        {/* SVG Map Canvas */}
        <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
          <svg viewBox="0 0 1000 850" preserveAspectRatio="xMidYMid meet" className="w-full h-full pointer-events-auto">
            {/* Corridor Lines */}
            {CORRIDOR_LINES.map((line) => {
              const isBest = line.name === 'BEST';
              if (isBest) return null;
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
                  opacity={0.85}
                />
              );
            })}

            {mapModeFilter !== 'Railway' && BEST_ROUTE_PATHS.map((route, index) => <polyline key={`best-route-${index}`} points={route.map(name => { const c = getNodeCoord(name); return `${c.x},${c.y}`; }).join(' ')} fill="none" stroke="#D97706" strokeWidth="3" strokeDasharray="7,6" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />)}

            {/* Active Route Highlight */}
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

            {/* Disruption Zone marker */}
            <g transform="translate(510, 310)">
              <rect x="-70" y="-18" width="140" height="36" rx="18" fill="#DC2626" />
              <text x="0" y="4" fill="#ffffff" fontSize="11" fontWeight="bold" textAnchor="middle">⚠️ DISRUPTION ZONE</text>
            </g>

            {/* Monsoon Waterlogging Hotspots */}
            {showMonsoonHotspots && WATERLOGGING_HOTSPOTS.map((spot) => (
              <g key={spot.id} transform={`translate(${spot.x}, ${spot.y})`}>
                <circle
                  r={spot.riskLevel === 'HIGH' ? 18 : 14}
                  fill="rgba(14, 165, 233, 0.22)"
                  stroke="#0284c7"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
                <text y={spot.riskLevel === 'HIGH' ? 28 : 24} fill="#0369a1" fontSize="10" fontWeight="bold" textAnchor="middle">
                  {spot.label}
                </text>
              </g>
            ))}

            {/* Station Nodes */}
            {SCHEMATIC_NODES.map((node) => {
              const isOrig = node.name.toLowerCase() === origin.toLowerCase();
              const isDest = node.name.toLowerCase() === destination.toLowerCase();

              return (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isOrig || isDest ? 9 : 4}
                    fill={isOrig ? '#22c55e' : isDest ? '#a855f7' : '#64748b'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={node.x}
                    y={node.y - 10}
                    fill="#1e293b"
                    fontSize="11"
                    fontWeight="bold"
                    textAnchor="middle"
                    className="select-none"
                  >
                    {node.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Bottom Floating Cards on Map (Time-Shift Comparison Matrix & One-Tap Status Ping) */}
          <div className="mt-0 z-20 grid grid-cols-1 lg:grid-cols-2 gap-4 pointer-events-auto">
          
          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-slate-200 shadow-xl space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase">TIME-SHIFT COMPARISON MATRIX</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {timeShifts.slice(0, 2).map((shift, idx) => (
                <div key={idx} className={`p-2.5 rounded-xl border ${shift.isBestWindow ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{shift.departureTime}</span>
                    {shift.isBestWindow && <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-black">BEST WINDOW</span>}
                  </div>
                  <span className={`text-[11px] font-bold ${shift.status === 'Avoids Block' ? 'text-emerald-700' : 'text-rose-700'}`}>{shift.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-slate-200 shadow-xl space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase">One-Tap Status Ping</h4>
            <p className="text-[11px] font-mono text-slate-700 bg-slate-50 p-2 rounded-xl border">
              Route Bhandup → CSMT is heavily delayed via Central Slow. Switching to Fast/BEST. +20m added.
            </p>
            <button
              onClick={() => navigator.clipboard.writeText('Route Bhandup → CSMT is heavily delayed via Central Slow.')}
              className="w-full py-1.5 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs text-center"
            >
              Copy Status Ping
            </button>
          </div>

        </div>

      </div>

    </div>
  );
};
