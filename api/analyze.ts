import { uniqueIncidents } from '../src/utils/advisories.js';
import { checkRateLimit } from '../src/services/cacheStore.js';
import { getActiveDisruptionsSnapshot } from '../src/services/feedIngestor.js';
import { normalizeClockInput } from '../src/utils/timeParser.js';

async function handlePost(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const ip = (req.headers?.['x-forwarded-for'] || 'anonymous').toString().split(',')[0].trim();
  const rate = await checkRateLimit(`analyze:${ip}`);
  res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
  if (!rate.allowed) {
    return res.status(429).json({ error: 'Rate limit exceeded. Try again shortly.', retryAfterMs: rate.resetInMs });
  }

  const { origin, destination, corridor, departureTime } = req.body || {};
  if (![origin, destination, corridor, departureTime].every(
    value => typeof value === 'string' && value.trim().length > 0
  )) {
    return res.status(400).json({ error: 'Expected non-empty strings for: origin, destination, corridor, departureTime' });
  }
  const normalizedDepartureTime = normalizeClockInput(departureTime);
  if (normalizedDepartureTime === null) {
    return res.status(400).json({ error: 'Invalid departureTime format. Use a 12-hour or 24-hour clock, for example 08:45 AM or 21:30.' });
  }

  const start = Date.now();
  const snapshot = await getActiveDisruptionsSnapshot();

  const relevant = snapshot.disruptions.filter(
    (d) => d.corridor.toLowerCase() === corridor.toLowerCase() || d.corridor === 'BEST'
  );
  const filteredOutCount = snapshot.disruptions.length - relevant.length;
  const matchedDisruptions = uniqueIncidents(relevant);

  return res.status(200).json({
    origin,
    destination,
    corridor,
    departureTime: normalizedDepartureTime,
    matchedDisruptions,
    matchedCount: matchedDisruptions.length,
    filteredOutCount,
    bestDepartureWindow: matchedDisruptions.some((d) => d.severity === 'HIGH')
      ? 'Shift +20 mins or take BEST Feeder 398 Ltd / 496 Ltd'
      : `${normalizedDepartureTime} (On Schedule)`,
    meta: {
      feedSourceStatus: snapshot.feedSourceStatus,
      lastSyncedAt: snapshot.lastSyncedAt,
      latencyMs: Date.now() - start,
    },
  });
}

import { getCacheState, runIngestion } from './ingest.js';
import { formatIST } from '../src/utils/advisories.js';

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

async function handleGet(req: any, res: any) {
  const ip =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  if (isRateLimited(ip)) {
    res.statusCode = 429;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Too many requests. Please slow down and try again." }));
    return;
  }

  let state = getCacheState();
  const isStale = Date.now() - state.lastIngestMs > 5 * 60_000;
  if (isStale) {
    state = await runIngestion();
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
  res.end(
    JSON.stringify({
      status: "ok",
      advisories: state.advisories,
      cacheStatus: state.lastIngestStatus,
      updatedAtIST: formatIST(state.lastIngestMs),
    })
  );
}

export default async function handler(req: any, res: any) {
  if (req.method === 'POST') return handlePost(req, res);
  return handleGet(req, res);
}
