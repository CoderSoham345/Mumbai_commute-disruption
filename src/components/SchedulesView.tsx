/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ScheduleRow, TrainMetadataTag } from '../types/commute';
import { formatCount } from '../utils/formatCount';
import { estimateCrowdComfort, estimateCrowdTrend, inferRailDirection, type CrowdLevel } from '../utils/crowdComfort';
import { adjustScheduleRow, getDefaultServiceDay, type ServiceDay } from '../utils/serviceDay';
import { TrainMetadataBadges, getScheduleMetadataTags } from './TrainMetadataBadges';
import { CrowdLevelInfo } from './CrowdLevelInfo';

const crowdStyle = {
  Low: { y: 13, color: '#4ADE80' },
  Moderate: { y: 8, color: '#FBBF24' },
  High: { y: 3, color: '#F87171' },
};

function CrowdSparkline({ levels }: { levels: readonly [CrowdLevel, CrowdLevel, CrowdLevel] }) {
  const [before, now, after] = levels;
  const change = crowdStyle[before].y - crowdStyle[after].y;
  const trend = change > 0 ? 'rising' : change < 0 ? 'easing' : 'steady';
  const label = `Crowd trend: ${trend} (estimated). 30 minutes before: ${before}, now: ${now}, in 30 minutes: ${after}`;
  const points = levels.map((level, i) => ({ x: 3 + i * 21, ...crowdStyle[level] }));

  return (
    <span className="flex items-center gap-2 text-xs" style={{ color: crowdStyle[now].color }}>
      {now} Crowd
      <svg width="48" height="16" viewBox="0 0 48 16" role="img" aria-label={label} className="shrink-0">
        <title>{label}</title>
        <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.5" />
        {points.map(({ x, y, color }) => <circle key={x} cx={x} cy={y} r="2.5" fill={color} />)}
      </svg>
    </span>
  );
}

export type ScheduleTagFilter = 'All' | TrainMetadataTag;

export type ScheduleDensity = 'comfortable' | 'compact';

const DENSITY_STORAGE_KEY = 'live-schedules-density';

export interface ScheduleFilterState {
  searchQuery: string;
  serviceFilter: 'All' | 'Train' | 'BEST';
  trackFilter: 'All' | 'Fast' | 'Slow';
  directionFilter: 'All' | 'Up' | 'Down';
  crowdFilter: 'All' | CrowdLevel;
  tagFilter?: ScheduleTagFilter;
  serviceDay?: ServiceDay;
}

/** Maps unambiguous rail corridor direction to Mumbai railway Up (inbound) / Down (outbound). */
export function getTripDirectionLabel(origin: string, destination: string): 'Up' | 'Down' | null {
  const dir = inferRailDirection(origin, destination);
  if (dir === 'inbound') return 'Up';
  if (dir === 'outbound') return 'Down';
  return null;
}

