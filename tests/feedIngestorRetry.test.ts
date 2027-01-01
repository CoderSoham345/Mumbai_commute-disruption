import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchUpstreamFeed } from '../src/services/feedIngestor.ts';

test('fetchUpstreamFeed retries once on transient 503 and succeeds', async () => {
  let calls = 0;
  const sleeps: number[] = [];
  const items = await fetchUpstreamFeed('https://example.com/feed.json', {
    maxRetries: 1,
    baseDelayMs: 50,
    maxDelayMs: 100,
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
    fetchImpl: async () => {
      calls++;
      if (calls === 1) {
        return new Response('upstream error', { status: 503 });
      }
      return new Response(JSON.stringify([{ summary: 'Central line mega block delay' }]), {
        status: 200,
      });
    },
  });

  assert.equal(calls, 2);
  assert.equal(sleeps.length, 1);
  assert.ok(sleeps[0] >= 0 && sleeps[0] <= 100);
  assert.equal(items.length, 1);
});

test('fetchUpstreamFeed does not retry terminal 404 client error', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      fetchUpstreamFeed('https://example.com/missing.json', {
        maxRetries: 1,
        sleepImpl: async () => {},
        fetchImpl: async () => {
          calls++;
          return new Response('not found', { status: 404 });
        },
      }),
    /Feed HTTP 404/,
  );
  assert.equal(calls, 1);
});

test('fetchUpstreamFeed aborts hung upstream request without retrying', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      fetchUpstreamFeed('https://example.com/hung.json', {
        timeoutMs: 30,
        maxRetries: 1,
        sleepImpl: async () => {},
        fetchImpl: async (_input, init) => {
          calls++;
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted.');
              err.name = 'AbortError';
              reject(err);
            });
          });
        },
      }),
    (err: unknown) => err instanceof Error && err.name === 'AbortError',
  );
  assert.equal(calls, 1);
});
