import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  buildDisruptionDraft,
  corridorHashtags,
  DRAFT_CHAR_LIMIT,
  ISSUE_TYPES,
  type DisruptionIssueType,
} from '../src/utils/disruptionDraft';

const build = (issueType: DisruptionIssueType, minutes = 20, station = 'Sion', corridor = 'Central Line') =>
  buildDisruptionDraft({ corridor, station, issueType, minutes });

test('builds a tagged status line for a waterlogged station', () => {
  const draft = build('Waterlogging', 20);
  assert.equal(
    draft.text,
    'Sion (Central Line): waterlogged, trains held about 20 min. Plan extra time. #MumbaiLocals #CentralLine',
  );
  assert.equal(draft.length, draft.text.length);
  assert.equal(draft.withinLimit, true);
});

test('every issue type gets its own phrasing and stays under the limit', () => {
  for (const issueType of ISSUE_TYPES) {
    const draft = build(issueType);
    assert.ok(draft.length <= DRAFT_CHAR_LIMIT, `${issueType} overflowed: ${draft.text}`);
    assert.ok(draft.text.includes('#MumbaiLocals'), `${issueType} lost the city tag`);
    assert.ok(draft.text.includes('#CentralLine'), `${issueType} lost the corridor tag`);
    assert.equal(draft.withinLimit, true);
  }
  assert.match(build('Delayed').text, /running about 20 min late/);
  assert.match(build('Crowd Surge').text, /heavy crowd, expect about 20 min extra/);
  assert.match(build('Cancelled').text, /services cancelled/);
});

test('a cancellation ignores the delay length', () => {
  const withMinutes = build('Cancelled', 45);
  const withoutMinutes = build('Cancelled', 0);
  assert.equal(withMinutes.text, withoutMinutes.text);
  assert.ok(!withMinutes.text.includes('45'));
  assert.match(withMinutes.text, /Check alternate routes\./);
});

test('nonsense delay values fall back to the no-minutes phrasing', () => {
  for (const minutes of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(build('Delayed', minutes).text, build('Delayed', 0).text);
  }
  assert.match(build('Delayed', 12.6).text, /about 13 min late/);
});

test('drops the advice clause before trimming the place text', () => {
  // Sized so the lead plus tags fits, but the advice clause pushes it over the limit.
  const suffix = ' (Central Line): running about 25 min late.';
  const tags = ' #MumbaiLocals #CentralLine';
  const station = 'Chhatrapati Shivaji Maharaj Terminus '.repeat(8).trim();
  const sized = station.slice(0, DRAFT_CHAR_LIMIT - tags.length - suffix.length - 6);
  const draft = buildDisruptionDraft({
    corridor: 'Central Line',
    station: sized,
    issueType: 'Delayed',
    minutes: 25,
  });
  assert.ok(draft.length <= DRAFT_CHAR_LIMIT, draft.text);
  assert.ok(!draft.text.includes('Plan extra time.'), draft.text);
  assert.ok(draft.text.includes(sized), 'the station name fits once the advice is dropped');
  assert.ok(draft.text.endsWith('#MumbaiLocals #CentralLine'));
});

test('trims an absurdly long station name but keeps the hashtags', () => {
  const draft = buildDisruptionDraft({
    corridor: 'Western Line',
    station: 'Very Long Station Name '.repeat(20),
    issueType: 'Crowd Surge',
    minutes: 30,
  });
  assert.ok(draft.length <= DRAFT_CHAR_LIMIT, `${draft.length}`);
  assert.ok(draft.text.endsWith('#MumbaiLocals #WesternLine'), draft.text);
  assert.ok(draft.text.includes('…'));
  assert.equal(draft.withinLimit, true);
});

test('unknown corridors fall back to the city tag only', () => {
  assert.deepEqual(corridorHashtags('Central Line'), ['#MumbaiLocals', '#CentralLine']);
  assert.deepEqual(corridorHashtags('BEST Bus Hubs & Corridors'), ['#MumbaiLocals', '#BESTBus']);
  assert.deepEqual(corridorHashtags('Somewhere Else'), ['#MumbaiLocals']);
  const draft = buildDisruptionDraft({ corridor: '', station: 'Kurla', issueType: 'Delayed', minutes: 10 });
  assert.equal(draft.text, 'Kurla: running about 10 min late. Plan extra time. #MumbaiLocals');
});

test('the drawer renders a draft, switches issue type and copies it', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const copied: string[] = [];
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    navigator: globalThis.navigator,
    actEnvironment: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: window.navigator.userAgent,
      clipboard: {
        writeText: async (text: string) => {
          copied.push(text);
        },
      },
    },
  });

  try {
    const { createRoot } = await import('react-dom/client');
    const { DisruptionDraftPanel } = await import('../src/components/DisruptionDraftPanel');
    const container = window.document.getElementById('root');
    assert.ok(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(DisruptionDraftPanel, { open: true, onClose: () => {} }));
    });

    const previewText = () => container.querySelector('[data-testid="draft-preview"]')?.textContent ?? '';
    const button = (label: string) =>
      Array.from(container.querySelectorAll('button')).find((element) => element.textContent === label);

    assert.match(previewText(), /#MumbaiLocals #CentralLine/);

    const cancelled = button('Cancelled');
    assert.ok(cancelled);
    await act(async () => {
      cancelled.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.match(previewText(), /services cancelled/);
    assert.equal((container.querySelector('#draft-minutes') as HTMLInputElement).disabled, true);

    const copyButton = button('Copy post');
    assert.ok(copyButton);
    await act(async () => {
      copyButton.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    assert.deepEqual(copied, [previewText()]);
    assert.match(container.textContent ?? '', /Draft copied to the clipboard\./);

    await act(async () => {
      root.unmount();
    });
  } finally {
    Object.assign(globalThis, {
      window: previous.window,
      document: previous.document,
      Node: previous.Node,
      IS_REACT_ACT_ENVIRONMENT: previous.actEnvironment,
    });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: previous.navigator });
    window.close();
  }
});
