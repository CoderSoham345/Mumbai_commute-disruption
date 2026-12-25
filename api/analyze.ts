import { checkRateLimit } from '../src/services/cacheStore.js';
import { getActiveDisruptionsSnapshot } from '../src/services/feedIngestor.js';

const STRICT_CLOCK_REGEX = /^(0[1-9]|1[0-2]):[0-5][0-9]\s(AM|PM)$/;

export default async function handler(req: any, res: any) {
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
  if (!STRICT_CLOCK_REGEX.test(departureTime.trim())) {
    return res.status(400).json({ error: 'Invalid departureTime format. Expected strict HH:MM AM/PM (e.g., 12:30 PM).' });
  }

  const start = Date.now();
  const snapshot = await getActiveDisruptionsSnapshot();

  const matchedDisruptions = snapshot.disruptions.filter(
    (d) => d.corridor.toLowerCase() === corridor.toLowerCase() || d.corridor === 'BEST'
  );
  const filteredOutCount = snapshot.disruptions.length - matchedDisruptions.length;

  return res.status(200).json({
    origin,
    destination,
    corridor,
    departureTime,
    matchedDisruptions,
    filteredOutCount,
    bestDepartureWindow: matchedDisruptions.some((d) => d.severity === 'HIGH')
      ? 'Shift +20 mins or take BEST Feeder 398 Ltd / 496 Ltd'
      : `${departureTime} (On Schedule)`,
    meta: {
      feedSourceStatus: snapshot.feedSourceStatus,
      lastSyncedAt: snapshot.lastSyncedAt,
      latencyMs: Date.now() - start,
    },
  });
}