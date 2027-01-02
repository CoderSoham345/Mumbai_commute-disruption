import test from 'node:test';
import assert from 'node:assert/strict';
import { getReliabilityScore } from '../src/utils/reliability';
import type { AnalysisResult, RerouteComparison } from '../src/types/commute';

const train: RerouteComparison = { name: 'Fast Local', type: 'Train', travelTimeMins: 45, delayMins: 0, disruptionExposure: 'Low', tradeOff: '' };
const bus: RerouteComparison = { name: 'BEST bus', type: 'BEST', travelTimeMins: 55, delayMins: 0, disruptionExposure: 'None', tradeOff: '', feederRouteNo: '1' };
const result = (over: Record<string, unknown> = {}) =>
  ({ matchedAlerts: [], schedules: [], ...over }) as unknown as AnalysisResult;
const block = { severity: 'Block', corridor: 'Central' };

test('a direct route with no disruption scores 100', () => {
  assert.deepEqual(getReliabilityScore(train, result()), { score: 100, level: 'High Reliability', breakdown: [] });
});

test('two transfers and a block is risky', () => {
  const r = result({ matchedAlerts: [block], schedules: [{ routePath: { hubs: ['Dadar', 'Kurla'] } }] });
  const scored = getReliabilityScore(train, r);
  assert.equal(scored.score, 45);
  assert.equal(scored.level, 'Risky');
});

test('rail advisories and transfers do not count against a BEST feeder', () => {
  const r = result({ matchedAlerts: [block], schedules: [{ routePath: { hubs: ['Dadar'] } }] });
  assert.equal(getReliabilityScore(bus, r).score, 100);
});

test('only the worst advisory is deducted', () => {
  const r = result({ matchedAlerts: [{ severity: 'Delay', corridor: 'Central' }, block] });
  assert.equal(getReliabilityScore(train, r).score, 65);
});

test('score follows the weather mode', () => {
  const at = (weatherMode: string) =>
    getReliabilityScore(train, result({ monsoon: { weatherMode, hotspots: [], affectsRail: false } })).score;
  assert.deepEqual([at('normal'), at('light_rain'), at('heavy_rain')], [100, 95, 85]);
});

test('no serving feeder is risky', () => {
  const none: RerouteComparison = { ...bus, feederRouteNo: undefined, disruptionExposure: 'High' };
  assert.equal(getReliabilityScore(none, result()).level, 'Risky');
});
