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
import { BEST_BUS_ROUTES, CORRIDOR_STATIONS, SCHEMATIC_NODES } from '../src/data/stations';
import { SUPPORTED_LOCALES } from '../src/i18n';
import { I18nProvider } from '../src/i18n/I18nContext';
import { getLocalizedStationName, STATION_NAMES } from '../src/data/stationNames';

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

const ALL_STATIONS = [...new Set([
  ...Object.values(CORRIDOR_STATIONS).flat(),
  'BKC', 'Lokmanya Tilak Terminus', // Also offered by TripPlannerPanel.
  ...SCHEMATIC_NODES.map(node => node.id),
  ...BEST_BUS_ROUTES.flatMap(route => route.stops),
])];

test('every station label and alias resolves to its original English ID', () => {
  for (const station of ALL_STATIONS) {
    const record = STATION_NAMES[station];
    assert.ok(record, 'Missing station ' + station);
    assert.match(record.mr, /\p{Script=Devanagari}/u, station);
    assert.match(record.hi, /\p{Script=Devanagari}/u, station);
    assert.equal(getLocalizedStationName(station, 'en'), station);
    for (const query of [station, record.mr, record.hi, ...(record.aliases ?? [])]) {
      assert.deepEqual(filterStationOptions(ALL_STATIONS, query), [station], query);
    }
  }
  assert.equal(getLocalizedStationName('Unknown Station', 'mr'), 'Unknown Station');
});

test('station search handles Marathi and Hindi spellings, shorthand and normalized input', () => {
  const variants: Record<string, string[]> = {
    Dadar: ['दादर', ' DaDaR '],
    Thane: ['ठाणे'],
    Andheri: ['अंधेरी'],
    Bhandup: ['भांडुप', 'भांडूप'],
    CSMT: [
      'छत्रपती शिवाजी महाराज टर्मिनस', 'छत्रपति शिवाजी महाराज टर्मिनस',
      'छत्रपती', 'सीएसएमटी', 'cSmT', ' vT ', 'Chhatrapati  Shivaji Maharaj Terminus',
    ],
    Bandra: ['वांद्रे', 'बांद्रा', 'Vandre'],
    Borivali: ['बोरीवली', 'बोरिवली', 'Borivli'],
    Churchgate: ['चर्चगेट'],
    Kurla: ['कुर्ला'],
    Ghatkopar: ['घाटकोपर', 'घाटको'],
    Jogeshwari: ['जोगेश्वरी'],
    Chembur: ['चेंबूर', 'चेम्बूर'],
    Kalva: ['कळवा', 'कलवा', 'Kalwa'],
    Dombivli: ['डोंबिवली'],
    Mulund: ['मुलुंड'],
    'Lokmanya Tilak Terminus': ['LTT', 'लोकमान्य टिळक टर्मिनस', ' लोकमान्य\tतिलक   टर्मिनस '],
    Sewri: ['शिव\u095Cी', 'शिवड\u093Cी'],
  };
  for (const [station, queries] of Object.entries(variants)) {
    for (const query of queries) {
      assert.deepEqual(filterStationOptions(ALL_STATIONS, query), [station], query);
    }
  }
  assert.deepEqual(filterStationOptions(['Dadar', 'Thane'], 'मुंबई'), []);
  assert.deepEqual(filterStationOptions(['Kurla Depot'], 'कुर्ला'), ['Kurla Depot']);
  assert.equal(getMatchedStationAlias('Bandra', ' वांद्रे '), 'वांद्रे');
  assert.equal(getMatchedStationAlias('Bandra', 'अनोळखी'), null);
});

for (const locale of SUPPORTED_LOCALES) {
  test('StationSelect preserves English IDs and accessible localized labels in ' + locale, async () => {
    const { window } = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
    Object.assign(globalThis, {
      window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true,
    });
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(window.document.getElementById('root')!);
    const label = { en: 'Bandra', mr: 'वांद्रे', hi: 'बांद्रा' }[locale];
    const selected: string[] = [];
    function Planner() {
      const [value, setValue] = React.useState('Dadar');
      return React.createElement(StationSelect, {
        id: 'trip-origin',
        value,
        options: ['Dadar', 'Bandra', 'Bandra Station (W) Depot'],
        defaultOpen: true,
        onChange: station => {
          selected.push(station);
          setValue(station);
        },
      });
    }

    try {
      await act(async () => root.render(React.createElement(I18nProvider, {
        initialLocale: locale, children: React.createElement(Planner),
      })));
      const input = window.document.querySelector<HTMLInputElement>('[role=combobox]')!;
      const typeQuery = async (query: string) => {
        await act(async () => {
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
          setter.call(input, query);
          input.dispatchEvent(new window.Event('input', { bubbles: true }));
        });
      };
      const press = async (key: string, isComposing = false) => {
        await act(async () => {
          input.dispatchEvent(new window.KeyboardEvent('keydown', { key, isComposing, bubbles: true }));
        });
      };

      assert.equal(input.value, locale === 'en' ? 'Dadar' : 'दादर');
      assert.equal(input.getAttribute('aria-controls'), window.document.querySelector('[role=listbox]')!.id);
      await typeQuery('बा');
      await press('ArrowDown');
      assert.equal(input.getAttribute('aria-activedescendant'), 'trip-origin-option-1');
      await press('Enter', true);
      assert.deepEqual(selected, []);

      for (const query of ['वांद्रे', 'बांद्रा', 'baNDra']) {
        await typeQuery('');
        await typeQuery(query);
        assert.equal(input.value, query);
        const options = window.document.querySelectorAll('[role=option]');
        assert.equal(options.length, 1);
        assert.equal(options[0].querySelector('span')!.textContent, label);
        assert.equal(input.getAttribute('aria-activedescendant'), options[0].id);
        await press('Enter');
        assert.equal(input.getAttribute('aria-expanded'), 'false');
        assert.equal(input.getAttribute('aria-activedescendant'), null);
        assert.equal(input.value, label);
      }
      assert.deepEqual(selected, ['Bandra', 'Bandra', 'Bandra']);
      await press('ArrowDown');
      const active = window.document.getElementById(input.getAttribute('aria-activedescendant')!)!;
      assert.equal(active.getAttribute('aria-selected'), 'true');
      assert.equal(active.textContent, label);
      await typeQuery('दादर');
      const dadar = window.document.querySelector<HTMLElement>('[role=option]')!;
      await act(async () => dadar.click());
      assert.equal(selected.at(-1), 'Dadar');
      assert.equal(input.value, locale === 'en' ? 'Dadar' : 'दादर');
    } finally {
      await act(async () => root.unmount());
      window.close();
    }
  });
}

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
