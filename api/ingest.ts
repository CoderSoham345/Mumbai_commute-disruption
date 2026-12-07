import { checkRateLimit } from '../src/services/cacheStore.js';
import { runIngestionPipeline } from '../src/services/feedIngestor.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers?.authorization || '';
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized: Invalid CRON_SECRET' });
  }

  const ip = (req.headers?.['x-forwarded-for'] || 'cron-worker').toString().split(',')[0].trim();
  const rate = await checkRateLimit(`ingest:${ip}`, 20, 60);
  if (!rate.allowed) {
    return res.status(429).json({ error: 'Too Many Requests', retryAfterMs: rate.resetInMs });
  }

  const extraAdvisories = Array.isArray(req.body?.advisories) ? req.body.advisories : [];
  const snapshot = await runIngestionPipeline(extraAdvisories);

  return res.status(200).json({
    ok: true,
    lastSyncedAt: snapshot.lastSyncedAt,
    feedSourceStatus: snapshot.feedSourceStatus,
    ingestedCount: snapshot.disruptions.length,
  });
}