import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import {
  buildHealthUrl,
  checkBackendHealth,
  createHealthCheckController,
  getHealthIssueKind,
  type HealthCheckState,
} from '../src/hooks/useHealthCheck';
import { HealthBanner } from '../src/components/HealthBanner';

const okResponse = () =>
  new Response(JSON.stringify({ status: 'ok' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const errorResponse = (status = 500) =>
  new Response(JSON.stringify({ status: 'error' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const flushMicrotasks = () => new Promise<void>(resolve => setImmediate(resolve));

test('buildHealthUrl normalizes trailing slashes', () => {
  assert.equal(buildHealthUrl(''), '/api/health');
  assert.equal(buildHealthUrl('https://example.com///'), 'https://example.com/api/health');
  assert.equal(buildHealthUrl('  http://localhost:3000/ '), 'http://localhost:3000/api/health');
});

test('checkBackendHealth reports ok for HTTP 200 and error for HTTP 500', async () => {
  const okResult = await checkBackendHealth('', {
    fetchImpl: (async () => okResponse()) as typeof fetch,
  });
  assert.deepEqual(okResult, { ok: true, status: 200 });

  const failResult = await checkBackendHealth('', {
    fetchImpl: (async () => errorResponse(503)) as typeof fetch,
  });
  assert.equal(failResult.ok, false);
  assert.equal(failResult.status, 503);
  assert.match(failResult.error ?? '', /503/);
});

test('checkBackendHealth handles network errors and timeouts', async () => {
  const netResult = await checkBackendHealth('', {
    fetchImpl: (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch,
  });
  assert.equal(netResult.ok, false);
  assert.equal(netResult.error, 'Failed to fetch');

  const timeoutResult = await checkBackendHealth('', {
    timeoutMs: 15,
    fetchImpl: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
          { once: true }
        );
      })) as typeof fetch,
  });
  assert.equal(timeoutResult.ok, false);
  assert.equal(timeoutResult.aborted, undefined);
  assert.match(timeoutResult.error ?? '', /timed out/i);
});

test('controller transitions healthy -> offline -> healthy automatically on recovery', async t => {
  const states: HealthCheckState[] = [];
  const responses: Array<() => Promise<Response>> = [
    async () => okResponse(),
    async () => errorResponse(500),
    async () => okResponse(),
  ];
  let callIndex = 0;

  const controller = createHealthCheckController({
    intervalMs: 25,
    fetchImpl: (async () => responses[Math.min(callIndex++, responses.length - 1)]()) as typeof fetch,
    onStateChange: state => states.push(state),
  });
  t.after(() => controller.stop());

  controller.start(true);
  await new Promise(resolve => setTimeout(resolve, 120));

  const transitions = states.map(s => s.status);
  assert.ok(transitions.includes('healthy'), `expected healthy in ${transitions.join(', ')}`);
  assert.ok(transitions.includes('offline'), `expected offline in ${transitions.join(', ')}`);
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(controller.getState().lastError, null);
});

test('manual retry succeeds, clears offline state, and prevents duplicate simultaneous retries', async t => {
  let resolveRetry!: (res: Response) => void;
  let calls = 0;

  const controller = createHealthCheckController({
    intervalMs: 60_000,
    fetchImpl: (async () => {
      calls += 1;
      if (calls === 1) return errorResponse(500);
      return new Promise<Response>(resolve => {
        resolveRetry = resolve;
      });
    }) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  controller.start(true);
  await flushMicrotasks();
  assert.equal(controller.getState().status, 'offline');

  const firstRetry = controller.retry();
  assert.equal(controller.getState().isRetrying, true);
  assert.equal(controller.getState().status, 'recovering');

  // Overlapping retry should be ignored.
  const secondRetry = await controller.retry();
  assert.equal(secondRetry, false);
  assert.equal(calls, 2);

  resolveRetry(okResponse());
  const retryOk = await firstRetry;
  assert.equal(retryOk, true);
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(controller.getState().isRetrying, false);
  assert.equal(controller.getState().lastError, null);
});

test('manual retry failure preserves offline state and restores isRetrying to false', async t => {
  let calls = 0;
  const controller = createHealthCheckController({
    intervalMs: 60_000,
    fetchImpl: (async () => {
      calls += 1;
      if (calls <= 2) return errorResponse(502);
      return okResponse();
    }) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  controller.start(true);
  await flushMicrotasks();
  assert.equal(controller.getState().status, 'offline');

  const retryFailed = await controller.retry();
  assert.equal(retryFailed, false);
  assert.equal(controller.getState().status, 'offline');
  assert.equal(controller.getState().isRetrying, false);
  assert.match(controller.getState().lastError ?? '', /502/);

  // Repeated failures followed by recovery still restore healthy state.
  const recovered = await controller.retry();
  assert.equal(recovered, true);
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(controller.getState().lastError, null);
});

test('stop aborts in-flight check and prevents further polling', async () => {
  let aborted = false;
  let calls = 0;

  const controller = createHealthCheckController({
    intervalMs: 20,
    fetchImpl: ((_url: string | URL | Request, init?: RequestInit) => {
      calls += 1;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            aborted = true;
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          },
          { once: true }
        );
      });
    }) as typeof fetch,
    onStateChange: () => {},
  });

  controller.start(true);
  await flushMicrotasks();
  controller.stop();
  await new Promise(resolve => setTimeout(resolve, 60));

  assert.equal(aborted, true);
  assert.equal(calls, 1);
});

const healthJsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

function createMockNetworkTarget() {
  const target = new EventTarget();
  let added = 0;
  let removed = 0;
  return {
    target,
    get addedCount() {
      return added;
    },
    get removedCount() {
      return removed;
    },
    addEventListener: ((...args: Parameters<EventTarget['addEventListener']>) => {
      added += 1;
      target.addEventListener(...args);
    }) as EventTarget['addEventListener'],
    removeEventListener: ((...args: Parameters<EventTarget['removeEventListener']>) => {
      removed += 1;
      target.removeEventListener(...args);
    }) as EventTarget['removeEventListener'],
    dispatch(type: 'online' | 'offline') {
      target.dispatchEvent(new Event(type));
    },
  };
}

test('checkBackendHealth parses ingestion metadata and ignores non-JSON 200 bodies', async () => {
  const parsed = await checkBackendHealth('', {
    fetchImpl: (async () =>
      healthJsonResponse({
        status: 'ok',
        cacheAgeSeconds: 120,
        lastIngestStatus: 'stale',
        activeIncidentCount: 3,
        lastIngestIST: '29 Dec 2026, 20:15 IST',
      })) as typeof fetch,
  });
  assert.deepEqual(parsed, {
    ok: true,
    status: 200,
    ingestStatus: 'stale',
    cacheAgeSeconds: 120,
    activeIncidentCount: 3,
    lastIngestIST: '29 Dec 2026, 20:15 IST',
  });

  const nonJson = await checkBackendHealth('', {
    fetchImpl: (async () =>
      new Response('OK', { status: 200, headers: { 'Content-Type': 'text/plain' } })) as typeof fetch,
  });
  assert.deepEqual(nonJson, { ok: true, status: 200 });
});

test('controller distinguishes HTTP 200 stale and failed ingestion from network failure and recovers', async t => {
  const responses: Array<() => Promise<Response>> = [
    async () =>
      healthJsonResponse({
        status: 'ok',
        lastIngestStatus: 'stale',
        cacheAgeSeconds: 420,
        lastIngestIST: '29 Dec 2026, 20:00 IST',
        activeIncidentCount: 1,
      }),
    async () =>
      healthJsonResponse({
        status: 'ok',
        lastIngestStatus: 'error',
        cacheAgeSeconds: 600,
        lastIngestIST: '29 Dec 2026, 19:50 IST',
        activeIncidentCount: 1,
      }),
    async () =>
      healthJsonResponse({
        status: 'ok',
        lastIngestStatus: 'ok',
        cacheAgeSeconds: 5,
        lastIngestIST: '29 Dec 2026, 21:00 IST',
        activeIncidentCount: 2,
      }),
  ];
  let index = 0;

  const controller = createHealthCheckController({
    intervalMs: 60_000,
    fetchImpl: (async () => responses[Math.min(index++, responses.length - 1)]()) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  controller.start(true);
  await flushMicrotasks();

  assert.equal(controller.getState().status, 'stale');
  assert.equal(controller.getState().ingestStatus, 'stale');
  assert.equal(controller.getState().lastError, null);
  assert.equal(controller.getState().isBrowserOffline, false);
  assert.equal(getHealthIssueKind(controller.getState()), 'ingest-stale');

  await controller.retry();
  assert.equal(controller.getState().status, 'stale');
  assert.equal(controller.getState().ingestStatus, 'error');
  assert.equal(controller.getState().lastError, null);
  assert.equal(getHealthIssueKind(controller.getState()), 'ingest-error');

  await controller.retry();
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(controller.getState().ingestStatus, 'ok');
  assert.equal(controller.getState().lastError, null);
  assert.equal(getHealthIssueKind(controller.getState()), null);
});

test('controller pauses polling when browser goes offline, rechecks on online, and cleans up listeners', async t => {
  const network = createMockNetworkTarget();
  let online = false;
  let calls = 0;
  let nextResponse: () => Promise<Response> = async () => okResponse();

  const controller = createHealthCheckController({
    intervalMs: 25,
    isOnline: () => online,
    networkTarget: network,
    fetchImpl: (async () => {
      calls += 1;
      return nextResponse();
    }) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  // Starting offline must report browser-offline without issuing a poll.
  controller.start(true);
  await new Promise(resolve => setTimeout(resolve, 45));
  assert.equal(calls, 0);
  assert.equal(controller.getState().isBrowserOffline, true);
  assert.equal(getHealthIssueKind(controller.getState()), 'browser-offline');
  assert.equal(network.addedCount, 2);

  // Returning online triggers an immediate health check and recovers.
  online = true;
  network.dispatch('online');
  await flushMicrotasks();
  assert.equal(calls, 1);
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(controller.getState().isBrowserOffline, false);
  assert.equal(getHealthIssueKind(controller.getState()), null);

  // Going offline again stops polling immediately.
  online = false;
  network.dispatch('offline');
  const callsAtOffline = calls;
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(calls, callsAtOffline);
  assert.equal(getHealthIssueKind(controller.getState()), 'browser-offline');

  // Returning online while the health endpoint fails surfaces service-unavailable (not browser-offline).
  online = true;
  nextResponse = async () => errorResponse(503);
  network.dispatch('online');
  await flushMicrotasks();
  assert.equal(controller.getState().isBrowserOffline, false);
  assert.equal(getHealthIssueKind(controller.getState()), 'service-unavailable');

  // Stopping removes both online and offline event listeners.
  controller.stop();
  assert.equal(network.removedCount, 2);
});

test('controller offline event aborts in-flight check', async t => {
  const network = createMockNetworkTarget();
  let aborted = false;

  const controller = createHealthCheckController({
    intervalMs: 60_000,
    isOnline: () => true,
    networkTarget: network,
    fetchImpl: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            aborted = true;
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          },
          { once: true }
        );
      })) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  controller.start(true);
  await flushMicrotasks();
  network.dispatch('offline');
  await flushMicrotasks();

  assert.equal(aborted, true);
  assert.equal(getHealthIssueKind(controller.getState()), 'browser-offline');
});

test('aborted request after rapid offline -> online does not emit stale state or schedule a duplicate poll', async t => {
  const network = createMockNetworkTarget();
  let online = true;
  let calls = 0;
  let resolveFirst!: (res: Response) => void;
  let resolveSecond!: (res: Response) => void;

  const controller = createHealthCheckController({
    intervalMs: 40,
    isOnline: () => online,
    networkTarget: network,
    fetchImpl: (async () => {
      calls += 1;
      if (calls === 1) {
        return new Promise<Response>(resolve => {
          resolveFirst = resolve;
        });
      }
      if (calls === 2) {
        return new Promise<Response>(resolve => {
          resolveSecond = resolve;
        });
      }
      return okResponse();
    }) as typeof fetch,
    onStateChange: () => {},
  });
  t.after(() => controller.stop());

  // Start request #1, then rapidly go offline and back online to start request #2.
  controller.start(true);
  await flushMicrotasks();
  assert.equal(calls, 1);

  online = false;
  network.dispatch('offline');
  online = true;
  network.dispatch('online');
  await flushMicrotasks();
  assert.equal(calls, 2);

  // Settle aborted request #1 with a stale 500 while request #2 is still in flight.
  resolveFirst(errorResponse(500));
  await new Promise(resolve => setTimeout(resolve, 65));

  // Request #1 must neither overwrite state with offline/500 nor schedule request #3 while #2 is in flight.
  assert.equal(calls, 2);
  assert.equal(controller.getState().lastError, null);
  assert.equal(controller.getState().status, 'recovering');

  // Once request #2 completes, the controller transitions cleanly to healthy.
  resolveSecond(okResponse());
  await flushMicrotasks();
  assert.equal(controller.getState().status, 'healthy');
  assert.equal(getHealthIssueKind(controller.getState()), null);
});

test('HealthBanner differentiates states, uses polite live region, supports retry and dismissal lifecycle', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost',
  });
  const { window } = dom;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousNavigator = globalThis.navigator;
  const previousAct = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;

  globalThis.window = window as unknown as Window & typeof globalThis;
  globalThis.document = window.document;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: window.navigator.userAgent },
  });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  const container = window.document.getElementById('root')!;
  const root = createRoot(container);
  let retryClicks = 0;

  const renderBanner = (props: React.ComponentProps<typeof HealthBanner>) =>
    act(() => {
      root.render(React.createElement(HealthBanner, props));
    });

  try {
    await renderBanner({
      issueKind: null,
      isRetrying: false,
      lastError: null,
      onRetry: () => {
        retryClicks += 1;
      },
    });

    const liveRegion = container.querySelector('[role="status"]');
    assert.ok(liveRegion);
    assert.equal(liveRegion.getAttribute('aria-live'), 'polite');
    assert.equal(liveRegion.getAttribute('aria-atomic'), 'true');
    assert.match(liveRegion.className, /grid-rows-\[0fr\]/);
    assert.equal(container.textContent, '');

    await renderBanner({
      issueKind: 'service-unavailable',
      isRetrying: false,
      lastError: 'TypeError: Failed to fetch',
      onRetry: () => {
        retryClicks += 1;
      },
    });
    assert.match(liveRegion.className, /grid-rows-\[1fr\]/);
    assert.match(container.textContent ?? '', /Live service status unavailable/i);
    assert.doesNotMatch(container.textContent ?? '', /TypeError: Failed to fetch/);

    const retryBtn = container.querySelector('button[aria-busy]') as HTMLButtonElement;
    await act(() => {
      retryBtn.click();
    });
    assert.equal(retryClicks, 1);

    await renderBanner({
      issueKind: 'service-unavailable',
      isRetrying: true,
      lastError: 'TypeError: Failed to fetch',
      onRetry: () => {
        retryClicks += 1;
      },
    });
    assert.equal(retryBtn.disabled, true);
    assert.equal(retryBtn.getAttribute('aria-busy'), 'true');
    assert.match(retryBtn.textContent ?? '', /Retrying/);

    // Dismiss hides current banner.
    const closeBtn = container.querySelector('button[aria-label="Dismiss status banner"]') as HTMLButtonElement;
    await act(() => {
      closeBtn.click();
    });
    assert.equal(container.textContent, '');

    // A different issue kind reappears even without passing through null.
    await renderBanner({
      issueKind: 'browser-offline',
      isRetrying: false,
      lastError: null,
      onRetry: () => {
        retryClicks += 1;
      },
    });
    assert.match(container.textContent ?? '', /You're offline/i);

    // Dismiss stale banner, recover, then trigger stale again -> reappears.
    await renderBanner({
      issueKind: 'ingest-stale',
      isRetrying: false,
      lastError: null,
      lastIngestIST: '29 Dec 2026, 20:00 IST',
      onRetry: () => {
        retryClicks += 1;
      },
    });
    assert.match(container.textContent ?? '', /Transit advisory data may be outdated/i);
    assert.match(container.textContent ?? '', /29 Dec 2026, 20:00 IST/);

    const closeStaleBtn = container.querySelector('button[aria-label="Dismiss status banner"]') as HTMLButtonElement;
    await act(() => {
      closeStaleBtn.click();
    });
    assert.equal(container.textContent, '');

    await renderBanner({
      issueKind: null,
      isRetrying: false,
      lastError: null,
      onRetry: () => {
        retryClicks += 1;
      },
    });

    await renderBanner({
      issueKind: 'ingest-stale',
      isRetrying: false,
      lastError: null,
      onRetry: () => {
        retryClicks += 1;
      },
    });
    assert.match(container.textContent ?? '', /Transit advisory data may be outdated/i);
  } finally {
    await act(() => {
      root.unmount();
    });
    globalThis.window = previousWindow;
    globalThis.document = previousDocument;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: previousNavigator,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previousAct;
    window.close();
  }
});
