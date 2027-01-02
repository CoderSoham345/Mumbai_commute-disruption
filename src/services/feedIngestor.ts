import crypto from 'node:crypto';
import {
  FeedSnapshot,
  NormalizedDisruption,
  getCachedSnapshot,
  setCachedSnapshot,
} from './cacheStore.js';

const CURATED_BASELINE: Omit<NormalizedDisruption, 'id' | 'hash' | 'updatedAt'>[] = [
  {
    corridor: 'Central',
    originBounds: 'CSMT',
    destinationBounds: 'Kalyan',
    direction: 'UP',
    trackType: 'FAST',
    severity: 'HIGH',
    timeWindow: '10:30 AM - 03:30 PM',
    summary: 'Mega-block on Up Fast line between Matunga and Mulund; Up Fast locals diverted to Up Slow line.',
    source: 'curated-baseline',
  },
  {
    corridor: 'Harbour',
    originBounds: 'CSMT',
    destinationBounds: 'Panvel',
    direction: 'BOTH',
    trackType: 'ALL',
    severity: 'MEDIUM',
    timeWindow: '11:10 AM - 04:10 PM',
    summary: 'Up & Down Harbour line services suspended between Vadala Road and Mankhurd for engineering block.',
    source: 'curated-baseline',
  },
  {
    corridor: 'BEST',
    originBounds: 'Bhandup Station (W)',
    destinationBounds: 'Kanjurmarg / Powai',
    direction: 'BOTH',
    trackType: 'ALL',
    severity: 'LOW',
    timeWindow: '08:30 AM - 11:00 AM',
    summary: 'LBS Marg peak-hour congestion; BEST Route 398 Ltd & 496 Ltd running +12 mins behind schedule.',
    source: 'curated-baseline',
  },
];

export function computeAdvisoryHash(rawText: string, corridor: string, timeWindow: string): string {
  const canonical = `${corridor.toLowerCase()}|${timeWindow.toLowerCase()}|${rawText
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()}`;
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

const FEED_KEYWORDS = /block|delay|divert|cancel|suspend|waterlog|local|train|best|late|ब्लॉक|रद्द|निरस्त|वळव|डायवर्ट|जलभराव|जलजमाव|पानी\s*(?:भर|जम)|पाणी\s*(?:साच|तुंब)|उशिर|उशीर|विलंब|विलम्ब|देरी/i;

function inferCorridor(text: string): NormalizedDisruption['corridor'] {
  const t = text.toLowerCase();
  if (/ट्रान्स[\s-]*हार्बर|ट्रांस[\s-]*हार्बर/.test(t)) return 'Trans-Harbour';
  if (t.includes('हार्बर')) return 'Harbour';
  if (/पश्चिम\s*(?:रेल|मार्ग|लाईन|लाइन)/.test(t)) return 'Western';
  if (t.includes('trans-harbour') || t.includes('thane-vashi') || t.includes('airoli')) return 'Trans-Harbour';
  if (t.includes('harbour') || t.includes('panvel') || t.includes('vashi') || t.includes('vadala')) return 'Harbour';
  if (t.includes('western') || t.includes('churchgate') || t.includes('virar') || t.includes('borivali')) return 'Western';
  if (t.includes('best') || t.includes('bus') || t.includes('398') || t.includes('496')) return 'BEST';
  return 'Central';
}

function inferDirection(text: string): NormalizedDisruption['direction'] {
  const t = text.toLowerCase();
  const hasUp = /\bup\b/.test(t);
  const hasDown = /\bdown\b|\bdn\b/.test(t);
  if (hasUp && !hasDown) return 'UP';
  if (hasDown && !hasUp) return 'DOWN';
  return 'BOTH';
}

function inferTrackType(text: string): NormalizedDisruption['trackType'] {
  const t = text.toLowerCase();
  const hasFast = t.includes('fast');
  const hasSlow = t.includes('slow');
  if (hasFast && !hasSlow) return 'FAST';
  if (hasSlow && !hasFast) return 'SLOW';
  return 'ALL';
}

function inferSeverity(text: string): NormalizedDisruption['severity'] {
  const t = text.toLowerCase();
  if (/suspended|mega[\s-]?block|waterlog|ब्लॉक|रद्द|निरस्त|जलभराव|जलजमाव|पानी\s*(?:भर|जम)|पाणी\s*(?:साच|तुंब)/.test(t)) {
    return 'HIGH';
  }
  if (/diverted|delay|late|वळव|डायवर्ट|उशिर|उशीर|विलंब|विलम्ब|देरी/.test(t)) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function extractTimeWindow(raw: string): string {
  const text = raw.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966));
  const period = '(?:सकाळी|सुबह|दुपारी|दोपहर|संध्याकाळी|सायंकाळी|शाम|रात्री|रात)';
  const local = text.match(new RegExp(`${period}\\s*(\\d{1,2})[:.](\\d{2}).{0,15}?(?:ते|से)\\s*${period}\\s*(\\d{1,2})[:.](\\d{2})`));
  if (local) {
    const all = [...local[0].matchAll(new RegExp(`(${period})\\s*(\\d{1,2})[:.](\\d{2})`, 'g'))];
    return all.map(([, p, h, m]) => {
      const pm = /रात/.test(p) ? Number(h) >= 6 && Number(h) < 12 : !/सकाळी|सुबह/.test(p);
      return `${h.padStart(2, '0')}:${m} ${pm ? 'PM' : 'AM'}`;
    }).join(' - ');
  }
  const match = text.match(/(\d{1,2}[:.]\d{2}\s*(?:AM|PM|hrs)?\s*(?:-|to)\s*\d{1,2}[:.]\d{2}\s*(?:AM|PM|hrs)?)/i);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '06:00 AM - 11:59 PM';
}

