/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { getNodeCoord, SCHEMATIC_NODES, CORRIDOR_LINES, CORRIDOR_STATIONS, BEST_BUS_ROUTES } from '../data/mumbaiTransitData';
import { MapSegmentAlert, TimeShiftOption } from '../types/commute';
import { RouteStatusBadge, ServiceTypeBadge } from './BestRouteBadges';
import { WaterloggingDetails, WaterloggingLayer, WaterloggingLegend } from './WaterloggingLayer';
import { usableHotspots } from '../data/waterloggingHotspots';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';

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
  const [sliderTime, setSliderTime] = useState(750); // 12:30 PM in minutes
  const [showRailCorridors, setShowRailCorridors] = useState(true);
  const [showBestFeeders, setShowBestFeeders] = useState(true);
  const [onlyDisruptedSegments, setOnlyDisruptedSegments] = useState(false);
  const [pingCopied, setPingCopied] = useState(false);
  const [pingCopyError, setPingCopyError] = useState('');
  const [showWaterlogging, setShowWaterlogging] = useState(true);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const selectedHotspot = showWaterlogging ? usableHotspots().find(spot => spot.id === selectedHotspotId) : undefined;

  const handleCopyMapPing = async () => {
    setPingCopyError('');
    const result = await copyTextToClipboard('Route Bhandup → CSMT is heavily delayed via Central Slow.');
    if (result.ok) {
      setPingCopied(true);
      window.setTimeout(() => setPingCopied(false), 2500);
    } else {
      setPingCopied(false);
      setPingCopyError(COPY_ERROR_MESSAGE);
    }
  };
  const [visibleRailCorridors, setVisibleRailCorridors] = useState(() =>
    CORRIDOR_LINES.filter(line => line.name !== 'BEST').map(line => line.name)
  );

  const toPoints = (stops: string[]) => stops.map(name => { const c = getNodeCoord(name); return `${c.x},${c.y}`; }).join(' ');
  const isDisruptedSegment = (corridor: string, nodes: string[], from: string, to: string) =>
    mapAlerts.some(alert => {
      if (alert.corridor.toLowerCase() !== corridor.toLowerCase()) return false;

      const stationOrder = CORRIDOR_STATIONS[`${corridor} Line`] ?? nodes;
      const alertFromIndex = stationOrder.findIndex(node => node.toLowerCase() === alert.from.toLowerCase());
      const alertToIndex = stationOrder.findIndex(node => node.toLowerCase() === alert.to.toLowerCase());
      const segmentFromIndex = stationOrder.findIndex(node => node.toLowerCase() === from.toLowerCase());
      const segmentToIndex = stationOrder.findIndex(node => node.toLowerCase() === to.toLowerCase());

      if (alertFromIndex >= 0 && alertToIndex >= 0) {
        return Math.max(Math.min(segmentFromIndex, segmentToIndex), Math.min(alertFromIndex, alertToIndex)) <
          Math.min(Math.max(segmentFromIndex, segmentToIndex), Math.max(alertFromIndex, alertToIndex));
      }

      return (alert.from.toLowerCase() === from.toLowerCase() && alert.to.toLowerCase() === to.toLowerCase()) ||
        (alert.from.toLowerCase() === to.toLowerCase() && alert.to.toLowerCase() === from.toLowerCase());
    });
  const diversions = BEST_BUS_ROUTES.filter(route => route.status === 'DIVERTED' && route.diversion);

  const origCoord = getNodeCoord(origin);
  const destCoord = getNodeCoord(destination);
  const hasDisruptedRailSegments = CORRIDOR_LINES.some(line =>
    line.name !== 'BEST' && line.nodes.some((node, index) =>
      index < line.nodes.length - 1 && isDisruptedSegment(line.name, line.nodes, node, line.nodes[index + 1])
    )
  );

  return (
    <div className="space-y-6 pb-12">
      
      {/* Interactive Map Workspace matching image 2 */}
      <div className="relative w-full min-h-[760px] overflow-hidden bg-[#f1f5f9] rounded-3xl border border-slate-300/80 shadow-2xl p-6 flex flex-col gap-4">
        <div className="relative flex-1 min-h-[520px]">
        {/* Top Right Floating Toolbar (RAIL, BUS, ALL TRANSIT + Time-Shift Slider Simulation) */}
        <div className="absolute top-0 right-0 z-20 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-slate-200 shadow-xl space-y-3 w-80 max-w-full">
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
        </div>

        {/* Docked legend and layer filters */}
        <div className="absolute bottom-0 left-0 z-20 bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-slate-200 shadow-xl text-xs space-y-2 w-80 max-w-full max-h-[45%] overflow-y-auto">
          <span className="font-black text-slate-900 block mb-1">Legend</span>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={showRailCorridors} onChange={event => setShowRailCorridors(event.target.checked)} />
            Show rail corridors
          </label>
          <div className="flex flex-wrap gap-1 pl-5">
            {CORRIDOR_LINES.filter(line => line.name !== 'BEST').map(line => {
              const isSelected = visibleRailCorridors.includes(line.name);
              return (
                <button
                  key={line.name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setVisibleRailCorridors(current =>
                    isSelected ? current.filter(name => name !== line.name) : [...current, line.name]
                  )}
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] transition-opacity ${isSelected ? 'border-slate-300 text-slate-800' : 'border-slate-200 text-slate-500 opacity-60'}`}
                >
                  {line.name}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={showBestFeeders} onChange={event => setShowBestFeeders(event.target.checked)} />
            Show BEST feeders and stops
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={onlyDisruptedSegments} onChange={event => setOnlyDisruptedSegments(event.target.checked)} />
            Highlight disrupted segments
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={showWaterlogging} onChange={event => setShowWaterlogging(event.target.checked)} />
            Show waterlogging hotspots
          </label>
          {showWaterlogging && <WaterloggingLegend />}
          {onlyDisruptedSegments && !hasDisruptedRailSegments && (
            <p role="status" className="pl-5 text-[10px] text-slate-500">No active rail disruptions match this map.</p>
          )}
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#2563EB] rounded" /><span>Central-Blue</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#DC2626] rounded" /><span>Western-Red</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#0D9488] rounded" /><span>Harbour-Teal</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#7C3AED] rounded" /><span>Trans-Harbour-Purple</span></div>
          <div className="flex items-center space-x-2"><span className="w-4 h-1.5 bg-[#D97706] rounded border border-dashed" /><span>Amber Amber</span></div>
          <div className="flex items-center space-x-2 pt-1 border-t"><span className="w-3 h-3 bg-rose-600 rounded-full inline-block" /><span>Bus Feeder</span></div>
          <div className="flex items-center space-x-2"><ServiceTypeBadge serviceType="AC" /><ServiceTypeBadge serviceType="LIMITED" /><span>AC / Limited-stop</span></div>
          <div className="flex items-center space-x-2"><svg width="24" height="6" aria-hidden="true"><line x1="0" y1="3" x2="24" y2="3" stroke="#B91C1C" strokeWidth="4" strokeDasharray="3,3" /></svg><span>Diverted (detour)</span></div>
          <div className="flex items-center space-x-2"><svg width="24" height="6" aria-hidden="true"><line x1="0" y1="3" x2="24" y2="3" stroke="#475569" strokeWidth="3" strokeDasharray="1,5" strokeLinecap="round" /></svg><span>Curtailed (not served)</span></div>
        </div>

        {/* SVG Map Canvas */}
        <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
          <svg viewBox="0 0 1000 850" preserveAspectRatio="xMidYMid meet" className="w-full h-full pointer-events-auto">
            {/* Corridor Lines */}
            {CORRIDOR_LINES.map((line) => {
              if (line.name === 'BEST') return null;
              const enabled = showRailCorridors && mapModeFilter !== 'BEST' && visibleRailCorridors.includes(line.name);

              return (
                <g key={line.name} aria-label={`${line.name} rail corridor`}>
                  {line.nodes.slice(0, -1).map((from, index) => {
                    const to = line.nodes[index + 1];
                    const disrupted = isDisruptedSegment(line.name, line.nodes, from, to);
                    return (
                      <line
                        key={`${from}-${to}`}
                        x1={getNodeCoord(from).x}
                        y1={getNodeCoord(from).y}
                        x2={getNodeCoord(to).x}
                        y2={getNodeCoord(to).y}
                        stroke={line.color}
                        strokeWidth={disrupted && onlyDisruptedSegments ? '8' : '6'}
                        strokeLinecap="round"
                        opacity={!enabled || (onlyDisruptedSegments && !disrupted) ? 0.2 : disrupted ? 1 : 0.85}
                        className="transition-opacity duration-300"
                      />
                    );
                  })}
                </g>
              );
            })}

            {BEST_BUS_ROUTES.map(route => {
              const served = route.status === 'CURTAILED' ? (route.servedStops ?? route.stops) : route.stops;
              const unserved = route.status === 'CURTAILED' ? route.stops.slice(served.length - 1) : [];
              const diverted = route.status === 'DIVERTED';
              const enabled = showBestFeeders && mapModeFilter !== 'Railway';
              const disrupted = route.status !== 'ACTIVE' || mapAlerts.some(alert =>
                alert.corridor === 'BEST' &&
                ((alert.from === route.routeNo || alert.to === route.routeNo) ||
                  (route.stops.some(stop => stop.toLowerCase() === alert.from.toLowerCase()) &&
                    route.stops.some(stop => stop.toLowerCase() === alert.to.toLowerCase())))
              );
              const midpoint = getNodeCoord(route.stops[Math.floor(route.stops.length / 2)]);
              return (
                <g
                  key={`best-route-${route.routeNo}`}
                  role="group"
                  aria-label={`BEST route ${route.routeNo}, ${route.serviceType === 'LIMITED' ? 'limited-stop' : route.serviceType === 'AC' ? 'AC' : 'non-AC'}, ${route.status.toLowerCase()}`}
                  opacity={!enabled || (onlyDisruptedSegments && !disrupted) ? 0.2 : 0.85}
                  className="transition-opacity duration-300"
                >
                  <title>{`Route ${route.routeNo} (${route.serviceType}) - ${route.status}`}</title>
                  <polyline points={toPoints(served)} fill="none" stroke={diverted ? '#B91C1C' : '#D97706'} strokeWidth={diverted ? 5 : 3} strokeDasharray={diverted ? '3,5' : '7,6'} strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
                  {unserved.length > 1 && <polyline points={toPoints(unserved)} fill="none" stroke="#475569" strokeWidth="3" strokeDasharray="1,7" strokeLinecap="round" opacity="0.8" />}
                  {served.map(stop => {
                    const coord = getNodeCoord(stop);
                    return <circle key={`${route.routeNo}-${stop}`} cx={coord.x} cy={coord.y} r="6" fill={diverted ? '#B91C1C' : '#D97706'} stroke="#ffffff" strokeWidth="2" />;
                  })}
                  {diverted && (
                    <g transform={`translate(${midpoint.x}, ${midpoint.y - 22})`}>
                      <rect x="-48" y="-10" width="96" height="20" rx="10" fill="#FFF1F2" stroke="#B91C1C" strokeWidth="1.5" />
                      <text x="0" y="4" fill="#7F1D1D" fontSize="10" fontWeight="bold" textAnchor="middle">{`DETOUR · ${route.routeNo}`}</text>
                    </g>
                  )}
                </g>
              );
            })}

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
            {showWaterlogging && <WaterloggingLayer selectedId={selectedHotspotId} onSelect={setSelectedHotspotId} />}
          </svg>
        </div>
        </div>

        {selectedHotspot && <WaterloggingDetails hotspot={selectedHotspot} onClose={() => setSelectedHotspotId(null)} />}

        {/* Bottom Floating Cards on Map (Time-Shift Comparison Matrix & One-Tap Status Ping) */}
        <div className="z-20 grid grid-cols-1 lg:grid-cols-2 gap-4 pointer-events-auto">
          
          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-slate-200 shadow-xl space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase">TIME-SHIFT COMPARISON MATRIX</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {timeShifts.slice(0, 2).map((shift, idx) => (
                <div key={idx} className={`p-2.5 rounded-xl border ${shift.isBestWindow ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{shift.departureTime}</span>
                    {shift.isBestWindow && <span className="text-[9px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-black">BEST WINDOW</span>}
                  </div>
                  <span className={`text-[11px] font-bold ${shift.status === 'Avoids Block' ? 'text-emerald-700' : shift.status === 'Minor Impact' ? 'text-amber-700' : 'text-rose-700'}`}>{shift.status}</span>
                </div>
              ))}
            </div>
          </div>

          <section aria-labelledby="map-best-feeder-heading" className="lg:col-span-2 bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-slate-200 shadow-xl space-y-2">
            <h4 id="map-best-feeder-heading" className="text-xs font-bold text-slate-900 uppercase">BEST Feeder Service Status</h4>
            {diversions.length > 0 && (
              <div role="status" className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-[11px] text-rose-900 font-semibold">
                Active road diversions (sample data): {diversions.map(route => `${route.routeNo} via ${route.diversion!.via} (${route.diversion!.reason})`).join('; ')}.
              </div>
            )}
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {BEST_BUS_ROUTES.map(route => (
                <li key={route.routeNo} className={`p-2.5 rounded-xl border space-y-1 ${route.status === 'DIVERTED' ? 'bg-rose-50 border-rose-300' : route.status === 'CURTAILED' ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-900">{route.routeNo}</span>
                    <ServiceTypeBadge serviceType={route.serviceType} />
                    <RouteStatusBadge status={route.status} />
                  </div>
                  <p className="text-[11px] text-slate-600">{route.name}</p>
                  {route.status === 'CURTAILED' && <p className="text-[11px] font-semibold text-slate-800">Runs only {route.servedStops?.[0]} → {route.servedStops?.[route.servedStops.length - 1]}.</p>}
                  {route.status === 'DIVERTED' && route.diversion && <p className="text-[11px] font-semibold text-slate-800">Via {route.diversion.via}: {route.diversion.reason}.</p>}
                </li>
              ))}
            </ul>
          </section>

          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-slate-200 shadow-xl space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase">One-Tap Status Ping</h4>
            <p className="text-[11px] font-mono text-slate-700 bg-slate-50 p-2 rounded-xl border">
              Route Bhandup → CSMT is heavily delayed via Central Slow. Switching to Fast/BEST. +20m added.
            </p>
            <button
              onClick={handleCopyMapPing}
              className="w-full py-1.5 px-3 rounded-xl bg-slate-900 text-white font-bold text-xs text-center"
            >
              {pingCopied ? 'Copied to Clipboard!' : 'Copy Status Ping'}
            </button>
            {pingCopyError && <p role="alert" className="text-[11px] font-medium text-rose-600">{pingCopyError}</p>}
          </div>

        </div>

      </div>

    </div>
  );
};
