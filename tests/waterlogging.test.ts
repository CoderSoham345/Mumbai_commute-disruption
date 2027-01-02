import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { SEVERITY_LEVELS, usableHotspots, waterloggingHotspots, type WaterloggingHotspot } from '../src/data/waterloggingHotspots';
import { assessWaterloggingRisk, combinedMultiplier, getWaterloggingHubInfo, MAX_MULTIPLIER } from '../src/services/waterloggingRisk';
import { analyzeCommuteClient, analyzeCommuteLocal } from '../src/services/commuteAnalyzer';
import { WaterloggingDetails, WaterloggingLayer } from '../src/components/WaterloggingLayer';
import { TransitMapView } from '../src/components/TransitMapView';
import type { WeatherMode } from '../src/types/commute';

const base = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM', advisories_text: 'none from 01:00 AM to 02:00 AM' };
const spot = (severity: WaterloggingHotspot['severity'], id: string = severity): WaterloggingHotspot =>
  ({ ...waterloggingHotspots[0], id, severity });
const best = (result: ReturnType<typeof analyzeCommuteLocal>) => result.timeShifts.find(t => t.isBestWindow)!;

test('hotspot data is complete, unique and placeable', () => {
  assert.equal(usableHotspots().length, waterloggingHotspots.length);
  for (const h of waterloggingHotspots) {
    assert.ok(h.name && h.description && h.stations.length && h.anchor, h.id);
    assert.ok(SEVERITY_LEVELS[h.severity], h.id);
    assert.ok(h.latitude > 18.8 && h.latitude < 19.4 && h.longitude > 72.7 && h.longitude < 73.1, h.id);
  }
});

test('invalid and duplicate entries are ignored', () => {
  const bad = [spot('low'), spot('high', 'low'), { ...spot('high'), latitude: NaN }, { ...spot('high', 'x'), severity: 'extreme' as never }];
  assert.equal(usableHotspots(bad).length, 1);
});

test('Rain Mode off leaves the result identical', () => {
  assert.deepEqual(analyzeCommuteLocal({ ...base, rain_mode: false }), analyzeCommuteLocal(base));
});

test('higher severity means more delay and an earlier departure', () => {
  const run = (severity: WaterloggingHotspot['severity']) => analyzeCommuteLocal({ ...base, rain_mode: true, hotspots: [spot(severity)] });
  const low = run('low'), high = run('critical');
  assert.ok(high.monsoon!.addedDelayMins > low.monsoon!.addedDelayMins);
  assert.ok(best(high).offsetMinutes < best(low).offsetMinutes);
  assert.ok(best(low).offsetMinutes < best(analyzeCommuteLocal(base)).offsetMinutes);
  assert.equal(high.timeShifts.filter(t => t.isBestWindow).length, 1);
});

test('advisory delay is scaled by the multiplier and BEST times are untouched', () => {
  const input = { ...base, advisories_text: '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.' };
  const dry = analyzeCommuteLocal(input), wet = analyzeCommuteLocal({ ...input, rain_mode: true });
  assert.equal(wet.verdict, 'REROUTE NEEDED');
  assert.equal(wet.estimatedDelay, '+58m'); // (25 + 10) * 1.65
  assert.deepEqual(wet.reroutes.filter(r => r.type === 'BEST'), dry.reroutes.filter(r => r.type === 'BEST'));
});

test('only trips that travel past a hotspot are penalised', () => {
  assert.equal(assessWaterloggingRisk('Kurla', 'Thane', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Churchgate', 'Bandra', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Nowhere', 'CSMT', 'All').hotspots.length, 0);
  assert.equal(assessWaterloggingRisk('Bhandup', 'CSMT', 'BEST').hotspots.length, 0);
});

test('parallel lines are not added together', () => {
  assert.equal(assessWaterloggingRisk('CSMT', 'Kurla', 'All').multiplier, 1.65);
});

test('road underpasses affect access but not train running', () => {
  const result = analyzeCommuteLocal({ ...base, origin: 'Dadar', destination: 'Andheri', rain_mode: true });
  assert.deepEqual(result.monsoon!.hotspots.map(h => h.id), ['andheri-subway']);
  assert.equal(result.monsoon!.affectsRail, false);
  assert.ok(result.schedules.every(row => row.status !== 'Delayed'));
});