export function normalizeRawAdvisory(rawText: string, source: string): NormalizedDisruption {
  const cleanSummary = rawText.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  const corridor = inferCorridor(cleanSummary);
  const timeWindow = extractTimeWindow(cleanSummary);
  const hash = computeAdvisoryHash(cleanSummary, corridor, timeWindow);

  const defaultBounds: Record<NormalizedDisruption['corridor'], [string, string]> = {
    Central: ['CSMT', 'Kalyan'],
    Western: ['Churchgate', 'Virar'],
    Harbour: ['CSMT', 'Panvel'],
    'Trans-Harbour': ['Thane', 'Panvel'],
    BEST: ['Bhandup', 'Kurla'],
  };

  return {
    id: `adv-${hash.slice(0, 12)}`,
    hash,
    corridor,
    originBounds: defaultBounds[corridor][0],
    destinationBounds: defaultBounds[corridor][1],
    direction: inferDirection(cleanSummary),
    trackType: inferTrackType(cleanSummary),
    severity: inferSeverity(cleanSummary),
    timeWindow,
    summary: cleanSummary.slice(0, 280),
    source,
    updatedAt: new Date().toISOString(),
  };
}

export function deduplicateDisruptions(items: NormalizedDisruption[]): NormalizedDisruption[] {
  const seen = new Map<string, NormalizedDisruption>();
  for (const item of items) {
    const key = JSON.stringify([item.hash, item.incidentId]);
    if (!seen.has(key)) {
      seen.set(key, item);
    }
  }
  return Array.from(seen.values());
}

const FEED_TIMEOUT_MS = 5000;
const FEED_MAX_RETRIES = 1;
const FEED_BASE_RETRY_DELAY_MS = 200;
const FEED_MAX_RETRY_DELAY_MS = 500;
const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);

export interface FetchFeedOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function getRetryDelayMs(
  res: Response | null,
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
): number | null {
  const retryAfter = res?.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      const delayMs = seconds * 1000;
      return delayMs <= maxDelayMs ? delayMs : null;
    }
    const dateMs = new Date(retryAfter).getTime();
    if (Number.isFinite(dateMs)) {
      const delayMs = Math.max(0, dateMs - Date.now());
      return delayMs <= maxDelayMs ? delayMs : null;
    }
  }
  const cap = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs);
  return Math.floor(Math.random() * cap);
}

