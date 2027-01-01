/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { SCHEMATIC_NODES, CORRIDOR_LINES, CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { MapSegmentAlert, ScheduleRow, TimeShiftOption, WeatherMode } from '../types/commute';
import { WaterloggingDetails, WaterloggingLayer, WaterloggingLegend } from './WaterloggingLayer';
import { MapPopover } from './MapPopover';
import { usableHotspots } from '../data/waterloggingHotspots';
import { copyTextToClipboard } from '../utils/clipboard';
import { clampMapScale, zoomMapAtPoint } from '../utils/mapTransform';
import { nextStationTime, stationMapAlerts } from '../utils/stationTooltip';
import { MapPin, ArrowRight, ShieldAlert, X, Train, Clock, AlertTriangle, Layers, Info, Check, ZoomIn, ZoomOut, RotateCcw, Bus } from 'lucide-react';

interface TransitMapViewProps {
  origin: string;
  setOrigin: (s: string) => void;
  destination: string;
  setDestination: (s: string) => void;
  mapAlerts: MapSegmentAlert[];
  timeShifts: TimeShiftOption[];
  schedules?: ScheduleRow[];
  referenceTime?: string;
  weatherMode?: WeatherMode;
}

const LINE_HEX_COLORS: Record<string, string> = {
  Central: '#F59E0B',
  Western: '#10B981',
  Harbour: '#06B6D4',
  'Trans-Harbour': '#A855F7',
  BEST: '#EC4899',
};

const STATION_META: Record<string, { fullName: string; lines: string[]; waterlogRisk: string }> = {
  CSMT: { fullName: 'Chhatrapati Shivaji Maharaj Terminus', lines: ['Central', 'Harbour'], waterlogRisk: 'Low' },
  Byculla: { fullName: 'Byculla', lines: ['Central'], waterlogRisk: 'Low' },
  Dadar: { fullName: 'Dadar (Central / Western)', lines: ['Central', 'Western'], waterlogRisk: 'High' },
  Matunga: { fullName: 'Matunga', lines: ['Central'], waterlogRisk: 'Moderate' },
  Sion: { fullName: 'Sion', lines: ['Central'], waterlogRisk: 'Critical' },
  Kurla: { fullName: 'Kurla Junction', lines: ['Central', 'Harbour'], waterlogRisk: 'Critical' },
  Ghatkopar: { fullName: 'Ghatkopar', lines: ['Central'], waterlogRisk: 'Moderate' },
  Vikhroli: { fullName: 'Vikhroli', lines: ['Central'], waterlogRisk: 'Moderate' },
  Kanjurmarg: { fullName: 'Kanjurmarg', lines: ['Central'], waterlogRisk: 'Low' },
  Bhandup: { fullName: 'Bhandup', lines: ['Central'], waterlogRisk: 'Moderate' },
  Mulund: { fullName: 'Mulund', lines: ['Central'], waterlogRisk: 'Low' },
  Thane: { fullName: 'Thane Junction', lines: ['Central', 'Trans-Harbour'], waterlogRisk: 'Moderate' },
  Kalyan: { fullName: 'Kalyan Junction', lines: ['Central'], waterlogRisk: 'Moderate' },
  Churchgate: { fullName: 'Churchgate', lines: ['Western'], waterlogRisk: 'Low' },
  'Mumbai Central': { fullName: 'Mumbai Central', lines: ['Western'], waterlogRisk: 'Low' },
  Bandra: { fullName: 'Bandra (W)', lines: ['Western'], waterlogRisk: 'Moderate' },
  Andheri: { fullName: 'Andheri', lines: ['Western'], waterlogRisk: 'High' },
  Borivali: { fullName: 'Borivali', lines: ['Western'], waterlogRisk: 'Low' },
  Virar: { fullName: 'Virar', lines: ['Western'], waterlogRisk: 'Moderate' },
  'Wadala Road': { fullName: 'Wadala Road', lines: ['Harbour'], waterlogRisk: 'High' },
  Chembur: { fullName: 'Chembur', lines: ['Harbour'], waterlogRisk: 'Moderate' },
  Mankhurd: { fullName: 'Mankhurd', lines: ['Harbour'], waterlogRisk: 'Low' },
  Vashi: { fullName: 'Vashi', lines: ['Harbour', 'Trans-Harbour'], waterlogRisk: 'Low' },
  Panvel: { fullName: 'Panvel', lines: ['Harbour'], waterlogRisk: 'Low' },
  Airoli: { fullName: 'Airoli', lines: ['Trans-Harbour'], waterlogRisk: 'Low' },
};

export const TransitMapView: React.FC<TransitMapViewProps> = ({
  origin,
  setOrigin,
  destination,
  setDestination,
  mapAlerts,
  schedules,
  referenceTime,
  weatherMode = 'normal',
}) => {
  const [mapModeFilter, setMapModeFilter] = useState<'All' | 'Railway' | 'BEST'>('All');
  const [sliderTime, setSliderTime] = useState(750); // 12:30 PM in minutes
  const [activeCorridorFilters, setActiveCorridorFilters] = useState<string[]>(['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST']);
  const [corridorToast, setCorridorToast] = useState<{ id: number; message: string; enabled: boolean } | null>(null);
  const toastIdRef = useRef(0);
  const [showWaterlogging, setShowWaterlogging] = useState(true);
  const mapRef = useRef<HTMLDivElement>(null);
  const [openHotspot, setOpenHotspot] = useState<{ id: string; marker: SVGGElement } | null>(null);
  const closeHotspot = useCallback(() => setOpenHotspot(null), []);
  const toggleHotspot = (id: string, marker: SVGGElement) => setOpenHotspot(current => current?.id === id ? null : { id, marker });
  const [activeStationId, setActiveStationId] = useState<string>('Kurla');
  const [hoveredStationId, setHoveredStationId] = useState<string | null>(null);

  // Pan & Zoom state
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef({ scale: 1, pan: { x: 0, y: 0 } });
  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { type: 'pan'; pointerId: number; x: number; y: number; pan: { x: number; y: number } }
    | { type: 'pinch'; distance: number; midpoint: { x: number; y: number }; scale: number; pan: { x: number; y: number } }
    | null
  >(null);
  const suppressStationClick = useRef(false);

  transformRef.current = { scale, pan };

  const selectedHotspot = showWaterlogging ? usableHotspots().find(spot => spot.id === openHotspot?.id) : undefined;
  const activeStationNode = SCHEMATIC_NODES.find(n => n.id.toLowerCase() === activeStationId.toLowerCase() || n.name.toLowerCase() === activeStationId.toLowerCase()) || SCHEMATIC_NODES[0];
  const activeMeta = STATION_META[activeStationNode.name] || { fullName: activeStationNode.name, lines: activeStationNode.corridors, waterlogRisk: 'Low' };
  const hoveredStationNode = hoveredStationId ? SCHEMATIC_NODES.find(n => n.id.toLowerCase() === hoveredStationId.toLowerCase() || n.name.toLowerCase() === hoveredStationId.toLowerCase()) : null;
  const hoveredMeta = hoveredStationNode ? STATION_META[hoveredStationNode.name] : null;
  const hoveredAlerts = hoveredStationNode ? stationMapAlerts(hoveredStationNode, mapAlerts) : [];
  const hoveredEstimate = hoveredStationNode && schedules && referenceTime
    ? nextStationTime(hoveredStationNode, origin, destination, referenceTime, schedules)
    : null;

  useLayoutEffect(() => {
    const panel = mapRef.current;
    const tooltip = tooltipRef.current;
    if (!panel || !tooltip || !hoveredStationNode) return;
    const marker = Array.from(panel.querySelectorAll('[data-station-marker]'))
      .find(node => node.getAttribute('data-station-marker') === hoveredStationNode.id);
    if (!marker) return;

    const position = () => {
      const map = panel.getBoundingClientRect();
      const anchor = marker.getBoundingClientRect();
      const x = map.left + panel.clientLeft;
      const y = map.top + panel.clientTop;
      const pad = 12;
      // Fit inside both the map card and its visible portion when the page
      // is scrolled. Keep an inset and allow wrapping on narrow screens.
      const left = Math.max(pad, pad - x);
      const right = Math.min(panel.clientWidth - pad, document.documentElement.clientWidth - x - pad);
      const top = Math.max(pad, pad - y);
      const bottom = Math.min(panel.clientHeight - pad, document.documentElement.clientHeight - y - pad);
      const widthLimit = Math.max(0, right - left);
      tooltip.style.maxWidth = `${widthLimit}px`;
      const width = tooltip.offsetWidth;
      const height = tooltip.offsetHeight;
      const besideRight = anchor.right - x + 8;
      const besideLeft = anchor.left - x - width - 8;
      const suggestedX = besideRight + width <= right ? besideRight : besideLeft;
      const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
      const fittedX = right - left >= width
        ? clamp(suggestedX, left, right - width)
        : clamp(suggestedX, pad, panel.clientWidth - width - pad);
      const suggestedY = anchor.top - y;
      const fittedY = bottom - top >= height
        ? clamp(suggestedY, top, bottom - height)
        : clamp(suggestedY, pad, panel.clientHeight - height - pad);
      tooltip.style.left = `${fittedX}px`;
      tooltip.style.top = `${fittedY}px`;
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [hoveredStationNode, schedules, referenceTime, origin, destination, mapAlerts, scale, pan]);

  const updateMapTransform = (nextScale: number, nextPan: { x: number; y: number }) => {
    transformRef.current = { scale: nextScale, pan: nextPan };
    setScale(nextScale);
    setPan(nextPan);
    // The markers just moved, so an open popover would point at nothing.
    closeHotspot();
  };

  const handleZoomIn = () => {
    const { scale: currentScale, pan: currentPan } = transformRef.current;
    updateMapTransform(clampMapScale(currentScale + 0.25), currentPan);
  };
  const handleZoomOut = () => {
    const { scale: currentScale, pan: currentPan } = transformRef.current;
    updateMapTransform(clampMapScale(currentScale - 0.25), currentPan);
  };
  const handleResetZoom = () => updateMapTransform(1, { x: 0, y: 0 });

  const getPinchDetails = (points: { x: number; y: number }[]) => {
    const [first, second] = points;
    const rect = mapViewportRef.current?.getBoundingClientRect();
    if (!rect || !first || !second) return null;

    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      midpoint: {
        x: (first.x + second.x) / 2 - rect.left - rect.width / 2,
        y: (first.y + second.y) / 2 - rect.top - rect.height / 2,
      },
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    suppressStationClick.current = false;

    if (activePointers.current.size >= 2) {
      const details = getPinchDetails([...activePointers.current.values()]);
      if (details) {
        gesture.current = { type: 'pinch', ...details, scale, pan };
      }
    } else {
      gesture.current = {
        type: 'pan',
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        pan,
      };
    }
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointers.current.has(e.pointerId)) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const points = [...activePointers.current.values()];
    if (points.length >= 2 && gesture.current?.type === 'pinch') {
      const details = getPinchDetails(points);
      if (!details || gesture.current.distance === 0) return;
      const pinch = gesture.current;
      const nextScale = clampMapScale(pinch.scale * details.distance / pinch.distance);
      const anchoredPan = zoomMapAtPoint(pinch.scale, pinch.pan, nextScale, pinch.midpoint);
      updateMapTransform(nextScale, {
        x: anchoredPan.x + details.midpoint.x - pinch.midpoint.x,
        y: anchoredPan.y + details.midpoint.y - pinch.midpoint.y,
      });
      suppressStationClick.current = true;
      return;
    }

    const panGesture = gesture.current;
    if (panGesture?.type !== 'pan' || panGesture.pointerId !== e.pointerId) return;
    const deltaX = e.clientX - panGesture.x;
    const deltaY = e.clientY - panGesture.y;
    if (!suppressStationClick.current && Math.hypot(deltaX, deltaY) <= 4) return;
    suppressStationClick.current = true;
    // Capturing on pointerdown would send mouse clicks to the map instead of the marker.
    e.currentTarget.setPointerCapture(e.pointerId);
    updateMapTransform(scale, { x: panGesture.pan.x + deltaX, y: panGesture.pan.y + deltaY });
  };

  const finishPointerGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const remaining = [...activePointers.current.entries()];
    if (remaining.length >= 2) {
      const details = getPinchDetails(remaining.map(([, point]) => point));
      if (details) gesture.current = { type: 'pinch', ...details, scale, pan };
    } else if (remaining.length === 1) {
      const [pointerId, point] = remaining[0];
      gesture.current = { type: 'pan', pointerId, x: point.x, y: point.y, pan };
    } else {
      gesture.current = null;
      setIsDragging(false);
    }
  };

  useEffect(() => {
    const viewport = mapViewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const point = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      };
      const { scale: currentScale, pan: currentPan } = transformRef.current;
      const nextScale = clampMapScale(currentScale * Math.exp(-e.deltaY * 0.001));
      updateMapTransform(nextScale, zoomMapAtPoint(currentScale, currentPan, nextScale, point));
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    if (!corridorToast) return;
    const timer = window.setTimeout(() => {
      setCorridorToast((current) => (current?.id === corridorToast.id ? null : current));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [corridorToast]);

  const toggleCorridorFilter = (corridor: string) => {
    const isCurrentlyActive = activeCorridorFilters.includes(corridor);
    setActiveCorridorFilters(prev =>
      prev.includes(corridor) ? prev.filter(c => c !== corridor) : [...prev, corridor]
    );
    toastIdRef.current += 1;
    setCorridorToast({
      id: toastIdRef.current,
      message: `${corridor} corridor ${isCurrentlyActive ? 'disabled' : 'enabled'}.`,
      enabled: !isCurrentlyActive,
    });
  };

  const getNodeCoord = (name: string) => {
    const found = SCHEMATIC_NODES.find(n => n.name.toLowerCase() === name.toLowerCase() || n.id.toLowerCase() === name.toLowerCase());
    return found ? { x: found.x, y: found.y } : { x: 500, y: 400 };
  };

  const origCoord = getNodeCoord(origin);
  const destCoord = getNodeCoord(destination);

  const formatSliderTimeLabel = (mins: number) => {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const period = h24 >= 12 ? 'PM' : 'AM';
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  return (
    <div className="space-y-6 pb-12">
      
      {/* Top Slim Map Toolbar */}
      <div className="bg-[#111827]/90 backdrop-blur-xl rounded-2xl border border-slate-800 p-4 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-400 mr-1">Corridors:</span>
          {['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST'].map(corridor => {
            const active = activeCorridorFilters.includes(corridor);
            return (
              <button
                key={corridor}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCorridorFilter(corridor)}
                className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active ? 'bg-indigo-600/30 border-indigo-500/50 text-white shadow-sm' : 'bg-[#0b0f19] border-slate-800 text-slate-400'
                }`}
              >
                {corridor}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1 bg-[#0b0f19] p-1 rounded-xl text-xs font-bold border border-slate-800">
            <button onClick={() => setMapModeFilter('Railway')} className={`px-3 py-1.5 rounded-lg transition-all ${mapModeFilter === 'Railway' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}>RAIL</button>
            <button onClick={() => setMapModeFilter('BEST')} className={`px-3 py-1.5 rounded-lg transition-all ${mapModeFilter === 'BEST' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}>BUS</button>
            <button onClick={() => setMapModeFilter('All')} className={`px-3 py-1.5 rounded-lg transition-all ${mapModeFilter === 'All' ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}>ALL</button>
          </div>

          <div className="flex items-center space-x-2 bg-[#0b0f19] px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-slate-300">Sim: {formatSliderTimeLabel(sliderTime)}</span>
            <input
              type="range"
              min="480"
              max="1200"
              value={sliderTime}
              onChange={(e) => setSliderTime(Number(e.target.value))}
              className="w-28 accent-indigo-500 cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Interactive Map Canvas (col-span-8) */}
        <div ref={mapRef} className="lg:col-span-8 relative min-h-[720px] overflow-hidden bg-[#0b0f19] rounded-3xl border border-slate-800 shadow-2xl p-4 flex flex-col">
          {/* Floating Zoom & Reset Controls in Bottom-Right */}
          <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1.5 bg-[#111827]/90 backdrop-blur-xl p-1.5 rounded-2xl border border-slate-800 shadow-2xl">
            <button onClick={handleZoomIn} aria-label="Zoom in" className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer" title="Zoom In"><ZoomIn className="w-4 h-4" /></button>
            <button onClick={handleZoomOut} aria-label="Zoom out" className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer" title="Zoom Out"><ZoomOut className="w-4 h-4" /></button>
            <button onClick={handleResetZoom} aria-label="Reset zoom" className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer" title="Reset View"><RotateCcw className="w-4 h-4" /></button>
          </div>

          {/* Color-Coded Legend in Bottom-Left */}
          <div className="absolute bottom-4 left-4 z-20 bg-[#111827]/90 backdrop-blur-xl p-3 rounded-2xl border border-slate-800 shadow-2xl text-[11px] text-slate-300 space-y-1.5">
            <span className="font-bold text-white block">Corridor &amp; Severity Legend</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(LINE_HEX_COLORS).map(([line, col]) => (
                <span key={line} className="inline-flex items-center gap-1 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col }} />
                  {line}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-slate-800 text-[10px] text-slate-400">
              <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">L: Low</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 font-bold">M: Mod</span>
              <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 font-bold">H/C: Critical</span>
            </div>
          </div>

          {/* Hover Tooltip Popover */}
          {hoveredStationNode && (
            <div ref={tooltipRef} role="tooltip" className="absolute top-4 left-4 z-30 box-border bg-[#111827]/95 backdrop-blur-2xl p-3.5 rounded-2xl border border-indigo-500/40 shadow-2xl w-64 max-w-[calc(100%-2rem)] pointer-events-none space-y-1.5 text-slate-100 animate-fadeIn [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h5 className="text-sm font-bold text-white">{hoveredStationNode.name}</h5>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-950 text-indigo-300">{hoveredStationNode.corridors.join(' / ')}</span>
              </div>
              {hoveredMeta && <p className="text-[11px] text-slate-300">{hoveredMeta.fullName}</p>}
              <div className="space-y-1 text-[11px] pt-1 border-t border-slate-800 text-slate-300">
                <p>Next planned station time: <strong className="text-white">
                  {hoveredEstimate ? `${hoveredEstimate.kind} ${hoveredEstimate.time} IST${hoveredEstimate.nextDay ? ' (+1 day)' : ''}` : 'Unavailable for this trip'}
                </strong></p>
                {hoveredEstimate && <p className="text-slate-400 truncate">{hoveredEstimate.service} · Schedule estimate, not live</p>}
                <p>Crowd estimate: <strong className="text-emerald-300">{hoveredEstimate?.crowd?.label ?? 'Unavailable'}</strong> (heuristic, not live)</p>
                <p>Waterlogging risk: <strong className="text-amber-300">{hoveredMeta?.waterlogRisk ?? 'Unavailable'}</strong></p>
                <p>Advisory: <strong className="text-amber-300">
                  {hoveredAlerts.length ? hoveredAlerts.slice(0, 2).map(alert => `${alert.corridor}: ${alert.severity}`).join('; ')
                    : schedules ? 'No matching advisory for this trip' : 'Trip analysis unavailable'}
                  {hoveredAlerts.length > 2 && ` (+${hoveredAlerts.length - 2} more)`}
                </strong></p>
              </div>
            </div>
          )}

          {/* SVG Map Canvas with Pan/Zoom Transform */}
          <div
            ref={mapViewportRef}
            className={`relative flex-1 w-full h-full flex items-center justify-center overflow-hidden touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointerGesture}
            onPointerCancel={finishPointerGesture}
            onPointerLeave={finishPointerGesture}
          >
            <svg
              viewBox="0 0 1000 850"
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full transition-transform duration-75 ease-out"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, transformOrigin: '50% 50%' }}
            >
              {/* Corridor Lines */}
              {CORRIDOR_LINES.map((line) => {
                if (line.name === 'BEST' && !activeCorridorFilters.includes('BEST')) return null;
                if (line.name !== 'BEST' && !activeCorridorFilters.includes(line.name)) return null;

                return (
                  <g key={line.name}>
                    {line.nodes.slice(0, -1).map((from, index) => {
                      const to = line.nodes[index + 1];
                      return (
                        <line
                          key={`${from}-${to}`}
                          x1={getNodeCoord(from).x}
                          y1={getNodeCoord(from).y}
                          x2={getNodeCoord(to).x}
                          y2={getNodeCoord(to).y}
                          stroke={line.color}
                          strokeWidth="6"
                          strokeLinecap="round"
                          opacity="0.85"
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Glowing Animated Route Path */}
              <line
                x1={origCoord.x}
                y1={origCoord.y}
                x2={destCoord.x}
                y2={destCoord.y}
                stroke="#67e8f9"
                strokeWidth="10"
                strokeLinecap="round"
                opacity="0.95"
                className="animate-pulse shadow-2xl"
              />

              {/* Station Nodes */}
              {SCHEMATIC_NODES.map((node) => {
                const isOrig = node.name.toLowerCase() === origin.toLowerCase();
                const isDest = node.name.toLowerCase() === destination.toLowerCase();
                const isSelected = node.name.toLowerCase() === activeStationId.toLowerCase();

                return (
                  <g
                    key={node.id}
                    data-station-marker={node.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressStationClick.current) {
                        suppressStationClick.current = false;
                        return;
                      }
                      setActiveStationId(node.name);
                    }}
                    onMouseEnter={() => setHoveredStationId(node.name)}
                    onMouseLeave={() => setHoveredStationId(null)}
                    className="cursor-pointer group"
                  >
                    {isOrig || isDest ? (
                      <circle cx={node.x} cy={node.y} r="18" fill="none" stroke={isOrig ? '#a855f7' : '#22d3ee'} strokeWidth="2.5" className="animate-ping opacity-75" />
                    ) : null}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isOrig || isDest || isSelected ? 12 : 6}
                      fill={isOrig ? '#a855f7' : isDest ? '#22d3ee' : isSelected ? '#fbbf24' : '#3b82f6'}
                      stroke="#ffffff"
                      strokeWidth="2.5"
                      className="origin-center [transform-box:fill-box] transition-transform group-hover:scale-125"
                    />
                    {/* Dark Text-Halo Pill Background for Station Labels */}
                    <g transform={`translate(${node.x}, ${node.y - 16})`}>
                      <rect x="-36" y="-10" width="72" height="18" rx="9" fill="#0b0f19" fillOpacity="0.85" stroke="#334155" strokeWidth="1" />
                      <text
                        x="0"
                        y="3"
                        fill="#f8fafc"
                        fontSize="10"
                        fontWeight="bold"
                        textAnchor="middle"
                        className="select-none font-sans"
                      >
                        {node.name}
                      </text>
                    </g>
                  </g>
                );
              })}
              {showWaterlogging && <WaterloggingLayer selectedId={openHotspot?.id ?? null} onSelect={toggleHotspot} weatherMode={weatherMode} />}
            </svg>
          </div>

          {openHotspot && selectedHotspot && (
            <MapPopover key={openHotspot.id} marker={openHotspot.marker} mapRef={mapRef} onClose={closeHotspot}>
              <WaterloggingDetails hotspot={selectedHotspot} weatherMode={weatherMode} onClose={closeHotspot} />
            </MapPopover>
          )}
        </div>

        {/* Right Scrollable Detailed Station Inspector Panel (col-span-4) */}
        <div className="lg:col-span-4 bg-[#111827]/90 backdrop-blur-xl rounded-3xl border border-slate-800 shadow-2xl p-6 flex flex-col space-y-5 text-slate-100 max-h-[760px] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400">Station Inspector</span>
                <h3 className="text-base font-black text-white">{activeStationNode.name}</h3>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold border border-slate-700">
              {activeStationNode.id}
            </span>
          </div>

          {/* Working Set as Origin / Destination Buttons right at the top */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setOrigin(activeStationNode.name)}
              className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:opacity-95 text-white font-bold text-xs shadow-md transition-all text-center cursor-pointer"
            >
              Set as Origin
            </button>
            <button
              onClick={() => setDestination(activeStationNode.name)}
              className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:opacity-95 text-white font-bold text-xs shadow-md transition-all text-center cursor-pointer"
            >
              Set as Destination
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <span className="block text-slate-400 text-[11px] font-semibold mb-1">Corridors Served:</span>
              <div className="flex flex-wrap gap-1.5">
                {activeMeta.lines.map(c => (
                  <span key={c} className="px-2.5 py-1 rounded-lg bg-indigo-950/60 border border-indigo-800 text-indigo-300 font-bold text-[10px]">
                    {c} Line
                  </span>
                ))}
              </div>
            </div>

            {/* Live Line Health Bar */}
            <div className="p-3.5 rounded-2xl bg-[#0b0f19] border border-slate-800 space-y-2">
              <span className="font-bold text-white block">Live Line Health (Corridor Delays)</span>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Central Line:</span>
                  <strong className="text-amber-400">+8m (Slow line maintenance)</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Western Line:</span>
                  <strong className="text-emerald-400">On Time</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Harbour Line:</span>
                  <strong className="text-emerald-400">Normal</strong>
                </div>
              </div>
            </div>

            {/* Platform & Facility Status */}
            <div className="p-3.5 rounded-2xl bg-[#0b0f19] border border-slate-800 space-y-2">
              <span className="font-bold text-white block">Platform &amp; Facility Status</span>
              <ul className="space-y-1.5 text-slate-300 font-medium">
                <li className="flex items-center justify-between">
                  <span>Foot Overbridges (FOB):</span>
                  <strong className="text-emerald-400">2 Active (Normal Flow)</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>Escalators &amp; Lifts:</span>
                  <strong className="text-emerald-400">Operational</strong>
                </li>
                <li className="flex items-center justify-between">
                  <span>Waterlogging Risk:</span>
                  <strong className="text-amber-400">{activeMeta.waterlogRisk}</strong>
                </li>
              </ul>
            </div>

            {/* Nearby BEST Feeder Connections */}
            <div className="p-3.5 rounded-2xl bg-[#0b0f19] border border-slate-800 space-y-2">
              <span className="font-bold text-white block">Nearby BEST Feeder Connections</span>
              <div className="flex flex-wrap gap-1.5">
                {['Powai IIT', 'Kurla Depot', 'Bandra West Depot', 'Agarkar Chowk'].map(bus => (
                  <span key={bus} className="px-2 py-1 rounded bg-slate-800 text-slate-300 font-medium text-[10px] border border-slate-700">
                    {bus}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="font-bold text-white block">Next Heuristic Departures</span>
              <div className="space-y-1.5">
                {[
                  { time: '12:34 PM', service: 'Fast Local (CSMT Fast)', track: 'Fast', crowd: 'Moderate' },
                  { time: '12:40 PM', service: 'Slow Local (CSMT Slow)', track: 'Slow', crowd: 'Low' },
                  { time: '12:48 PM', service: 'Fast Local (CSMT Fast)', track: 'Fast', crowd: 'High' },
                ].map((dep, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-[#0b0f19] border border-slate-800 flex items-center justify-between font-mono">
                    <div>
                      <strong className="text-white block">{dep.time}</strong>
                      <span className="text-[10px] text-slate-400">{dep.service}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 text-[10px] font-bold">
                      {dep.crowd} Crowd
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-40 pointer-events-none flex justify-center sm:justify-end"
      >
        {corridorToast && (
          <div
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border shadow-2xl backdrop-blur-xl text-xs font-semibold max-w-sm w-full sm:w-auto ${
              corridorToast.enabled
                ? 'bg-[#111827]/95 border-emerald-500/40 text-emerald-100'
                : 'bg-[#111827]/95 border-slate-700 text-slate-200'
            }`}
          >
            <Check
              className={`w-4 h-4 shrink-0 ${corridorToast.enabled ? 'text-emerald-400' : 'text-slate-400'}`}
              aria-hidden="true"
            />
            <span className="flex-1">{corridorToast.message}</span>
            <button
              type="button"
              onClick={() => setCorridorToast(null)}
              aria-label="Dismiss corridor notification"
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

    </div>
  );
};
