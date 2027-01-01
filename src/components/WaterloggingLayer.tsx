import React from 'react';
import { SCHEMATIC_NODES } from '../data/mumbaiTransitData';
import { SEVERITY_LEVELS, usableHotspots, type WaterloggingHotspot } from '../data/waterloggingHotspots';
import { monsoonDelayMins, scaleMultiplierForWeather } from '../services/waterloggingRisk';
import type { WeatherMode } from '../types/commute';

const summary = (spot: WaterloggingHotspot, weatherMode: WeatherMode = 'heavy_rain') => {
  const level = SEVERITY_LEVELS[spot.severity];
  const activeMode: WeatherMode = weatherMode === 'normal' ? 'heavy_rain' : weatherMode;
  const multiplier = scaleMultiplierForWeather(level.multiplier, activeMode);
  const bufferMins = monsoonDelayMins(0, multiplier, activeMode);
  const modeText = activeMode === 'light_rain' ? 'Light Rain' : 'Heavy Rain';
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
      return (
        <g
          key={spot.id}
          data-hotspot={spot.id}
          role="button"
          tabIndex={0}
          aria-label={text}
          aria-pressed={selectedId === spot.id}
          onClick={event => onSelect(spot.id, event.currentTarget)}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            onSelect(spot.id, event.currentTarget);
          }}
          className="cursor-pointer"
        >
          <title>{text}</title>
          <line x1={point.x} y1={point.y} x2={point.markerX} y2={point.markerY} stroke={level.color} strokeWidth="2" />
          <circle cx={point.markerX} cy={point.markerY} r={selectedId === spot.id ? 16 : 13} fill={level.color} stroke="#ffffff" strokeWidth="3" />
          <text x={point.markerX} y={point.markerY + 4} fill="#ffffff" fontSize="12" fontWeight="bold" textAnchor="middle">{level.symbol}</text>
        </g>
      );
    })}
  </g>
);

export const WaterloggingLegend: React.FC = () => (
  <ul aria-label="Waterlogging severity" className="flex flex-wrap gap-2 pl-5 text-[10px]">
    {Object.values(SEVERITY_LEVELS).map(level => (
      <li key={level.label} className="flex items-center gap-1">
        <span aria-hidden="true" className="w-4 h-4 rounded-full text-white font-bold flex items-center justify-center" style={{ backgroundColor: level.color }}>{level.symbol}</span>
        {level.label}
      </li>
    ))}
  </ul>
);

export const WaterloggingDetails: React.FC<{ hotspot: WaterloggingHotspot; onClose: () => void; weatherMode?: WeatherMode }> = ({ hotspot, onClose, weatherMode = 'heavy_rain' }) => (
  <div role="status" className="z-20 flex items-start justify-between gap-3 bg-white rounded-2xl p-4 border border-slate-200 shadow-xl text-xs text-slate-800">
    <div>
      <p>{summary(hotspot, weatherMode)}</p>
      <p className="text-[10px] text-slate-500">Static hotspot estimate, not a live flood report.</p>
    </div>
    <button type="button" onClick={onClose} className="font-bold underline">Close</button>
  </div>
);
