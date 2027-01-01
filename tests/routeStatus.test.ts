import test from 'node:test';
import assert from 'node:assert/strict';
import { routeStatus } from '../src/utils/routeStatus';

const base = {
  reroutes: [], matchedAlerts: [], estimatedDelay: '0 mins', engineMode: 'Client Preview' as const,
};

test('reports empty results and backend fallback', () => {
  assert.equal(routeStatus(base), 'No routes found. No matching disruptions.');
  assert.match(routeStatus({ ...base, engineMode: 'fallback' }), /Using local results/);
});

test('reports the fastest option and matching disruption', () => {
  const message = routeStatus({
    ...base, reroutes: [{ travelTimeMins: 55 }, { travelTimeMins: 42 }],
    matchedAlerts: [{ corridor: 'Central', severity: 'Delay' }], estimatedDelay: '5 mins',
  });
  assert.equal(message, '2 routes found. Fastest takes 42 minutes. 1 disruption. Central: Delay. Estimated delay: 5 mins.');
});
