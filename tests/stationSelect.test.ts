import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  filterStationOptions,
  getMatchedStationAlias,
  nextStationHighlightIndex,
  scrollActiveOptionIntoView,
} from '../src/utils/stationSelect';
import { StationSelect } from '../src/components/StationSelect';

const SAMPLE_STATIONS = ['CSMT', 'Byculla', 'Dadar', 'Kurla', 'Bhandup', 'Thane'];

const ALIAS_TEST_STATIONS = [
  'CSMT',
  'Kanjurmarg',
  'Ghatkopar',
  'Vikhroli',
  'Bandra',
  'Lokmanya Tilak Terminus',
  'BKC',
];

test('filterStationOptions returns all stations when query is empty and matches case-insensitively', () => {
  assert.deepEqual(filterStationOptions(SAMPLE_STATIONS, ''), SAMPLE_STATIONS);
  assert.deepEqual(filterStationOptions(SAMPLE_STATIONS, '   '), SAMPLE_STATIONS);
  assert.deepEqual(filterStationOptions(SAMPLE_STATIONS, 'da'), ['Dadar']);
  assert.deepEqual(filterStationOptions(SAMPLE_STATIONS, 'BHANDUP'), ['Bhandup']);
  assert.deepEqual(filterStationOptions(SAMPLE_STATIONS, 'nonexistent'), []);
});

test('filterStationOptions resolves common Mumbai station aliases', () => {
  const aliasCases: Array<[string, string]> = [
    ['VT', 'CSMT'],
    ['CST', 'CSMT'],
    ['Victoria Terminus', 'CSMT'],
    ['Bombay VT', 'CSMT'],
    ['Kanjur', 'Kanjurmarg'],
    ['Kanjurmarg Station', 'Kanjurmarg'],
    ['Ghatkopar Station', 'Ghatkopar'],
    ['Vikhroli W', 'Vikhroli'],
    ['Vikhroli West', 'Vikhroli'],
    ['Bandra E', 'Bandra'],
    ['Bandra East', 'Bandra'],
    ['LTT', 'Lokmanya Tilak Terminus'],
    ['BKC', 'BKC'],
    ['Bandra Kurla Complex', 'BKC'],
  ];

  for (const [query, expected] of aliasCases) {
    assert.deepEqual(
      filterStationOptions(ALIAS_TEST_STATIONS, query),
      [expected],
      `Expected "${query}" to resolve to "${expected}"`
    );
  }
});
test('getMatchedStationAlias identifies the alias used for a station', () => {
  assert.equal(getMatchedStationAlias('CSMT', 'VT'), 'vt');
  assert.equal(getMatchedStationAlias('CSMT', 'CST'), 'cst');
  assert.equal(getMatchedStationAlias('Kanjurmarg', 'Kanjur'), 'kanjur');
  assert.equal(getMatchedStationAlias('BKC', 'Bandra Kurla Complex'), 'bandra kurla complex');

  // Should return null when the alias does not match the station.
  assert.equal(getMatchedStationAlias('Dadar', 'VT'), null);

  // Should handle extra spaces and different letter casing.
  assert.equal(getMatchedStationAlias('CSMT', '  vT  '), 'vt');

  // Empty search should not display an alias hint.
  assert.equal(getMatchedStationAlias('CSMT', ''), null);
});

test('nextStationHighlightIndex navigates and wraps with ArrowDown, ArrowUp, Home, and End', () => {
  assert.equal(nextStationHighlightIndex(-1, 'ArrowDown', 6), 0);
  assert.equal(nextStationHighlightIndex(0, 'ArrowDown', 6), 1);
  assert.equal(nextStationHighlightIndex(5, 'ArrowDown', 6), 0);

  assert.equal(nextStationHighlightIndex(-1, 'ArrowUp', 6), 5);
  assert.equal(nextStationHighlightIndex(0, 'ArrowUp', 6), 5);
  assert.equal(nextStationHighlightIndex(3, 'ArrowUp', 6), 2);

  assert.equal(nextStationHighlightIndex(4, 'Home', 6), 0);
  assert.equal(nextStationHighlightIndex(1, 'End', 6), 5);

  assert.equal(nextStationHighlightIndex(2, 'Enter', 6), null);
  assert.equal(nextStationHighlightIndex(0, 'ArrowDown', 0), null);
});

test('scrollActiveOptionIntoView prefers native scrollIntoView with nearest block alignment', () => {
  const calls: Array<ScrollIntoViewOptions | undefined> = [];
  scrollActiveOptionIntoView(
    { scrollTop: 0, clientHeight: 240 },
    {
      offsetTop: 320,
      offsetHeight: 36,
      scrollIntoView: (opts) => {
        calls.push(opts);
      },
    }
  );

  assert.deepEqual(calls, [{ block: 'nearest' }]);
});

