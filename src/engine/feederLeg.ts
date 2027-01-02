/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AnalysisResult, FeederConnector, FeederLeg } from '../types/commute';
import { normalizeClockInput } from '../utils/timeParser';

const MINUTES_PER_DAY = 1440;

function toNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}

function parseClockMinutes(raw: string): number | null {
  const normalized = normalizeClockInput(raw);
  if (normalized === null) return null;
  const match = /^(\d{2}):(\d{2})\s(AM|PM)$/.exec(normalized);
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3];
  const hour24 = (hour12 % 12) + (period === 'PM' ? 12 : 0);
  return hour24 * 60 + minute;
}

function formatClockMinutes(totalMinutes: number): string {
  const normalized = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const period = h24 >= 12 ? 'PM' : 'AM';
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Adds minutes to a 12-hour or 24-hour clock string and returns HH:MM AM/PM
 * wrapped across midnight. Returns `null` when the input clock is unparseable.
 */
export function addMinutesToClock(timeStr: string, minutesToAdd: number): string | null {
  const base = parseClockMinutes(timeStr);
  if (base === null || !Number.isFinite(minutesToAdd)) return null;
  return formatClockMinutes(base + Math.round(minutesToAdd));
}

/** Builds a normalized FeederLeg from a connector definition. */
export function buildFeederLeg(connector: FeederConnector): FeederLeg {
  const rideMinutes = toNonNegativeInt(connector.rideMinutes);
  const bufferMinutes = toNonNegativeInt(connector.bufferMinutes);
  return {
    connectorId: connector.id,
    station: connector.station,
    stopName: connector.stopName,
    ...(connector.routeNo ? { routeNo: connector.routeNo } : {}),
    rideMinutes,
    bufferMinutes,
    totalMinutes: rideMinutes + bufferMinutes,
  };
}

/** Returns rail minutes plus feeder total minutes (if enabled). */
export function getDoorToDoorMinutes(
  railMinutes: number,
  feederLeg?: FeederLeg | null,
): number {
  const base = Number.isFinite(railMinutes) && railMinutes > 0 ? Math.round(railMinutes) : 0;
  if (!feederLeg) return base;
  return base + toNonNegativeInt(feederLeg.totalMinutes);
}

/** Formats a single-line human-readable summary of a BEST feeder leg. */
export function formatFeederLegLine(feederLeg: FeederLeg): string {
  const routeTag = feederLeg.routeNo ? ` (Route ${feederLeg.routeNo})` : '';
  return `BEST feeder${routeTag}: ${feederLeg.station} → ${feederLeg.stopName} (+${feederLeg.totalMinutes} min: ${feederLeg.rideMinutes} min ride + ${feederLeg.bufferMinutes} min buffer)`;
}

/**
 * Returns a new AnalysisResult with the optional BEST feeder leg layered on top
 * of the pure rail-only baseline result.
 *
 * When `feederLeg` is null/undefined, `baseResult` is returned untouched (same
 * reference) so disabling the toggle restores the rail-only timeline immediately.
 */
export function withFeeder(
  baseResult: AnalysisResult,
  feederLeg: FeederLeg | null | undefined,
): AnalysisResult {
  if (!feederLeg) return baseResult;

  const extraMinutes = toNonNegativeInt(feederLeg.totalMinutes);
  const feederLine = formatFeederLegLine(feederLeg);

  const timeShifts = baseResult.timeShifts.map((shift) => {
    const extendedArrival = addMinutesToClock(shift.arrivalTime, extraMinutes);
    return extendedArrival ? { ...shift, arrivalTime: extendedArrival } : shift;
  });

  const explanation = baseResult.explanation
    ? `${baseResult.explanation} Includes ${feederLine}.`
    : `Includes ${feederLine}.`;

  const statusPingMessage = {
    casual: `${baseResult.statusPingMessage.casual} ${feederLine}.`.trim(),
    formal: `${baseResult.statusPingMessage.formal} ${feederLine}.`.trim(),
  };

  return {
    ...baseResult,
    timeShifts,
    explanation,
    statusPingMessage,
    feederLeg,
  };
}
