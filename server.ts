import express from 'express';
import { createServer as createViteServer } from 'vite';
import { analyzeCommuteLocal, parseClock, type AnalyzeInput } from './src/services/commuteAnalyzer';
import { normalizeClockInput } from './src/utils/timeParser';
import { areSameStation, SAME_STATION_ERROR } from './src/utils/stationSelect';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', (_req, res) => res.json({ status: 'healthy' }));
  app.post('/api/analyze', (req, res) => {
    const b = req.body ?? {};
    if (typeof b.origin !== 'string' || !b.origin.trim() || typeof b.destination !== 'string' || !b.destination.trim()) return res.status(400).json({ error: 'origin and destination are required strings' });
    if (areSameStation(b.origin, b.destination)) return res.status(400).json({ error: SAME_STATION_ERROR });
    const normalizedDepartureTime = typeof b.departure_time === 'string' ? normalizeClockInput(b.departure_time) : null;
    if (normalizedDepartureTime === null || parseClock(normalizedDepartureTime) === null) return res.status(400).json({ error: 'departure_time must use a valid 12-hour or 24-hour clock, for example 08:45 AM or 21:30' });
    if (b.buffer_minutes !== undefined && (!Number.isInteger(b.buffer_minutes) || b.buffer_minutes < 0 || b.buffer_minutes > 240)) return res.status(400).json({ error: 'buffer_minutes must be an integer from 0 to 240' });
    if (b.mode !== undefined && !['All', 'Train', 'BEST'].includes(b.mode)) return res.status(400).json({ error: 'mode must be All, Train, or BEST' });
    if (b.track_preference !== undefined && !['FAST', 'SLOW', 'ALL'].includes(b.track_preference)) return res.status(400).json({ error: 'track_preference must be FAST, SLOW, or ALL' });
    if (b.advisories_text !== undefined && typeof b.advisories_text !== 'string') return res.status(400).json({ error: 'advisories_text must be a string' });
    if (b.rain_mode !== undefined && typeof b.rain_mode !== 'boolean') return res.status(400).json({ error: 'rain_mode must be a boolean' });
    if (b.weather_mode !== undefined && !['normal', 'light_rain', 'heavy_rain'].includes(b.weather_mode)) return res.status(400).json({ error: 'weather_mode must be normal, light_rain, or heavy_rain' });
    const input: AnalyzeInput = { origin: b.origin.trim(), destination: b.destination.trim(), departure_time: normalizedDepartureTime, buffer_minutes: b.buffer_minutes ?? 30, mode: b.mode ?? 'All', trackPreference: b.track_preference ?? 'ALL', advisories_text: b.advisories_text, tone: b.tone === 'formal' ? 'formal' : 'casual', rain_mode: b.rain_mode === true, weather_mode: b.weather_mode };
    try {
      const result = analyzeCommuteLocal(input);
      const { matchedAlerts, filteredAlerts, timeShifts, reroutes, statusPingMessage, mapAlerts, ...rest } = result;
      res.json({ ...rest, departureTime: normalizedDepartureTime, matched_alerts: matchedAlerts, filtered_noise: filteredAlerts, time_shift_options: timeShifts, reroute_options: reroutes, status_ping: input.tone === 'formal' ? statusPingMessage.formal : statusPingMessage.casual, map_alerts: mapAlerts });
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
