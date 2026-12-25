import test from 'node:test';
import assert from 'node:assert/strict';
import { getDepartureReminderTime, requestDepartureReminderPermission, showDepartureReminder } from '../src/utils/departureReminder';

test('schedules reminders 15 minutes ahead of the next recommended departure', () => {
  const now = new Date(2026, 11, 3, 8, 0);
  assert.deepEqual(getDepartureReminderTime('08:45 AM', now), new Date(2026, 11, 3, 8, 30));
  assert.deepEqual(getDepartureReminderTime('07:30 AM', now), new Date(2026, 11, 4, 7, 15));
  assert.deepEqual(getDepartureReminderTime('12:05 AM', new Date(2026, 11, 3, 23, 0)), new Date(2026, 11, 3, 23, 50));
});

test('reminds immediately when the departure is less than 15 minutes away', () => {
  const now = new Date(2026, 11, 3, 8, 40);
  assert.deepEqual(getDepartureReminderTime('08:45 AM', now), now);
  assert.equal(getDepartureReminderTime('invalid', now), null);
});

class MockNotification {
  static permission: NotificationPermission = 'default';
  static response: NotificationPermission = 'granted';
  static requestCount = 0;
  static fail = false;
  static messages: { title: string; body?: string }[] = [];

  static async requestPermission() {
    MockNotification.requestCount += 1;
    if (MockNotification.fail) throw new Error('Permission request failed');
    MockNotification.permission = MockNotification.response;
    return MockNotification.permission;
  }

  constructor(title: string, options?: NotificationOptions) {
    if (MockNotification.fail) throw new Error('Notifications unavailable');
    MockNotification.messages.push({ title, body: options?.body });
  }
}

const notification = MockNotification as unknown as typeof Notification;

test('handles granted, denied, dismissed, unsupported and failed permission requests', async () => {
  assert.equal(await requestDepartureReminderPermission(undefined), 'unsupported');
  assert.equal(await requestDepartureReminderPermission(notification), 'granted');
  assert.equal(await requestDepartureReminderPermission(notification), 'granted');
  assert.equal(MockNotification.requestCount, 1);
  MockNotification.permission = 'denied';
  assert.equal(await requestDepartureReminderPermission(notification), 'denied');
  assert.equal(MockNotification.requestCount, 1);

  MockNotification.permission = 'default';
  MockNotification.response = 'denied';
  assert.equal(await requestDepartureReminderPermission(notification), 'denied');
  MockNotification.permission = 'default';
  MockNotification.response = 'default';
  assert.equal(await requestDepartureReminderPermission(notification), 'default');
  MockNotification.fail = true;
  assert.equal(await requestDepartureReminderPermission(notification), 'error');
  MockNotification.fail = false;
});

test('displays the departure notification only while permission remains granted', () => {
  MockNotification.permission = 'granted';
  assert.equal(showDepartureReminder(notification, 'Bhandup', 'CSMT', '08:45 AM'), true);
  assert.deepEqual(MockNotification.messages, [{ title: 'Departure reminder', body: 'Bhandup → CSMT: your recommended departure is 08:45 AM.' }]);

  MockNotification.permission = 'denied';
  assert.equal(showDepartureReminder(notification, 'Bhandup', 'CSMT', '08:45 AM'), false);
  MockNotification.permission = 'granted';
  MockNotification.fail = true;
  assert.equal(showDepartureReminder(notification, 'Bhandup', 'CSMT', '08:45 AM'), false);
  assert.equal(MockNotification.messages.length, 1);
  MockNotification.fail = false;
});
