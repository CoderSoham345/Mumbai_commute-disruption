/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type VerdictLevel = 'NO IMPACT' | 'MINOR DELAY' | 'REROUTE NEEDED';
export type SeverityType = 'Block' | 'Cancellation' | 'Diversion' | 'Delay' | 'Maintenance' | 'General';
export type CorridorType = 'Central' | 'Western' | 'Harbour' | 'Trans-Harbour' | 'BEST' | 'General';
export type CommuteModeFilter = 'All' | 'Train' | 'BEST';

export interface StationNode {
  id: string;
  name: string;
  corridors: CorridorType[];
  x: number;
  y: number;
  isTransfer?: boolean;
}

export interface TransitLine {
  name: CorridorType;
  color: string;
  nodes: string[];
}

export interface BestBusRoute {
  routeNo: string;
  name: string;
  stops: string[];
  durationMins: number;
  frequency: string;
}

export interface StationSegment {
  from: string;
  to: string;
}

export interface TimeWindow {
  start: string;
  end: string;
  isSpecified: boolean;
}

export interface AdvisoryItem {
  id: string;
  rawText: string;
  corridor: CorridorType;
  severity: SeverityType;
  affectedSegment: StationSegment;
  timeWindow: TimeWindow;
  summary: string;
}

export interface MatchedAdvisory extends AdvisoryItem {
  isRelevant: boolean;
  matchReason: string;
}

export interface FilteredAdvisory extends AdvisoryItem {
  ignoreReason: string;
}

export interface ScheduleRow {
  id: string;
  mode: 'Train' | 'BEST';
  lineOrRoute: string;
  trainType?: 'Slow' | 'Fast' | 'Semi-Fast' | 'AC Local';
  scheduledDeparture: string;
  adjustedDeparture: string;
  durationMins: number;
  adjustedDurationMins: number;
  status: 'On Time' | 'Delayed' | 'Diverted' | 'Cancelled' | 'Congested' | 'Available';
  statusNote: string;
  platformOrFrequency: string;
  stopByStop?: { station: string; timeOffsetMins: number }[];
}

export interface MapSegmentAlert {
  from: string;
  to: string;
  corridor: CorridorType;
  severity: SeverityType;
}

export interface TimeShiftOption {
  label: string;
  offsetMinutes: number;
  departureTime: string;
  arrivalTime: string;
  delayMins: number;
  status: 'Avoids Block' | 'Hits Block' | 'Minor Impact';
  isBestWindow: boolean;
}

export interface RerouteComparison {
  name: string;
  type: 'Train' | 'BEST' | 'Mixed';
  travelTimeMins: number;
  delayMins: number;
  peakBufferMins?: number;
  disruptionExposure: 'None' | 'Low' | 'Medium' | 'High';
  tradeOff: string;
}

export interface AnalyzeRequest {
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: CommuteModeFilter;
  advisoriesText: string;
  tone: 'casual' | 'formal';
  useBackend: boolean;
  backendBaseUrl: string;
}

export interface StationAccessAdvisory {
  id: string;
  station: string;
  restriction: string;
  accessPoint: string;
  message: string;
  activeWindow: {
    start: string;
    end: string;
  };
  source: 'curated-demo';
}

export interface AnalysisResult {
    stationAccessAdvisories?: StationAccessAdvisory[];
verdict: VerdictLevel;
  estimatedDelay: string;
  matchedCount: number;
  filteredCount: number;
  explanation: string;
  alternativeAction: string;
  matchedAlerts: MatchedAdvisory[];
  filteredAlerts: FilteredAdvisory[];
  schedules: ScheduleRow[];
  mapAlerts: MapSegmentAlert[];
  timeShifts: TimeShiftOption[];
  reroutes: RerouteComparison[];
  statusPingMessage: {
    casual: string;
    formal: string;
  };
  engineMode: 'Client Preview' | 'Backend API' | 'fallback';
}
