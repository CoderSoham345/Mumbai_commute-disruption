import type { IncomingMessage, ServerResponse } from "http";
import {
  deduplicateAdvisories,
  formatIST,
  type NormalizedAdvisory,
} from "../src/utils/advisories.js";
import { parseTimestamp } from "../src/utils/time.js";

export interface AdvisoryCache {
  advisories: NormalizedAdvisory[];
  lastIngestMs: number;
  lastIngestStatus: "ok" | "stale" | "error";
  lastError?: string;
}

const DEFAULT_SNAPSHOT: NormalizedAdvisory[] = [
  {
    id: "central|dadar|normal peak-hour headway",
    corridor: "central",
    station: "Dadar",
    severity: "normal",
    summary: "Trains running on schedule with standard peak-hour headway.",
    source: "snapshot",
    updatedAtIST: formatIST(),
    updatedAtMs: Date.now(),
  },
];

let cache: AdvisoryCache = {
  advisories: DEFAULT_SNAPSHOT,
  lastIngestMs: Date.now(),
  lastIngestStatus: "ok",
};

let inflightIngest: Promise<AdvisoryCache> | null = null;

export function getCacheState(): AdvisoryCache {
  return cache;
}

export async function runIngestion(): Promise<AdvisoryCache> {
  if (inflightIngest) return inflightIngest;

  inflightIngest = (async () => {
    try {
      const upstreamUrl = process.env.AURA_ADVISORY_FEED_URL;
      if (!upstreamUrl) {
        cache = {
          ...cache,
          advisories: deduplicateAdvisories(cache.advisories),
          lastIngestMs: Date.now(),
          lastIngestStatus: "ok",
        };
        return cache;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(upstreamUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) {
        throw new Error(`Upstream feed returned HTTP ${res.status}`);
      }

      const raw = (await res.json()) as (Partial<NormalizedAdvisory> & { updatedAt?: unknown })[];
      const now = Date.now();
      const normalized: NormalizedAdvisory[] = Array.isArray(raw)
        ? raw.map((item) => {
            const reported =
              parseTimestamp(item.updatedAtMs) ?? parseTimestamp(item.updatedAt) ?? parseTimestamp(item.updatedAtIST) ?? now;
            // A future time would outrank every real update in deduplication, so cap it.
            const updatedAtMs = Math.min(reported, now);
            return {
              id: item.id || `${item.corridor || "central"}|${item.station || "unknown"}|${item.summary || ""}`,
              corridor: (item.corridor as NormalizedAdvisory["corridor"]) || "central",
              station: (item.station || "Unknown").trim(),
              severity: (item.severity as NormalizedAdvisory["severity"]) || "minor",
              summary: (item.summary || "Service advisory active.").trim(),
              source: (item.source as NormalizedAdvisory["source"]) || "rail",
              updatedAtIST: formatIST(updatedAtMs),
              updatedAtMs,
            };
          })
        : [];

      cache = {
        advisories: deduplicateAdvisories(normalized.length ? normalized : cache.advisories),
        lastIngestMs: now,
        lastIngestStatus: "ok",
      };
      return cache;
    } catch (err) {
      cache = {
        ...cache,
        lastIngestStatus: "stale",
        lastError: err instanceof Error ? err.message : "Unknown ingestion error",
      };
      return cache;
    } finally {
      inflightIngest = null;
    }
  })();

  return inflightIngest;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const secret = process.env.INGEST_CRON_SECRET;
  const auth = req.headers["authorization"];
  if (secret && auth !== `Bearer ${secret}`) {
    res.statusCode = 401;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Unauthorized" }));
    return;
  }

  const state = await runIngestion();
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
  res.end(
    JSON.stringify({
      status: state.lastIngestStatus,
      count: state.advisories.length,
      updatedAtIST: formatIST(state.lastIngestMs),
    })
  );
}
