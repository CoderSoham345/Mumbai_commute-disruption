/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeTimeInput } from '../services/commuteAnalyzer';
import { formatFeederLegLine } from '../engine/feederLeg';
import type { FeederLeg, ScheduleRow } from '../types/commute';
import { formatCount } from './formatCount';
import { formatLocalizedTime, type SupportedLocale } from './localeFormat';

const MINUTES_PER_DAY = 1440;

function formatClock(totalMinutes: number): string {
  const normalized = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const period = h24 >= 12 ? 'PM' : 'AM';
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Formats a concise, plain-text commute brief for messaging apps (Slack, Teams, WhatsApp).
 * Optional fields are omitted when missing or unparseable, and no route-level buffer is
 * included because `ScheduleRow` does not carry a route-specific suggested buffer.
 */
export function formatCommuteBrief(
  schedule: ScheduleRow,
  origin: string,
  destination: string,
  locale: SupportedLocale = 'en-IN',
  feederLeg?: FeederLeg | null,
): string {
  const lines: string[] = ['COMMUTE UPDATE'];

  const cleanOrigin = origin.trim();
  const cleanDestination = destination.trim();
  if (cleanOrigin && cleanDestination) {
    lines.push(`Route: ${cleanOrigin} → ${cleanDestination}`);
  } else if (cleanOrigin || cleanDestination) {
    lines.push(`Route: ${cleanOrigin || cleanDestination}`);
  }

  const routeName = schedule.lineOrRoute.trim();
  if (routeName) {
    if (schedule.mode === 'Train') {
      const hasType =
        schedule.trainType &&
        !routeName.toLowerCase().includes(schedule.trainType.toLowerCase());
      lines.push(`Service: Train — ${routeName}${hasType ? ` (${schedule.trainType})` : ''}`);
    } else {
      const serviceTag = schedule.serviceType ? ` (${schedule.serviceType})` : '';
      lines.push(`Service: BEST Bus — ${routeName}${serviceTag}`);
    }
  }

  const departure = schedule.adjustedDeparture.trim();
  if (departure) {
    lines.push(`Departure: ${formatLocalizedTime(departure, locale) || departure}`);
  }

  const duration = Number.isFinite(schedule.adjustedDurationMins) && schedule.adjustedDurationMins > 0
    ? Math.round(schedule.adjustedDurationMins)
    : null;
  if (duration !== null) {
    lines.push(`Estimated duration: ${formatCount(duration, 'minute', 'minutes', locale)}`);
  }

  const baseDuration = Number.isFinite(schedule.durationMins) && schedule.durationMins > 0
    ? Math.round(schedule.durationMins)
    : null;
  if (duration !== null && baseDuration !== null && duration > baseDuration) {
    lines.push(`Additional time: +${formatCount(duration - baseDuration, 'minute', 'minutes', locale)}`);
  }

  const feederMins = feederLeg && Number.isFinite(feederLeg.totalMinutes) && feederLeg.totalMinutes > 0
    ? Math.round(feederLeg.totalMinutes)
    : 0;

  if (feederLeg) {
    lines.push(formatFeederLegLine(feederLeg));
  }

  if (departure && duration !== null) {
    const depMins = normalizeTimeInput(departure);
    if (depMins !== null) {
      const arrivalMins = depMins + duration + feederMins;
      const daySuffix = arrivalMins >= MINUTES_PER_DAY ? ' (next day)' : '';
      const canonicalArrival = formatClock(arrivalMins);
      const arrivalLabel = feederLeg ? 'Estimated door-to-door arrival' : 'Estimated arrival';
      lines.push(`${arrivalLabel}: ${formatLocalizedTime(canonicalArrival, locale) || canonicalArrival}${daySuffix}`);
    }
  }

  const status = schedule.status?.trim();
  if (status) {
    lines.push(`Status: ${status}`);
  }

  const note = schedule.statusNote?.trim();
  if (note) {
    lines.push(`Update: ${note}`);
  }

  return lines.join('\n');
}
