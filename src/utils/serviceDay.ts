import type { ScheduleRow } from '../types/commute';

export type ServiceDay = 'weekday' | 'weekend';

/** Weekend & holiday buses run less often: 12 mins becomes 18. */
export const WEEKEND_HEADWAY_FACTOR = 1.5;

/** Sunday is the only weekend day: Saturday runs the weekday timetable. */
export function getDefaultServiceDay(now: Date = new Date()): ServiceDay {
  return now.getDay() === 0 ? 'weekend' : 'weekday';
}

export function adjustFrequency(text: string, day: ServiceDay): string {
  if (day === 'weekday') return text;
  return text.replace(/Every (\d+) mins/g, (_match, mins: string) =>
    `Every ${Math.round(Number(mins) * WEEKEND_HEADWAY_FACTOR)} mins`);
}

export function adjustScheduleRow(row: ScheduleRow, day: ServiceDay): ScheduleRow {
  if (row.mode !== 'BEST') return row;
  return {
    ...row,
    platformOrFrequency: adjustFrequency(row.platformOrFrequency, day),
    statusNote: adjustFrequency(row.statusNote, day),
  };
}