export function filterSchedules(
  rows: ScheduleRow[],
  filters: ScheduleFilterState,
  origin: string,
  destination: string,
): ScheduleRow[] {
  const query = filters.searchQuery.trim().toLowerCase();
  const tripDirection = filters.directionFilter === 'All' ? null : getTripDirectionLabel(origin, destination);
  const activeTagFilter = filters.tagFilter ?? 'All';

  return rows.filter((row) => {
    if (filters.serviceFilter !== 'All' && row.mode !== filters.serviceFilter) return false;

    if (activeTagFilter !== 'All') {
      if (row.mode !== 'Train') return false;
      if (!getScheduleMetadataTags(row).includes(activeTagFilter)) return false;
    }

    if (filters.trackFilter !== 'All') {
      if (row.mode !== 'Train') return false;
      if (row.trainType) {
        if (row.trainType !== filters.trackFilter) return false;
      } else {
        const name = row.lineOrRoute.toLowerCase();
        if (filters.trackFilter === 'Fast' && (!name.includes('fast') || name.includes('semi-fast'))) return false;
        if (filters.trackFilter === 'Slow' && !name.includes('slow')) return false;
      }
    }

    if (filters.directionFilter !== 'All') {
      if (row.mode !== 'Train') return false;
      if (tripDirection === null || tripDirection !== filters.directionFilter) return false;
    }

    if (filters.crowdFilter !== 'All') {
      const crowd = estimateCrowdComfort(row, origin, destination, filters.serviceDay);
      if (crowd?.level !== filters.crowdFilter) return false;
    }

    if (query) {
      const haystack = [
        row.lineOrRoute,
        row.scheduledDeparture,
        row.adjustedDeparture,
        row.platformOrFrequency,
        row.status,
        row.statusNote,
        ...getScheduleMetadataTags(row),
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

interface SchedulesViewProps {
  onFiltersReset?: () => void;
  schedules: ScheduleRow[];
  origin: string;
  destination: string;
  travelTime: string;
  onSelectSchedule?: (schedule: ScheduleRow) => void;
  /** Sets the default day type; tests pass a fixed date. */
  now?: Date;
}

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  onFiltersReset,
  schedules, travelTime, origin, destination, onSelectSchedule, now,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<'All' | 'Train' | 'BEST'>('All');
  const [trackFilter, setTrackFilter] = useState<'All' | 'Fast' | 'Slow'>('All');
  const [directionFilter, setDirectionFilter] = useState<'All' | 'Up' | 'Down'>('All');
  const [crowdFilter, setCrowdFilter] = useState<'All' | CrowdLevel>('All');
  const [tagFilter, setTagFilter] = useState<ScheduleTagFilter>('All');
  const [serviceDay, setServiceDay] = useState<ServiceDay>(() => getDefaultServiceDay(now));
  const [selectedRow, setSelectedRow] = useState<ScheduleRow | null>(null);
  const [density, setDensity] = useState<ScheduleDensity>(() => {
    try {
      return window.localStorage.getItem(DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'comfortable';
    } catch {
      return 'comfortable';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // Density still applies for this session if storage is unavailable.
    }
  }, [density]);

  const fallbackSchedules: ScheduleRow[] = schedules.length > 0 ? schedules : [
    {
      id: 'sch-1',
      mode: 'Train',
      lineOrRoute: 'Central Fast Local',
      metadataTags: ['15-Car'],
      scheduledDeparture: travelTime,
      adjustedDeparture: travelTime,
      durationMins: 38,
      adjustedDurationMins: 42,
      status: 'On Time',
      statusNote: 'On Time (Diverted via slow line)',
      platformOrFrequency: 'Platform 2'
    },
    {
      id: 'sch-2',
      mode: 'Train',
      lineOrRoute: 'Central Slow Local',
      metadataTags: ['12-Car', 'Ladies Special'],
      scheduledDeparture: '08:45 AM',
      adjustedDeparture: '08:50 AM',
      durationMins: 46,
      adjustedDurationMins: 50,
      status: 'Delayed',
      statusNote: 'Minor 4-min delay expected',
      platformOrFrequency: 'Platform 1'
    },
    {
      id: 'sch-3',
      mode: 'BEST',
      lineOrRoute: '398 Ltd',
      scheduledDeparture: '09:00 AM',
      adjustedDeparture: '09:00 AM',
      durationMins: 35,
      adjustedDurationMins: 35,
      status: 'Available',
      statusNote: 'Regular feeder operation',
      platformOrFrequency: 'Every 12 mins'
    }
  ];

  const tripDirection = getTripDirectionLabel(origin, destination);
  const visibleSchedules = filterSchedules(
    fallbackSchedules.map((row) => adjustScheduleRow(row, serviceDay)),
    { searchQuery, serviceFilter, trackFilter, directionFilter, crowdFilter, tagFilter, serviceDay },
    origin,
    destination,
  );
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    serviceFilter !== 'All' ||
    trackFilter !== 'All' ||
    directionFilter !== 'All' ||
    crowdFilter !== 'All' ||
    tagFilter !== 'All';

  const cellPadding = density === 'compact' ? 'px-3.5 py-1.5' : 'p-3.5';

  const handleClearFilters = () => {
    onFiltersReset?.();
    setSearchQuery('');
    setServiceFilter('All');
    setTrackFilter('All');
    setDirectionFilter('All');
    setCrowdFilter('All');
    setTagFilter('All');
  };

  const handleSelectRow = (row: ScheduleRow) => {
    setSelectedRow(row);
    onSelectSchedule?.(row);
  };

  return (
    <div className="space-y-6 pb-12">
      
      {/* Header bar */}
      <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-6 border border-slate-800 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-white uppercase tracking-wider">INTELLIGENT SCHEDULE WORKBENCH</h2>
          <p className="text-xs text-slate-400">Suburban railway & BEST bus live operational timetable</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Filter schedules by service" className="flex items-center space-x-1 bg-[#0b0f19] p-1 rounded-2xl border border-slate-800 text-xs font-bold">
            <button type="button" aria-pressed={serviceFilter === 'All'} onClick={() => setServiceFilter('All')} className={`px-3 py-2 rounded-xl transition-all ${serviceFilter === 'All' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>All Services</button>
            <button type="button" aria-pressed={serviceFilter === 'Train'} onClick={() => setServiceFilter('Train')} className={`px-3 py-2 rounded-xl transition-all ${serviceFilter === 'Train' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>Suburban Trains</button>
            <button type="button" aria-pressed={serviceFilter === 'BEST'} onClick={() => setServiceFilter('BEST')} className={`px-3 py-2 rounded-xl transition-all ${serviceFilter === 'BEST' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>BEST Buses</button>
          </div>
        </div>
      </div>

      {/* Advanced Filter Toolbar: Search, Track, Direction, Crowd */}
      <div className="bg-[#111827]/80 backdrop-blur-xl rounded-2xl p-4 border border-slate-800 shadow-xl flex flex-wrap items-center gap-4 text-xs">
        <div className="flex-1 min-w-[200px]">
          <label htmlFor="schedule-search" className="sr-only">Search schedules</label>
          <input
            id="schedule-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search service, time, platform, status..."
            className="w-full bg-[#0b0f19] border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div role="group" aria-label="Timetable day type" className="flex items-center space-x-2">
          <span className="text-slate-400 font-bold">Day:</span>
          {(['weekday', 'weekend'] as const).map(day => (
            <button
              key={day}
              type="button"
              aria-pressed={serviceDay === day}
              onClick={() => setServiceDay(day)}
              className={`px-3 py-1 rounded-lg font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${serviceDay === day ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800'}`}
            >
              {day === 'weekday' ? 'Weekday' : 'Weekend & Holiday'}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Filter schedules by track" className="flex items-center space-x-2">
          <span className="text-slate-400 font-bold">Track:</span>
          {(['All', 'Fast', 'Slow'] as const).map(t => (
            <button
              key={t}
              type="button"
              aria-pressed={trackFilter === t}
              onClick={() => setTrackFilter(t)}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${trackFilter === t ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800'}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Filter schedules by direction" className="flex items-center space-x-2">
          <span className="text-slate-400 font-bold">Direction:</span>
          {(['All', 'Up', 'Down'] as const).map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={directionFilter === d}
              onClick={() => setDirectionFilter(d)}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${directionFilter === d ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800'}`}
            >
              {d}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Filter schedules by crowd level" className="flex items-center space-x-2">
          <span className="text-slate-400 font-bold">Crowd:</span>
          <CrowdLevelInfo />
          {(['All', 'Low', 'Moderate', 'High'] as const).map(c => (
            <button
              key={c}
              type="button"
              aria-pressed={crowdFilter === c}
              onClick={() => setCrowdFilter(c)}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${crowdFilter === c ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800'}`}
            >
              {c}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Filter schedules by coach or special" className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400 font-bold mr-0.5">Coach:</span>
          {(['All', 'AC Local', 'Ladies Special', '12-Car', '15-Car'] as const).map(tag => (
            <button
              key={tag}
              type="button"
              aria-pressed={tagFilter === tag}
              onClick={() => setTagFilter(tag)}
              className={`px-2.5 py-1 rounded-full font-bold transition-all ${tagFilter === tag ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800 hover:text-slate-200'}`}
            >
              {tag}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Table density" className="flex items-center space-x-2">
          <span className="text-slate-400 font-bold">Density:</span>
          {(['comfortable', 'compact'] as const).map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={density === d}
              onClick={() => setDensity(d)}
              className={`px-3 py-1 rounded-lg font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${density === d ? 'bg-indigo-600 text-white' : 'bg-[#0b0f19] text-slate-400 border border-slate-800'}`}
            >
              {d === 'comfortable' ? 'Comfortable' : 'Compact'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleClearFilters}
          disabled={!hasActiveFilters}
          className="px-3 py-1.5 rounded-lg font-bold border transition-all bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Clear Filters
        </button>
      </div>

      {serviceDay === 'weekend' && (
        <p role="status" className="w-fit text-xs text-amber-300 bg-amber-950/60 border border-amber-800 rounded-2xl px-4 py-2">
          Sunday mega blocks and reduced frequency are common. Check advisories before you travel.
        </p>
      )}

      {directionFilter !== 'All' && tripDirection === null && (
        <p role="status" className="text-xs text-amber-300 bg-amber-950/60 border border-amber-800 rounded-2xl px-4 py-2.5">
          Up/Down direction cannot be determined unambiguously for {origin} → {destination} because ScheduleRow has no per-row direction field and the stations do not resolve to a single rail corridor.
        </p>
      )}

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {formatCount(visibleSchedules.length, 'available schedule row', 'available schedule rows')}.
      </p>

      {/* Schedules Table */}
      <div className="bg-[#111827]/80 backdrop-blur-xl rounded-3xl p-6 border border-slate-800 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white">Live Timetable & Candidate Departures</h3>
          <span className="text-xs font-semibold text-slate-400">
            {formatCount(visibleSchedules.length, 'result', 'results')}
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full min-w-[900px] table-fixed text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-bold bg-[#0b0f19]/80">
                <th className={`w-[22%] ${cellPadding}`}>Service</th>
                <th className={`w-[16%] ${cellPadding}`}>Route</th>
                <th className={`w-[12%] ${cellPadding}`}>Scheduled</th>
                <th className={`w-[12%] ${cellPadding}`}>Adjusted ETA</th>
                <th className={`w-[26%] ${cellPadding}`}>Platform / Line Note</th>
                <th className={`w-[12%] ${cellPadding}`}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {visibleSchedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400 font-medium">
                    No schedules match your current search and filters.
                  </td>
                </tr>
              ) : (
                visibleSchedules.map((row) => {
                  const trend = estimateCrowdTrend(row, origin, destination, serviceDay);
                  const isSelected = selectedRow?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => handleSelectRow(row)}
                      className={`hover:bg-indigo-950/40 transition-colors cursor-pointer ${isSelected ? 'bg-indigo-950/50' : ''}`}
                    >
                      <td className={`${cellPadding} font-bold text-white`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectRow(row);
                          }}
                          className="text-left hover:underline text-indigo-300 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                        >
                          {row.lineOrRoute}
                        </button>
                        <TrainMetadataBadges schedule={row} className="mt-1" />
                      </td>
                      <td className={`${cellPadding} text-slate-300`}>{origin} → {destination}</td>
                      <td className={`${cellPadding} font-mono text-slate-400`}>{row.scheduledDeparture}</td>
                      <td className={`${cellPadding} font-mono font-bold text-white`}>{row.adjustedDeparture}</td>
                      <td className={`${cellPadding} text-slate-300`}>
                        <div className="truncate">{row.platformOrFrequency} · {row.statusNote}</div>
                        {trend ? <CrowdSparkline levels={trend} /> : 'Moderate Crowd'}
                      </td>
                      <td className={cellPadding}>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-950/80 text-indigo-300 border border-indigo-800">
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
