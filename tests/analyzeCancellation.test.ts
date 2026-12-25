import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteClient } from '../src/services/commuteAnalyzer';

test('aborting an analyze request rejects it instead of falling back to local analysis', async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  const controller = new AbortController();
  globalThis.fetch = ((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    const abort = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    if (init?.signal?.aborted) {
      abort();
      return;
    }
    init?.signal?.addEventListener('abort', abort, { once: true });
  })) as typeof fetch;

  const pending = analyzeCommuteClient({
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '12:30 PM',
    bufferMinutes: 30,
    modeFilter: 'All',
    advisoriesText: '',
    tone: 'casual',
    useBackend: true,
    backendBaseUrl: 'http://127.0.0.1:9999',
    signal: controller.signal,
  });
  controller.abort();

  await assert.rejects(pending, (error: unknown) => (error as Error).name === 'AbortError');
});