test('many hotspots stay bounded and each id counts once', () => {
  const many = Array.from({ length: 20 }, (_, i) => spot('critical', `c${i}`));
  assert.equal(combinedMultiplier(many), MAX_MULTIPLIER);
  assert.equal(assessWaterloggingRisk('Bhandup', 'CSMT', 'All', [spot('high'), spot('high')]).multiplier, 1.4);
});

test('an empty dataset does not change the recommendation', () => {
  const result = analyzeCommuteLocal({ ...base, rain_mode: true, hotspots: [] });
  assert.deepEqual(result.timeShifts, analyzeCommuteLocal(base).timeShifts);
  assert.equal(result.monsoon!.addedDelayMins, 0);
});

test('falls back locally when a backend ignores Rain Mode', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = (async () => new Response('{}')) as typeof fetch;
  const result = await analyzeCommuteClient({ origin: 'Bhandup', destination: 'CSMT', travelTime: '12:30 PM', bufferMinutes: 30, modeFilter: 'All', advisoriesText: '', tone: 'casual', useBackend: true, backendBaseUrl: '', rainMode: true });
  assert.equal(result.engineMode, 'fallback');
  assert.ok(result.monsoon);
});

test('the map layer renders one marker per hotspot', () => {
  const markup = renderToStaticMarkup(React.createElement('svg', null, React.createElement(WaterloggingLayer, { selectedId: null, onSelect: () => {} })));
  assert.equal(markup.match(/data-hotspot=/g)?.length, waterloggingHotspots.length);
  assert.match(markup, /\+\d+m buffer/);
});

test('normal vs light rain vs heavy rain delay calculations and dynamic route rankings', () => {
  const dry = analyzeCommuteLocal({ ...base, weather_mode: 'normal' });
  const light = analyzeCommuteLocal({ ...base, weather_mode: 'light_rain' });
  const heavy = analyzeCommuteLocal({ ...base, weather_mode: 'heavy_rain' });

  // Normal mode preserves dry-weather defaults
  assert.deepEqual(dry, analyzeCommuteLocal(base));
  assert.equal(dry.reroutes[0].type, 'Train');

  // Light Rain < Heavy Rain delay and multiplier
  assert.ok(light.monsoon!.multiplier > 1 && light.monsoon!.multiplier < heavy.monsoon!.multiplier);
  assert.ok(light.monsoon!.addedDelayMins > 0 && light.monsoon!.addedDelayMins < heavy.monsoon!.addedDelayMins);

  // Heavy Rain updates Train ETA and dynamically ranks BEST ahead of Train
  const heavyTrain = heavy.reroutes.find(r => r.type === 'Train')!;
  const dryTrain = dry.reroutes.find(r => r.type === 'Train')!;
  assert.ok(heavyTrain.travelTimeMins > dryTrain.travelTimeMins);
  assert.equal(heavy.reroutes[0].type, 'BEST');
});

test('waterlogging-prone hubs provide clear buffer time tooltips', () => {
  for (const station of ['Sion', 'Dadar', 'Kurla', 'Hindmata', 'Andheri']) {
    const lightHub = getWaterloggingHubInfo(station, 'light_rain');
    const heavyHub = getWaterloggingHubInfo(station, 'heavy_rain');
    assert.ok(lightHub && heavyHub, station);
    assert.ok(heavyHub.activeBufferMins > lightHub.activeBufferMins, station);
    assert.match(heavyHub.tooltip, /\+\d+m added buffer time/);
  }
  assert.equal(getWaterloggingHubInfo('Bhandup', 'heavy_rain'), null);
});

async function mountMap(initialWeather: WeatherMode = 'normal') {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    navigator: globalThis.navigator,
    act: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: window.navigator.userAgent },
  });

  const { createRoot } = await import('react-dom/client');
  const container = window.document.getElementById('root')!;
  const root = createRoot(container);

  const renderWithWeather = async (weatherMode: WeatherMode) => {
    await act(async () => {
      root.render(
        React.createElement(TransitMapView, {
          origin: 'Bhandup',
          setOrigin: () => {},
          destination: 'CSMT',
          setDestination: () => {},
          mapAlerts: [],
          timeShifts: [],
          weatherMode,
        }),
      );
    });
  };

  await renderWithWeather(initialWeather);

  const cleanup = async () => {
    await act(async () => {
      root.unmount();
    });
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.Node = previous.Node;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: previous.navigator,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previous.act;
    window.close();
  };

  return { window, container, renderWithWeather, cleanup };
}

