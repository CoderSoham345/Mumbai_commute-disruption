import React, { useEffect, useRef } from 'react';
import { SCHEMATIC_NODES } from '../data/mumbaiTransitData';
import { SEVERITY_LEVELS, usableHotspots, type WaterloggingHotspot } from '../data/waterloggingHotspots';
import { monsoonDelayMins, scaleMultiplierForWeather } from '../services/waterloggingRisk';
import type { WeatherMode } from '../types/commute';

const DEFAULT_BYPASS_NOTE = 'No verified bypass route documented yet.';

const summary = (spot: WaterloggingHotspot, weatherMode: WeatherMode = 'heavy_rain') => {
  const level = SEVERITY_LEVELS[spot.severity];
  if (weatherMode === 'normal') {
    return `${spot.name} (${spot.corridor} corridor): ${level.label} risk (dry weather — no active rain buffer). ${spot.description}`;
  }
  const multiplier = scaleMultiplierForWeather(level.multiplier, weatherMode);
  const bufferMins = monsoonDelayMins(0, multiplier, weatherMode);
  const modeText = weatherMode === 'light_rain' ? 'Light Rain' : 'Heavy Rain';
  return `${spot.name} (${spot.corridor} corridor): ${level.label} risk, ${multiplier}x (+${bufferMins}m buffer in ${modeText}). ${spot.description}`;
};

function position({ anchor }: WaterloggingHotspot) {
  const from = SCHEMATIC_NODES.find(node => node.id === anchor?.from);
  const to = SCHEMATIC_NODES.find(node => node.id === anchor?.to);
  if (!anchor || !from || !to) return null;
  const x = from.x + (to.x - from.x) * anchor.ratio;
  const y = from.y + (to.y - from.y) * anchor.ratio;
  return { x, y, markerX: x + (anchor.dx ?? 0), markerY: y + (anchor.dy ?? 0) };
}

export const WaterloggingLayer: React.FC<{ selectedId: string | null; onSelect: (id: string, marker: SVGGElement) => void; weatherMode?: WeatherMode }> = ({ selectedId, onSelect, weatherMode = 'heavy_rain' }) => (
  <g aria-label="Waterlogging hotspots">
    {usableHotspots().map(spot => {
      const point = position(spot);
      if (!point) return null;
      const level = SEVERITY_LEVELS[spot.severity];
      const text = summary(spot, weatherMode);
      const isPulsing = spot.severity === 'high' || spot.severity === 'critical';
      return (
        <g
          key={spot.id}
          data-hotspot={spot.id}
          role="button"
          tabIndex={0}
          aria-label={text}
          aria-pressed={selectedId === spot.id}
 feat/212-waterlogging-hotspots
          onClick={(event) => {
            event.stopPropagation();
            onSelect(spot.id);
          }}

          onClick={event => onSelect(spot.id, event.currentTarget)}
 main
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            onSelect(spot.id, event.currentTarget);
          }}
          className="cursor-pointer"
        >
          <title>{text}</title>
          <line x1={point.x} y1={point.y} x2={point.markerX} y2={point.markerY} stroke={level.color} strokeWidth="2" />
          {isPulsing && (
            <circle
              data-hotspot-ring={spot.id}
              cx={point.markerX}
              cy={point.markerY}
              r={selectedId === spot.id ? 20 : 17}
              fill="none"
              stroke={level.color}
              strokeWidth="2.5"
              className="motion-safe:animate-ping opacity-75 pointer-events-none"
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
          )}
          <circle cx={point.markerX} cy={point.markerY} r={selectedId === spot.id ? 16 : 13} fill={level.color} stroke="#ffffff" strokeWidth="3" />
          <text x={point.markerX} y={point.markerY + 4} fill="#ffffff" fontSize="12" fontWeight="bold" textAnchor="middle">{level.symbol}</text>
        </g>
      );
    })}
  </g>
);

export const WaterloggingLegend: React.FC = () => (
  <ul aria-label="Waterlogging severity" className="flex flex-wrap gap-2 text-[10px] text-slate-300">
    {Object.values(SEVERITY_LEVELS).map(level => (
      <li key={level.label} className="flex items-center gap-1">
        <span aria-hidden="true" className="w-4 h-4 rounded-full text-white font-bold flex items-center justify-center" style={{ backgroundColor: level.color }}>{level.symbol}</span>
        {level.label}
      </li>
    ))}
  </ul>
);

export const WaterloggingDetails: React.FC<{ hotspot: WaterloggingHotspot; onClose: () => void; weatherMode?: WeatherMode }> = ({ hotspot, onClose, weatherMode = 'heavy_rain' }) => {
  const level = SEVERITY_LEVELS[hotspot.severity];
  const bypassText = hotspot.alternateBypass?.trim() || DEFAULT_BYPASS_NOTE;
  const multiplier = weatherMode === 'normal' ? 1 : scaleMultiplierForWeather(level.multiplier, weatherMode);
  const activeBuffer =
    weatherMode === 'normal'
      ? 'Dry weather — no active rain buffer.'
      : `${multiplier}x (+${monsoonDelayMins(0, multiplier, weatherMode)}m buffer in ${weatherMode === 'light_rain' ? 'Light Rain' : 'Heavy Rain'}).`;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="z-20 bg-[#111827]/95 backdrop-blur-xl rounded-2xl p-4 border border-slate-700/80 shadow-2xl text-xs text-slate-100 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-white leading-snug">{hotspot.name}</h4>
          <p className="text-[11px] text-slate-400">{hotspot.corridor} corridor</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
            style={{ backgroundColor: level.color }}
          >
            {level.label}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hotspot details"
            className="px-2 py-0.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      <p className="text-[11px] text-slate-200 leading-relaxed">{hotspot.description}</p>

      <p className="text-[11px] text-amber-300 font-medium">{activeBuffer}</p>

      <div className="pt-2 border-t border-slate-800 text-[11px]">
        <span className="font-semibold text-slate-300 block">Suggested bypass:</span>
        <span className="text-slate-400">{bypassText}</span>
      </div>

      <p className="text-[10px] text-slate-400">Static hotspot estimate, not a live flood report.</p>
    </div>
  );
};
