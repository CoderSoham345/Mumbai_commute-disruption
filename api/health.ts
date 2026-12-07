import { getCacheDiagnostics } from '../src/services/cacheStore.js';
import { getActiveDisruptionsSnapshot } from '../src/services/feedIngestor.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const snapshot = await getActiveDisruptionsSnapshot();
  const cache = getCacheDiagnostics();

  return res.status(200).json({
    status: 'ok',
    service: 'AURA Commute Intelligence API',
    analyzerReady: true,
    lastSyncedAt: snapshot.lastSyncedAt,
    feedSourceStatus: snapshot.feedSourceStatus,
    activeDisruptionsCount: snapshot.disruptions.length,
    cacheHitRate: cache.cacheHitRate,
    cacheBackend: cache.backend,
    circuitBreakerOpen: cache.circuitBreakerOpen,
  });
}