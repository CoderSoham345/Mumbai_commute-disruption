/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DisruptionIssueType = 'Delayed' | 'Waterlogging' | 'Crowd Surge' | 'Cancelled';

/** X / Twitter post limit for a single status update. */
export const DRAFT_CHAR_LIMIT = 280;

export const ISSUE_TYPES: readonly DisruptionIssueType[] = [
  'Delayed',
  'Waterlogging',
  'Crowd Surge',
  'Cancelled',
];

export interface DisruptionDraftInput {
  corridor: string;
  station: string;
  issueType: DisruptionIssueType;
  minutes: number;
}

export interface DisruptionDraft {
  text: string;
  length: number;
  withinLimit: boolean;
}

const CORRIDOR_TAGS: Readonly<Record<string, string>> = {
  'Central Line': '#CentralLine',
  'Western Line': '#WesternLine',
  'Harbour Line': '#HarbourLine',
  'BEST Bus Hubs & Corridors': '#BESTBus',
};

const ISSUE_PHRASES: Readonly<Record<DisruptionIssueType, (minutes: number) => string>> = {
  Delayed: (minutes) => (minutes > 0 ? `running about ${minutes} min late` : 'running late'),
  Waterlogging: (minutes) =>
    minutes > 0 ? `waterlogged, trains held about ${minutes} min` : 'waterlogged, trains held',
  'Crowd Surge': (minutes) =>
    minutes > 0 ? `heavy crowd, expect about ${minutes} min extra` : 'heavy crowd, expect delays',
  Cancelled: () => 'services cancelled',
};

/** Rounds a user-entered delay to whole minutes and ignores nonsense values. */
function normaliseMinutes(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.min(Math.round(minutes), 999);
}

/** Hashtags for a corridor: the city tag first, then the corridor's own line tag. */
export function corridorHashtags(corridor: string): string[] {
  const tags = ['#MumbaiLocals'];
  const corridorTag = CORRIDOR_TAGS[corridor.trim()];
  if (corridorTag && !tags.includes(corridorTag)) {
    tags.push(corridorTag);
  }
  return tags;
}

/** Splits on code points so a surrogate pair is never cut in half. */
function sliceCodePoints(text: string, maxLength: number): string {
  const characters = Array.from(text);
  return characters.length <= maxLength ? text : characters.slice(0, Math.max(0, maxLength)).join('');
}

/**
 * Builds the ready-to-paste status line for a disruption the commuter just saw.
 *
 * The advice clause is dropped first and the place text trimmed second, so the
 * hashtags survive and the result never exceeds {@link DRAFT_CHAR_LIMIT}.
 */
export function buildDisruptionDraft(input: DisruptionDraftInput): DisruptionDraft {
  const station = input.station.trim();
  const corridor = input.corridor.trim();
  const minutes = normaliseMinutes(input.minutes);
  const phrase = ISSUE_PHRASES[input.issueType](minutes);
  const tags = corridorHashtags(corridor).join(' ');
  const advice = input.issueType === 'Cancelled' ? 'Check alternate routes.' : 'Plan extra time.';
  const place = station && corridor ? `${station} (${corridor})` : station || corridor || 'Mumbai locals';
  const lead = `${place}: ${phrase}.`;

  const withAdvice = `${lead} ${advice} ${tags}`;
  if (withAdvice.length <= DRAFT_CHAR_LIMIT) {
    return { text: withAdvice, length: withAdvice.length, withinLimit: true };
  }

  const withoutAdvice = `${lead} ${tags}`;
  if (withoutAdvice.length <= DRAFT_CHAR_LIMIT) {
    return { text: withoutAdvice, length: withoutAdvice.length, withinLimit: true };
  }

  const roomForLead = DRAFT_CHAR_LIMIT - tags.length - 3;
  const trimmedLead = `${sliceCodePoints(lead, Math.max(0, roomForLead)).trimEnd()}…`;
  const text = `${trimmedLead} ${tags}`;
  return { text, length: text.length, withinLimit: text.length <= DRAFT_CHAR_LIMIT };
}
