export interface NormalizedDisruption {
  id: string;
  incidentId?: string;
  hash: string;
  corridor: 'Central' | 'Western' | 'Harbour' | 'Trans-Harbour' | 'BEST';
  originBounds: string;
  destinationBounds: string;
  direction: 'UP' | 'DOWN' | 'BOTH';
  trackType: 'FAST' | 'SLOW' | 'ALL';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  timeWindow: string;
  summary: string;
  source: string;
  updatedAt: string;
}

export interface FeedSnapshot {
  disruptions: NormalizedDisruption[];
  lastSyncedAt: string;
  feedSourceStatus: 'LIVE' | 'DEGRADED' | 'CURATED_FALLBACK';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf(value: unknown, allowed: readonly string[]): boolean {
  return typeof value === 'string' && allowed.includes(value);
}

function isDisruption(value: unknown): value is NormalizedDisruption {
  if (!isRecord(value)) return false;
  const strings = ['id', 'hash', 'originBounds', 'destinationBounds', 'timeWindow', 'summary', 'source', 'updatedAt'];
  return strings.every(key => typeof value[key] === 'string')
    && (value.incidentId === undefined || typeof value.incidentId === 'string')
    && isOneOf(value.corridor, ['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST'])
    && isOneOf(value.direction, ['UP', 'DOWN', 'BOTH'])
    && isOneOf(value.trackType, ['FAST', 'SLOW', 'ALL'])
    && isOneOf(value.severity, ['LOW', 'MEDIUM', 'HIGH']);
}

export function isFeedSnapshot(value: unknown): value is FeedSnapshot {
  return isRecord(value)
    && Array.isArray(value.disruptions)
    && value.disruptions.every(isDisruption)
    && typeof value.lastSyncedAt === 'string'
    && isOneOf(value.feedSourceStatus, ['LIVE', 'DEGRADED', 'CURATED_FALLBACK']);
}

function parseCachedSnapshot(serialized: unknown): FeedSnapshot | null {
  try {
    const parsed: unknown = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
    if (isFeedSnapshot(parsed)) return parsed;
  } catch {
    // Invalid JSON is handled in the same way as an incompatible schema.
  }
  console.warn('Invalid cached advisory snapshot; recomputing.');
  return null;
}

interface CacheMetrics {
  hits: number;
  misses: number;
  circuitOpenUntil: number;
}

const memoryStore = new Map<string, { value: string; expiresAt: number }>();
const rateLimitBuckets = new Map<string, number[]>();
const metrics: CacheMetrics = { hits: 0, misses: 0, circuitOpenUntil: 0 };

const SNAPSHOT_KEY = 'aura:transit:snapshot:v1';
const DEFAULT_TTL = Number(process.env.CACHE_TTL_SECONDS || 600);

function hasKvConfig(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

async function kvFetch(commandPath: string, body?: unknown): Promise<any> {
  if (Date.now() < metrics.circuitOpenUntil) {
    throw new Error('KV circuit breaker open');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`${process.env.KV_REST_API_URL}${commandPath}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`KV HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    metrics.circuitOpenUntil = Date.now() + 30_000; // 30s circuit breaker
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getCachedSnapshot(): Promise<FeedSnapshot | null> {
  if (hasKvConfig()) {
    try {
      const data = await kvFetch(`/get/${encodeURIComponent(SNAPSHOT_KEY)}`);
      if (data?.result !== null && data?.result !== undefined) {
        const snapshot = parseCachedSnapshot(data.result);
        if (snapshot) metrics.hits++;
        else metrics.misses++;
        return snapshot;
      }
    } catch {
      // Fall through to local memory cache on KV timeout/error
    }
  }

  const local = memoryStore.get(SNAPSHOT_KEY);
  if (local && local.expiresAt > Date.now()) {
    const snapshot = parseCachedSnapshot(local.value);
    if (snapshot) metrics.hits++;
    else metrics.misses++;
    return snapshot;
  }

  metrics.misses++;
  return null;
}

export async function setCachedSnapshot(
  snapshot: FeedSnapshot,
  ttlSeconds: number = DEFAULT_TTL
): Promise<void> {
  const serialized = JSON.stringify(snapshot);
  memoryStore.set(SNAPSHOT_KEY, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  if (hasKvConfig()) {
    try {
      await kvFetch(`/set/${encodeURIComponent(SNAPSHOT_KEY)}?EX=${ttlSeconds}`, serialized);
    } catch {
      // Memory fallback already populated
    }
  }
}

export async function checkRateLimit(
  identifier: string,
  maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS || 60),
  windowSeconds = Number(process.env.RATE_LIMIT_WINDOW_SECONDS || 60)
): Promise<{ allowed: boolean; remaining: number; resetInMs: number }> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const key = `ratelimit:${identifier}`;

  if (hasKvConfig()) {
    try {
      const countRes = await kvFetch(`/incr/${encodeURIComponent(key)}`);
      const count = Number(countRes?.result || 1);
      if (count === 1) {
        await kvFetch(`/expire/${encodeURIComponent(key)}/${windowSeconds}`);
      }
      return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
        resetInMs: windowMs,
      };
    } catch {
      // Fallback to in-memory sliding window
    }
  }

  const timestamps = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    return {
      allowed: false,
      remaining: 0,
      resetInMs: Math.max(1000, windowMs - (now - oldest)),
    };
  }

  timestamps.push(now);
  rateLimitBuckets.set(key, timestamps);
  return {
    allowed: true,
    remaining: maxRequests - timestamps.length,
    resetInMs: windowMs,
  };
}

export function getCacheDiagnostics() {
  const total = metrics.hits + metrics.misses;
  return {
    backend: hasKvConfig() ? 'UPSTASH_KV_WITH_MEMORY_FALLBACK' : 'IN_MEMORY_TTL',
    cacheHitRate: total === 0 ? 1 : Number((metrics.hits / total).toFixed(3)),
    circuitBreakerOpen: Date.now() < metrics.circuitOpenUntil,
  };
}
