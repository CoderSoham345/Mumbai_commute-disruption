 fix/52-deduplicate-incidents
import { uniqueIncidents } from '../src/utils/advisories.js';
import { checkRateLimit } from '../src/services/cacheStore.js';
import { getActiveDisruptionsSnapshot } from '../src/services/feedIngestor.js';
import { normalizeClockInput } from '../src/utils/timeParser.js';
import type { IncomingMessage, ServerResponse } from "http";
import { getCacheState, runIngestion } from "./ingest.js";
import { formatIST } from "../src/utils/advisories.js";
 main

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

export default async function handler(req: IncomingMessage, res: ServerResponse) {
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

 fix/52-deduplicate-incidents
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
 main
