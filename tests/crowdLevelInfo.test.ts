import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { CROWD_DISCLAIMER } from '../src/utils/crowdComfort';
import { CROWD_LEVEL_INFO_ID, CrowdLevelInfo } from '../src/components/CrowdLevelInfo';

async function mount() {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    actEnvironment: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const container = window.document.getElementById('root')!;
  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(CrowdLevelInfo));
  });
  const trigger = () => container.querySelector('button[aria-controls]') as HTMLButtonElement;
  const popover = () => window.document.getElementById(CROWD_LEVEL_INFO_ID);
  const click = async (element: Element) => {
    await act(async () => {
      element.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
  };
  const press = async (key: string) => {
    await act(async () => {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));
    });
  };
  const unmount = async () => {
    await act(async () => {
      root.unmount();
    });
    Object.assign(globalThis, {
      window: previous.window,
      document: previous.document,
      Node: previous.Node,
      IS_REACT_ACT_ENVIRONMENT: previous.actEnvironment,
    });
    window.close();
  };
  return { container, window, trigger, popover, click, press, unmount };
}

test('starts closed and keeps aria-expanded in step', async () => {
  const view = await mount();
  try {
    assert.equal(view.popover(), null);
    assert.equal(view.trigger().getAttribute('aria-expanded'), 'false');
    await view.click(view.trigger());
    assert.equal(view.trigger().getAttribute('aria-expanded'), 'true');
    assert.ok(view.popover());
  } finally {
    await view.unmount();
  }
});

test('explains that the levels are estimates, not sensor readings', async () => {
  const view = await mount();
  try {
    await view.click(view.trigger());
    const text = view.popover()?.textContent ?? '';
    assert.ok(text.includes(CROWD_DISCLAIMER), text);
    assert.match(text, /Low/);
    assert.match(text, /Moderate/);
    assert.match(text, /High/);
    assert.match(text, /not live crowd data|heuristic/i);
  } finally {
    await view.unmount();
  }
});

test('Escape closes it and hands focus back to the info button', async () => {
  const view = await mount();
  try {
    await view.click(view.trigger());
    assert.ok(view.popover());
    await view.press('Escape');
    assert.equal(view.popover(), null);
    assert.equal(view.window.document.activeElement, view.trigger());
  } finally {
    await view.unmount();
  }
});

test('the close button dismisses it too', async () => {
  const view = await mount();
  try {
    await view.click(view.trigger());
    const close = view.popover()?.querySelector('button[aria-label="Close crowd level explanation"]');
    assert.ok(close);
    await view.click(close!);
    assert.equal(view.popover(), null);
  } finally {
    await view.unmount();
  }
});