const findButton = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!;

test('Waterlogging Hotspots overlay defaults match weatherMode and sync on weatherMode transitions', async () => {
  for (const mode of ['normal', 'light_rain'] as const) {
    const { container, cleanup } = await mountMap(mode);
    try {
      const toggle = findButton(container, 'Waterlogging Hotspots');
      assert.ok(toggle);
      assert.equal(toggle.getAttribute('aria-pressed'), 'false', mode);
      assert.equal(container.querySelectorAll('[data-hotspot]').length, 0, mode);
      assert.equal(container.querySelector('ul[aria-label="Waterlogging severity"]'), null, mode);
    } finally {
      await cleanup();
    }
  }

  const { window, container, renderWithWeather, cleanup } = await mountMap('heavy_rain');
  try {
    const toggle = findButton(container, 'Waterlogging Hotspots');
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
    assert.equal(container.querySelectorAll('[data-hotspot]').length, waterloggingHotspots.length);
    assert.ok(container.querySelector('ul[aria-label="Waterlogging severity"]'));

    // Select a hotspot, then switch to light_rain -> layer hides and details clear.
    const marker = container.querySelector('[data-hotspot="sion-kurla"]')!;
    await act(async () => {
      marker.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.ok(container.querySelector('[aria-label="Close hotspot details"]'));

    await renderWithWeather('light_rain');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    assert.equal(container.querySelectorAll('[data-hotspot]').length, 0);
    assert.equal(container.querySelector('[aria-label="Close hotspot details"]'), null);

    // Switch back to heavy_rain -> layer turns back on with selection cleared.
    await renderWithWeather('heavy_rain');
    assert.equal(toggle.getAttribute('aria-pressed'), 'true');
    assert.equal(container.querySelectorAll('[data-hotspot]').length, waterloggingHotspots.length);
    assert.equal(container.querySelector('[aria-label="Close hotspot details"]'), null);

    // Switch to normal -> turns layer off again.
    await renderWithWeather('normal');
    assert.equal(toggle.getAttribute('aria-pressed'), 'false');
    assert.equal(container.querySelectorAll('[data-hotspot]').length, 0);
  } finally {
    await cleanup();
  }
});

test('toggling Waterlogging Hotspots preserves zoom, pan, and corridor chips and works in every weatherMode', async () => {
  for (const mode of ['normal', 'light_rain', 'heavy_rain'] as const) {
    const { window, container, cleanup } = await mountMap(mode);
    try {
      const toggle = findButton(container, 'Waterlogging Hotspots');
      const initialPressed = toggle.getAttribute('aria-pressed') === 'true';

      // Adjust zoom, apply a non-zero pan drag, and disable one corridor chip.
      const zoomIn = container.querySelector('button[aria-label="Zoom in"]') as HTMLButtonElement;
      const westernChip = findButton(container, 'Western');
      const svg = container.querySelector('svg[viewBox="0 0 1000 850"]')!;
      const viewport = svg.parentElement!;
      Object.assign(viewport, {
        setPointerCapture: () => {},
        hasPointerCapture: () => true,
        releasePointerCapture: () => {},
      });
      const pointerEvent = (type: string, clientX: number, clientY: number) =>
        Object.assign(new window.MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }), {
          pointerId: 1,
          pointerType: 'mouse',
        });
      await act(async () => {
        zoomIn.click();
        westernChip.click();
      });
      await act(async () => {
        viewport.dispatchEvent(pointerEvent('pointerdown', 100, 100));
      });
      await act(async () => {
        viewport.dispatchEvent(pointerEvent('pointermove', 140, 75));
      });
      await act(async () => {
        viewport.dispatchEvent(pointerEvent('pointerup', 140, 75));
      });
      const transformBefore = svg.getAttribute('style') ?? '';
      assert.match(transformBefore, /translate\(40px,\s*-25px\)/);
      assert.match(transformBefore, /scale\(1\.25\)/);
      assert.equal(westernChip.getAttribute('aria-pressed'), 'false');

      // Toggle layer manually.
      await act(async () => {
        toggle.click();
      });
      assert.equal(toggle.getAttribute('aria-pressed'), String(!initialPressed));
      assert.equal(svg.getAttribute('style'), transformBefore);
      assert.equal(westernChip.getAttribute('aria-pressed'), 'false');

      // Toggle back.
      await act(async () => {
        toggle.click();
      });
      assert.equal(toggle.getAttribute('aria-pressed'), String(initialPressed));
      assert.equal(svg.getAttribute('style'), transformBefore);
      assert.equal(westernChip.getAttribute('aria-pressed'), 'false');
    } finally {
      await cleanup();
    }
  }
});

