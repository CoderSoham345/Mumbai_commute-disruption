import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRouteTransferTips,
  MAJOR_HUB_TRANSFER_TIPS,
} from '../src/utils/transferTips';
import { analyzeTripTransfers } from '../src/engine/multiLegAnalyzer';
import { translate, SUPPORTED_LOCALES } from '../src/i18n/index';
import type { ScheduleRow } from '../src/types/commute';

test('returns transfer tip for multi-leg route prioritizing the interchange hub', () => {
  const transferPlan = analyzeTripTransfers({
    origin: 'Byculla',
    destination: 'Bandra',
    crowdLevel: 'Moderate',
    weatherMode: 'normal',
    departureTime: '09:00 AM',
  });

  const tips = getRouteTransferTips({
    origin: 'Byculla',
    destination: 'Bandra',
    transferPlan,
  });

  assert.ok(tips.length >= 1);
  assert.equal(tips[0].hub, 'Dadar');
  assert.equal(tips[0].tipKey, 'planner.step3.transferTips.hubs.dadar');
});

test('returns transfer tip for single-leg rail routes passing through configured hubs', () => {
  const csmtToByculla = getRouteTransferTips({
    origin: 'CSMT',
    destination: 'Byculla',
  });
  assert.equal(csmtToByculla[0]?.hub, 'CSMT');

  const sionToVikhroli = getRouteTransferTips({
    origin: 'Sion',
    destination: 'Vikhroli',
  });
  assert.deepEqual(
    sionToVikhroli.map((t) => t.hub),
    ['Kurla', 'Ghatkopar'],
  );

  const mulundToKalva = getRouteTransferTips({
    origin: 'Mulund',
    destination: 'Kalva',
  });
  assert.deepEqual(
    mulundToKalva.map((t) => t.hub),
    ['Thane'],
  );

  const vileParleToJogeshwari = getRouteTransferTips({
    origin: 'Vile Parle',
    destination: 'Jogeshwari',
  });
  assert.deepEqual(
    vileParleToJogeshwari.map((t) => t.hub),
    ['Andheri'],
  );
});

test('returns empty array for single-leg routes that do not pass through configured hubs', () => {
  const westernOuter = getRouteTransferTips({
    origin: 'Borivali',
    destination: 'Virar',
  });
  assert.deepEqual(westernOuter, []);

  const bestTrip: ScheduleRow = {
    id: 'best-398',
    mode: 'BEST',
    lineOrRoute: '398 Ltd (Bhandup to Powai)',
    scheduledDeparture: '09:00 AM',
    adjustedDeparture: '09:08 AM',
    durationMins: 30,
    adjustedDurationMins: 38,
    status: 'Delayed',
    statusNote: 'Peak-hour traffic along LBS Marg',
    platformOrFrequency: 'Every 15 mins',
    stopByStop: [
      { station: 'Bhandup Station (W)', timeOffsetMins: 0 },
      { station: 'Kanjurmarg', timeOffsetMins: 14 },
      { station: 'Powai IIT Main Gate', timeOffsetMins: 38 },
    ],
  };

  const bestNonHub = getRouteTransferTips({
    origin: 'Bhandup Station (W)',
    destination: 'Powai IIT Main Gate',
    selectedTrip: bestTrip,
  });
  assert.deepEqual(bestNonHub, []);
});

test('matches configured hubs in BEST stopByStop when present', () => {
  const bestViaKurla: ScheduleRow = {
    id: 'best-kurla',
    mode: 'BEST',
    lineOrRoute: '303 (Bandra to Kurla)',
    scheduledDeparture: '10:00 AM',
    adjustedDeparture: '10:00 AM',
    durationMins: 25,
    adjustedDurationMins: 25,
    status: 'On Time',
    statusNote: 'Normal',
    platformOrFrequency: 'Every 12 mins',
    stopByStop: [
      { station: 'Bandra', timeOffsetMins: 0 },
      { station: 'Kurla', timeOffsetMins: 25 },
    ],
  };

  const tips = getRouteTransferTips({
    origin: 'Bandra',
    destination: 'Sion Circle',
    selectedTrip: bestViaKurla,
  });
  assert.deepEqual(
    tips.map((t) => t.hub),
    ['Kurla'],
  );
});

test('all configured hub tip keys resolve to non-empty strings across all supported locales', () => {
  assert.equal(MAJOR_HUB_TRANSFER_TIPS.length, 6);
  for (const locale of SUPPORTED_LOCALES) {
    assert.notEqual(
      translate(locale, 'planner.step3.transferTips.ariaLabel'),
      'planner.step3.transferTips.ariaLabel',
    );
    assert.ok(
      translate(locale, 'planner.step3.transferTips.label', { hub: 'Dadar' }).includes('Dadar'),
    );
    for (const entry of MAJOR_HUB_TRANSFER_TIPS) {
      const text = translate(locale, entry.tipKey);
      assert.ok(text.trim().length > 0);
      assert.notEqual(text, entry.tipKey);
    }
  }
});
