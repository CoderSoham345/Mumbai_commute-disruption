import express from 'express';
import { createServer as createViteServer } from 'vite';
import { analyzeCommuteLocal, parseClock, type AnalyzeInput } from './src/services/commuteAnalyzer';
import { normalizeClockInput } from './src/utils/timeParser';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', (_req, res) => res.json({ status: 'healthy' }));
  app.post('/api/analyze', (req, res) => {
    const b = req.body ?? {};
    if (typeof b.origin !== 'string' || !b.origin.trim() || typeof b.destination !== 'string' || !b.destination.trim()) return res.status(400).json({ error: 'origin and destination are required strings' });
    const normalizedDepartureTime = typeof b.departure_time === 'string' ? normalizeClockInput(b.departure_time) : null;
    if (normalizedDepartureTime === null || parseClock(normalizedDepartureTime) === null) return res.status(400).json({ error: 'departure_time must use HH:MM AM/PM format, for example 08:45 AM' });
    if (b.buffer_minutes !== undefined && (!Number.isInteger(b.buffer_minutes) || b.buffer_minutes < 0 || b.buffer_minutes > 240)) return res.status(400).json({ error: 'buffer_minutes must be an integer from 0 to 240' });
    if (b.mode !== undefined && !['All', 'Train', 'BEST'].includes(b.mode)) return res.status(400).json({ error: 'mode must be All, Train, or BEST' });
    if (b.advisories_text !== undefined && typeof b.advisories_text !== 'string') return res.status(400).json({ error: 'advisories_text must be a string' });
    const allowedCorridors = new Set(['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST', 'General']);
    if (b.corridors !== undefined && (!Array.isArray(b.corridors) || b.corridors.length === 0 || b.corridors.some((c: unknown) => typeof c !== 'string' || !allowedCorridors.has(c)))) {
      return res.status(400).json({ error: 'corridors must be a non-empty array of valid corridor names' });
    }
    const input: AnalyzeInput = { origin: b.origin.trim(), destination: b.destination.trim(), departure_time: normalizedDepartureTime, buffer_minutes: b.buffer_minutes ?? 30, mode: b.mode ?? 'All', advisories_text: b.advisories_text ?? '', tone: b.tone === 'formal' ? 'formal' : 'casual', corridors: b.corridors };
    try {
      const result = analyzeCommuteLocal(input);
      const { matchedAlerts, filteredAlerts, timeShifts, reroutes, statusPingMessage, mapAlerts, interchangeHub, transferBufferMins, legs, ...rest } = result;
      res.json({ ...rest, departureTime: normalizedDepartureTime, interchange_hub: interchangeHub, transfer_buffer_mins: transferBufferMins, legs, matched_alerts: matchedAlerts, filtered_noise: filteredAlerts, time_shift_options: timeShifts, reroute_options: reroutes, status_ping: input.tone === 'formal' ? statusPingMessage.formal : statusPingMessage.casual, map_alerts: mapAlerts });
    } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid analysis request' }); }
  });
  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT ?? 3000);
  const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
  app.listen(port, '0.0.0.0', () => console.log(`Server running on http://localhost:${port}`));
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('/server.ts')) void startServer();