export async function fetchUpstreamFeed(
  url: string,
  options: FetchFeedOptions = {},
): Promise<NormalizedDisruption[]> {
  const timeoutMs = options.timeoutMs ?? FEED_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? FEED_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? FEED_BASE_RETRY_DELAY_MS;
  const maxDelayMs = options.maxDelayMs ?? FEED_MAX_RETRY_DELAY_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleepImpl ?? defaultSleep;

  let body = '';
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response | null = null;
    try {
      response = await fetchImpl(url, {
        headers: { 'User-Agent': 'AURA-Commute-Intelligence/1.0' },
        signal: controller.signal,
      });
      if (response.ok) {
        body = await response.text();
        lastError = undefined;
        break;
      }
      lastError = new Error(`Feed HTTP ${response.status}`);
      if (!RETRYABLE_STATUSES.has(response.status) || attempt === maxRetries) {
        throw lastError;
      }
    } catch (err) {
      if (isAbortError(err) || attempt === maxRetries) {
        throw err;
 feat/multilingual-advisory-keywords
      }
      lastError = err;
      if (response && !RETRYABLE_STATUSES.has(response.status)) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }

    const delayMs = getRetryDelayMs(response, attempt, baseDelayMs, maxDelayMs);
    if (delayMs === null) {
      throw lastError ?? new Error('Feed retry budget exceeded');
    }
    if (delayMs > 0) {
      await sleepImpl(delayMs);
    }
  }

  // Parse RSS <title>/<description> items or JSON array payloads
  const items: NormalizedDisruption[] = [];
  if (body.trim().startsWith('{') || body.trim().startsWith('[')) {
    const parsed = JSON.parse(body);
    const list = Array.isArray(parsed) ? parsed : parsed.items || parsed.alerts || [];
    for (const entry of list) {
      const text = typeof entry === 'string' ? entry : entry.summary || entry.title || entry.text;
      if (text && FEED_KEYWORDS.test(text)) {
        items.push(normalizeRawAdvisory(text, url));
      }

      }
      lastError = err;
      if (response && !RETRYABLE_STATUSES.has(response.status)) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }

    const delayMs = getRetryDelayMs(response, attempt, baseDelayMs, maxDelayMs);
    if (delayMs === null) {
      throw lastError ?? new Error('Feed retry budget exceeded');
    }
    if (delayMs > 0) {
      await sleepImpl(delayMs);
    }
  }

  // Parse RSS <title>/<description> items or JSON array payloads
  const items: NormalizedDisruption[] = [];
  if (body.trim().startsWith('{') || body.trim().startsWith('[')) {
    const parsed = JSON.parse(body);
    const list = Array.isArray(parsed) ? parsed : parsed.items || parsed.alerts || [];
    for (const entry of list) {
      const text = typeof entry === 'string' ? entry : entry.summary || entry.title || entry.text;
      if (text && /block|delay|divert|waterlog|local|train|best|late/i.test(text)) {
        const report = normalizeRawAdvisory(text, url);
        const id = entry.incidentId;
        if ((typeof id === 'string' || typeof id === 'number') && String(id).trim()) {
          report.incidentId = String(id).trim();
          report.id = JSON.stringify([report.id, report.incidentId]);
        }
        items.push(report);
      }
 main
    }
  } else {
    const titleMatches = [...body.matchAll(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/gi)];
    for (const m of titleMatches.slice(1, 15)) {
      const text = (m[1] || m[2] || '').trim();
 feat/multilingual-advisory-keywords
      if (text && FEED_KEYWORDS.test(text)) {

      if (text && /block|delay|divert|waterlog|local|train|best|late/i.test(text)) {
 main
        items.push(normalizeRawAdvisory(text, url));
      }
    }
  }
  return items;
}

export async function runIngestionPipeline(extraRawAdvisories: string[] = []): Promise<FeedSnapshot> {
  const feedUrls = (process.env.TRANSIT_FEED_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  const collected: NormalizedDisruption[] = [];
  let liveSucceeded = false;

  for (const url of feedUrls) {
    try {
      const parsed = await fetchUpstreamFeed(url);
      collected.push(...parsed);
      liveSucceeded = true;
    } catch {
      // Continue to remaining feeds or baseline fallback
    }
  }

  for (const raw of extraRawAdvisories) {
    if (raw.trim()) {
      collected.push(normalizeRawAdvisory(raw, 'manual-webhook'));
    }
  }

  const now = new Date().toISOString();
  const baselineNormalized: NormalizedDisruption[] = CURATED_BASELINE.map((b) => {
    const hash = computeAdvisoryHash(b.summary, b.corridor, b.timeWindow);
    return { ...b, id: `base-${hash.slice(0, 12)}`, hash, updatedAt: now };
  });

  const merged = deduplicateDisruptions([...collected, ...baselineNormalized]);
  const snapshot: FeedSnapshot = {
    disruptions: merged,
    lastSyncedAt: now,
    feedSourceStatus: liveSucceeded ? 'LIVE' : feedUrls.length > 0 ? 'DEGRADED' : 'CURATED_FALLBACK',
  };

  await setCachedSnapshot(snapshot);
  return snapshot;
}

export async function getActiveDisruptionsSnapshot(): Promise<FeedSnapshot> {
  const cached = await getCachedSnapshot();
  if (cached) return cached;
  return runIngestionPipeline();
}