test('WaterloggingDetails renders corridor, impact, bypass/fallback, and dismisses via Close or Escape', async () => {
  const { window, container, cleanup } = await mountMap('heavy_rain');
  try {
    const marker = container.querySelector('[data-hotspot="sion-kurla"]')!;
    assert.equal(marker.getAttribute('role'), 'button');
    assert.equal(marker.getAttribute('tabindex'), '0');
    assert.ok(marker.getAttribute('aria-label')?.includes('Sion–Kurla'));
    assert.equal(marker.getAttribute('aria-pressed'), 'false');

    await act(async () => {
      marker.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.equal(marker.getAttribute('aria-pressed'), 'true');
    assert.match(container.textContent ?? '', /Central corridor/);
    assert.match(container.textContent ?? '', /Low-lying track section prone to flooding/);
    assert.match(container.textContent ?? '', /No verified bypass route documented yet\./);

    // Dismiss via Escape key.
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(container.querySelector('[aria-label="Close hotspot details"]'), null);

    // Re-open via keyboard Enter and dismiss by toggling the layer off.
    await act(async () => {
      marker.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    assert.ok(container.querySelector('[aria-label="Close hotspot details"]'));
    await act(async () => {
      findButton(container, 'Waterlogging Hotspots').click();
    });
    assert.equal(container.querySelector('[aria-label="Close hotspot details"]'), null);

    // Re-open and dismiss via Close button.
    await act(async () => {
      findButton(container, 'Waterlogging Hotspots').click();
    });
    await act(async () => {
      container.querySelector('[data-hotspot="sion-kurla"]')!.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('[aria-label="Close hotspot details"]') as HTMLButtonElement).click();
    });
    assert.equal(container.querySelector('[aria-label="Close hotspot details"]'), null);
  } finally {
    await cleanup();
  }

  // Verified bypass text is displayed when supplied, and normal weather does not claim a Heavy Rain buffer.
  const withBypass = renderToStaticMarkup(
    React.createElement(WaterloggingDetails, {
      hotspot: { ...waterloggingHotspots[0], alternateBypass: 'Use documented rail diversion.' },
      weatherMode: 'normal',
      onClose: () => {},
    }),
  );
  assert.match(withBypass, /Use documented rail diversion\./);
  assert.match(withBypass, /dry weather/i);
  assert.doesNotMatch(withBypass, /Heavy Rain/);
});

test('high and critical hotspot rings use motion-safe:animate-ping without bare animate-ping', () => {
  const markup = renderToStaticMarkup(
    React.createElement('svg', null, React.createElement(WaterloggingLayer, { selectedId: null, onSelect: () => {} })),
  );
  const rings = markup.match(/<circle[^>]*data-hotspot-ring="[^"]+"[^>]*>/g) ?? [];
  const expectedCount = waterloggingHotspots.filter(h => h.severity === 'high' || h.severity === 'critical').length;
  assert.equal(rings.length, expectedCount);
  for (const ring of rings) {
    assert.match(ring, /motion-safe:animate-ping/);
    assert.doesNotMatch(ring, /(^|\s|")animate-ping(\s|")/);
  }
});

test('existing hotspot IDs, severities, and CSMT-Kurla multiplier remain intact', () => {
  assert.deepEqual(
    waterloggingHotspots.map(h => [h.id, h.severity]),
    [
      ['sion-kurla', 'critical'],
      ['chunabhatti', 'high'],
      ['matunga', 'moderate'],
      ['andheri-subway', 'high'],
      ['milan-subway', 'low'],
    ],
  );
  assert.equal(assessWaterloggingRisk('CSMT', 'Kurla', 'All').multiplier, 1.65);
});