test('scrollActiveOptionIntoView clamps list scrollTop when scrollIntoView is unavailable', () => {
  const list = { scrollTop: 0, clientHeight: 200 };

  // Option below visible fold scrolls down just enough to reveal bottom edge
  scrollActiveOptionIntoView(list, { offsetTop: 220, offsetHeight: 40 });
  assert.equal(list.scrollTop, 60);

  // Option already inside visible viewport leaves scrollTop unchanged
  scrollActiveOptionIntoView(list, { offsetTop: 100, offsetHeight: 40 });
  assert.equal(list.scrollTop, 60);

  // Option above visible fold scrolls up to option top
  scrollActiveOptionIntoView(list, { offsetTop: 20, offsetHeight: 40 });
  assert.equal(list.scrollTop, 20);
});

test('StationSelect renders bounded scrollable listbox when open', () => {
  const markup = renderToStaticMarkup(
    React.createElement(StationSelect, {
      id: 'trip-origin',
      value: 'Bhandup',
      options: SAMPLE_STATIONS,
      onChange: () => {},
      defaultOpen: true,
    })
  );

  assert.match(markup, /id="trip-origin"/);
  assert.match(markup, /role="combobox"/);
  assert.match(markup, /role="listbox"/);
  assert.match(markup, /station-dropdown-list/);
  assert.match(markup, /overflow-y-auto/);
  assert.match(markup, /max-h-\[min\(240px,40vh\)\]/);
});

test('StationSelect displays the matched alias when a user searches by abbreviation', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    pretendToBeVisual: true,
  });

  const { window } = dom;

  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);

  let selectedStation = '';

  await act(async () => {
    root.render(
      React.createElement(StationSelect, {
        id: 'trip-origin',
        value: '',
        options: ['CSMT', 'Dadar', 'Bandra'],
        onChange: (station) => {
          selectedStation = station;
        },
        defaultOpen: true,
      })
    );
  });

  const input = window.document.querySelector<HTMLInputElement>('#trip-origin')!;

  // Simulate the user typing VT into the search field.
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )!.set!;

    setter.call(input, 'VT');

    input.dispatchEvent(
      new window.Event('input', { bubbles: true })
    );
  });

  // Verify that the canonical station and alias hint are displayed.
  assert.match(window.document.body.textContent!, /CSMT/);
  assert.match(window.document.body.textContent!, /Matched: VT/);

  // Press Enter to select the matching canonical station.
  await act(async () => {
    input.dispatchEvent(
      new window.KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      })
    );
  });

  assert.equal(selectedStation, 'CSMT');
  assert.equal(input.getAttribute('aria-expanded'), 'false');

  await act(async () => {
    root.unmount();
  });
});

test('StationSelect shows a clear button only when input value is non-empty', () => {
  const nonEmptyMarkup = renderToStaticMarkup(
    React.createElement(StationSelect, {
      id: 'trip-origin',
      value: 'Bhandup',
      options: SAMPLE_STATIONS,
      onChange: () => {},
    })
  );
  assert.match(nonEmptyMarkup, /aria-label="Clear station search"/);
  assert.match(nonEmptyMarkup, /pr-16/);

  const emptyMarkup = renderToStaticMarkup(
    React.createElement(StationSelect, {
      id: 'trip-origin',
      value: '',
      options: SAMPLE_STATIONS,
      onChange: () => {},
    })
  );
  assert.doesNotMatch(emptyMarkup, /aria-label="Clear station search"/);
  assert.match(emptyMarkup, /pr-9/);
});

test('StationSelect renders an accessible empty state when zero stations match', () => {
  const markup = renderToStaticMarkup(
    React.createElement(StationSelect, {
      id: 'trip-origin',
      value: '',
      options: [],
      onChange: () => {},
      defaultOpen: true,
    })
  );

  assert.match(markup, /role="status"/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /No matching stations found/);
});

test('StationSelect renders quick picks once, before the other keyboard options', () => {
  const markup = renderToStaticMarkup(
    React.createElement(StationSelect, {
      id: 'trip-destination',
      value: 'Bhandup',
      options: SAMPLE_STATIONS,
      quickPicks: ['Dadar', 'Thane', 'Dadar', 'Missing'],
      onChange: () => {},
      defaultOpen: true,
    }),
  );
  assert.match(markup, /aria-activedescendant="trip-destination-option-0"/);
  assert.ok(markup.indexOf('Frequent stations') < markup.indexOf('Dadar'));
  assert.ok(markup.indexOf('Thane') < markup.indexOf('CSMT'));
  assert.equal(markup.match(/>Dadar<\//g)?.length, 1);
  assert.doesNotMatch(markup, /Missing/);
});
