/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CommuteModeFilter, ScheduleRow, TimeShiftOption, WeatherMode } from '../types/commute';

export const UNDO_TOAST_DURATION_MS = 5000;

export const DEFAULT_WORKBENCH_ORIGIN = 'Bhandup';
export const DEFAULT_WORKBENCH_DESTINATION = 'CSMT';
export const DEFAULT_WORKBENCH_TRAVEL_TIME = '12:30 PM';
export const DEFAULT_WORKBENCH_BUFFER_MINUTES = 30;
export const DEFAULT_WORKBENCH_MODE_FILTER: CommuteModeFilter = 'All';
export const DEFAULT_WORKBENCH_WEATHER_MODE: WeatherMode = 'normal';

export interface PlannerSnapshot {
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: CommuteModeFilter;
  weatherMode: WeatherMode;
  rawAdvisoriesText: string;
  selectedTimeShift: TimeShiftOption | null;
  selectedTrip: ScheduleRow | null;
}

export function createDefaultPlannerSnapshot(defaultAdvisoriesText: string): PlannerSnapshot {
  return {
    origin: DEFAULT_WORKBENCH_ORIGIN,
    destination: DEFAULT_WORKBENCH_DESTINATION,
    travelTime: DEFAULT_WORKBENCH_TRAVEL_TIME,
    bufferMinutes: DEFAULT_WORKBENCH_BUFFER_MINUTES,
    modeFilter: DEFAULT_WORKBENCH_MODE_FILTER,
    weatherMode: DEFAULT_WORKBENCH_WEATHER_MODE,
    rawAdvisoriesText: defaultAdvisoriesText,
    selectedTimeShift: null,
    selectedTrip: null,
  };
}

export function isPlannerAtDefault(
  snapshot: PlannerSnapshot,
  defaultAdvisoriesText: string,
): boolean {
  return (
    snapshot.origin === DEFAULT_WORKBENCH_ORIGIN &&
    snapshot.destination === DEFAULT_WORKBENCH_DESTINATION &&
    snapshot.travelTime === DEFAULT_WORKBENCH_TRAVEL_TIME &&
    snapshot.bufferMinutes === DEFAULT_WORKBENCH_BUFFER_MINUTES &&
    snapshot.modeFilter === DEFAULT_WORKBENCH_MODE_FILTER &&
    snapshot.weatherMode === DEFAULT_WORKBENCH_WEATHER_MODE &&
    snapshot.rawAdvisoriesText === defaultAdvisoriesText
  );
}
