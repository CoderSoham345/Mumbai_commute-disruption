import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { dismissInstall, getInstallPrompt, listenForInstallPrompt, promptInstall } from '../src/utils/installPrompt';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } },
});

const target = new EventTarget();
listenForInstallPrompt(target);

function fire(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: async () => {},
    userChoice: Promise.resolve({ outcome }),
  });
  target.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  target.dispatchEvent(new Event('appinstalled'));
  store.clear();
});

test('captures the install event and hides it after installation', () => {
  assert.equal(fire().defaultPrevented, true);
  assert.ok(getInstallPrompt());
  target.dispatchEvent(new Event('appinstalled'));
  assert.equal(getInstallPrompt(), null);
});

test('a dismissed banner does not come back', () => {
  fire();
  dismissInstall();
  assert.equal(getInstallPrompt(), null);
  assert.equal(fire().defaultPrevented, false);
  assert.equal(getInstallPrompt(), null);
});

test('declining the browser dialog is remembered', async () => {
  fire('dismissed');
  await promptInstall();
  assert.equal(fire().defaultPrevented, false);
});

test('accepting uses the event once and stores no dismissal', async () => {
  fire('accepted');
  await promptInstall();
  assert.equal(getInstallPrompt(), null);
  assert.equal(store.size, 0);
});
