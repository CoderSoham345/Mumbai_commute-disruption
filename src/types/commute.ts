/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type VerdictLevel = 'NO IMPACT' | 'MINOR DELAY' | 'REROUTE NEEDED';
export type SeverityType = 'Block' | 'Cancellation' | 'Diversion' | 'Delay' | 'Maintenance' | 'General';
export type CorridorType = 'Central' | 'Western' | 'Harbour' | 'Trans-Harbour' | 'BEST' | 'General';
export type TransitRouteLine = Exclude<CorridorType, 'BEST' | 'General'> | 'Metro Line 1' | 'Monorail';
export type RoutePathProvenance = 'confirmed' | 'inferred';
export type CommuteModeFilter = 'All' | 'Train' | 'BEST';
export type WeatherMode = 'normal' | 'light_rain' | 'heavy_rain';
export type TrackType = 'FAST' | 'SLOW' | 'ALL';
export type DirectionType = 'UP' | 'DOWN' | 'BOTH';
export type TrainMetadataTag = '12-Car' | '15-Car' | 'AC Local' | 'Ladies Special';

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

export type BestServiceType = 'AC' | 'NON-AC' | 'LIMITED';
export type BestRouteStatus = 'ACTIVE' | 'CURTAILED' | 'DIVERTED';

export interface BestRouteDiversion {
  reason: string;
  via: string;
}

export interface BestBusRoute {
  routeNo: string;
  name: string;
  /** Full scheduled route, terminus to terminus. */
  stops: string[];
  durationMins: number;
  frequency: string;
  serviceType: BestServiceType;
  status: BestRouteStatus;
  /** Stops currently served. Only set when status is CURTAILED (a subset of 'stops'). */
  servedStops?: string[];
  /** Details of the active detour. Only set when status is DIVERTED. */
  diversion?: BestRouteDiversion;
}

export interface FeederConnector {
  id: string;
  /** Rail station where the commuter switches to the BEST feeder bus. */
  station: string;
  /** Nearby connector stop served by the feeder bus. */
  stopName: string;
  /** Optional illustrative BEST route number. */
  routeNo?: string;
  /** Estimated in-bus travel time in minutes (placeholder — confirm with maintainer). */
  rideMinutes: number;
  /** Estimated wait / boarding buffer in minutes (placeholder — confirm with maintainer). */
  bufferMinutes: number;
}

export interface FeederLeg {
  connectorId: string;
  station: string;
  stopName: string;
  routeNo?: string;
  rideMinutes: number;
  bufferMinutes: number;
  totalMinutes: number;
}

/** How one BEST feeder route fits the commuter's selected trip. */
export interface FeederAssessment {
  routeNo: string;
  name: string;
  serviceType: BestServiceType;
  status: BestRouteStatus;
  /** Stops the route currently serves (equals the full route unless CURTAILED). */
  servedStops: string[];
  diversion?: BestRouteDiversion;
  /** False when the route is CURTAILED and no longer reaches the trip's origin or destination. */
  servesTrip: boolean;
  recommended: boolean;
  note: string;
}

export interface StationSegment {
  from: string;
  to: string;
}

export interface TransitRoutePath {
  origin: string;
  destination: string;
  corridors: TransitRouteLine[];
  hubs: string[];
  provenance?: RoutePathProvenance;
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
  trackType?: TrackType;
  direction?: DirectionType;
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
  routePath?: TransitRoutePath;
  trainType?: 'Slow' | 'Fast' | 'Semi-Fast' | 'AC Local';
  /** Optional rake / coach metadata tags (e.g. '12-Car', '15-Car', 'AC Local', 'Ladies Special'). */
  metadataTags?: TrainMetadataTag[];
  scheduledDeparture: string;
  adjustedDeparture: string;
  durationMins: number;
  adjustedDurationMins: number;
  status: 'On Time' | 'Delayed' | 'Diverted' | 'Cancelled' | 'Congested' | 'Available';
  statusNote: string;
  serviceType?: BestServiceType;
  routeStatus?: BestRouteStatus;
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
  /** BEST feeder behind this option, when type is 'BEST'. */
  feederRouteNo?: string;
  feederServiceType?: BestServiceType;
  feederStatus?: BestRouteStatus;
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
  weatherMode?: WeatherMode;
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

export type StepFreeAccessStatus =
  | 'accessible'
  | 'partial'
  | 'unavailable'
  | 'unknown';

export interface StepFreeAccessGuidance {
  station: string;
  role: 'Origin' | 'Destination' | 'Transfer';
  status: StepFreeAccessStatus;
  note: string;
  source?: string;
  sourceUrl?: string;
  lastVerified?: string;
}

export interface AnalyzeApiError {
  status: number | null;
  kind: 'validation' | 'rate-limit' | 'server' | 'malformed' | 'network';
  message: string;
  retryable: boolean;
}

export interface AnalysisResult {
    stationAccessAdvisories?: StationAccessAdvisory[];
  /** Curated step-free station information for the origin, destination, and transfer hubs. */
  stepFreeAccess?: StepFreeAccessGuidance[];
verdict: VerdictLevel;
  estimatedDelay: string;
  matchedCount: number;
  /** Repeated notices folded into matchedAlerts. Absent from older backend responses. */
  duplicatesMerged?: number;
  filteredCount: number;
  explanation: string;
  alternativeAction: string;
  matchedAlerts: MatchedAdvisory[];
  filteredAlerts: FilteredAdvisory[];
  schedules: ScheduleRow[];
  mapAlerts: MapSegmentAlert[];
  timeShifts: TimeShiftOption[];
  reroutes: RerouteComparison[];
  /** Per-feeder service type / status for the selected trip (absent from backend responses). */
  feederRoutes?: FeederAssessment[];
  /** Optional last-mile BEST feeder leg appended to the rail-only baseline result. */
  feederLeg?: FeederLeg;
  statusPingMessage: {
    casual: string;
    formal: string;
  };
  engineMode: 'Client Preview' | 'Backend API' | 'fallback';
  /** Present when backend analysis failed and local fallback results are shown. */
  apiError?: AnalyzeApiError;
  /** Present only when Monsoon / Rain Mode was requested. */
  monsoon?: {
    hotspots: { id: string; name: string; severity: 'low' | 'moderate' | 'high' | 'critical' }[];
    multiplier: number;
    affectsRail: boolean;
    addedDelayMins: number;
    weatherMode?: WeatherMode;
  };
}
