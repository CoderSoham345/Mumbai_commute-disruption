import type { AnalysisResult, RerouteComparison, SeverityType } from '../types/commute';

export type ReliabilityLevel = 'High Reliability' | 'Moderate' | 'Risky';

export interface ReliabilityScore {
  score: number;
  level: ReliabilityLevel;
  /** Every deduction from 100, shown in the tooltip. */
  breakdown: { label: string; points: number }[];
}

const TRANSFER_PENALTY = 10;
const DISRUPTION_PENALTY = { High: 35, Medium: 20, Low: 10, None: 0 } as const;
const WEATHER_PENALTY = { light_rain: 5, heavy_rain: 15 } as const;
const HOTSPOT_PENALTY = 10;
const NO_FEEDER_PENALTY = 60;

const severityLevel = (severity: SeverityType): 'High' | 'Medium' | 'Low' =>
  severity === 'Block' || severity === 'Cancellation' ? 'High'
    : severity === 'Diversion' || severity === 'Delay' ? 'Medium'
    : 'Low';

export function getReliabilityScore(route: RerouteComparison, result: AnalysisResult): ReliabilityScore {
  const breakdown: ReliabilityScore['breakdown'] = [];
  const deduct = (label: string, points: number) => {
    if (points > 0) breakdown.push({ label, points });
  };
  const usesRail = route.type !== 'BEST';
  const usesRoad = route.type !== 'Train';

  // Transfers come from the rail path of the trip; a direct BEST feeder has none.
  const transfers = usesRail ? result.schedules.find((row) => row.routePath)?.routePath?.hubs.length ?? 0 : 0;
  deduct(`${transfers} transfer${transfers === 1 ? '' : 's'}`, transfers * TRANSFER_PENALTY);

  // Only advisories for the transport this option uses count against it.
  const penalties = result.matchedAlerts
    .filter((alert) => (alert.corridor === 'BEST' ? usesRoad : usesRail))
    .map((alert) => ({
      label: `${alert.severity} advisory (${alert.corridor})`,
      points: DISRUPTION_PENALTY[severityLevel(alert.severity)],
    }));
  // A diverted feeder reports exposure without an advisory. Rail exposure is covered above and by weather.
  if (route.type === 'BEST' && route.feederStatus === 'DIVERTED') {
    penalties.push({ label: 'Feeder route diverted', points: DISRUPTION_PENALTY.Medium });
  }
  const worst = penalties.sort((a, b) => b.points - a.points)[0];
  if (worst) deduct(worst.label, worst.points);

  if (route.type === 'BEST' && !route.feederRouteNo && route.disruptionExposure === 'High') {
    deduct('No feeder serves this trip', NO_FEEDER_PENALTY);
  }

  const weather = result.monsoon?.weatherMode;
  if (weather === 'light_rain' || weather === 'heavy_rain') {
    deduct(weather === 'light_rain' ? 'Light rain' : 'Heavy rain', WEATHER_PENALTY[weather]);
    const hotspotApplies = usesRoad
      ? (result.monsoon?.hotspots.length ?? 0) > 0
      : Boolean(result.monsoon?.affectsRail);
    if (hotspotApplies) deduct('Waterlogging hotspot on the way', HOTSPOT_PENALTY);
  }

  const score = Math.max(0, 100 - breakdown.reduce((sum, item) => sum + item.points, 0));
  const level: ReliabilityLevel = score >= 75 ? 'High Reliability' : score >= 50 ? 'Moderate' : 'Risky';
  return { score, level, breakdown };
}
