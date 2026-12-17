import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateNotificationStep,
  isThursdayNinePmAuditDue,
  OPEN_NO_RESPONSE_TIMEOUT_MS,
  RETRY_DELAY_MS,
} from './notificationState';
import { computeDailyPrayers } from './prayerTimes';
import { computeAuditSummary, getAuditRange } from './audits';

test('notification fires 45m after adhan, waits 5m when open, then retries after 30m', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0);
  const schedule = computeDailyPrayers(date, { lat: 30.0444, lng: 31.2357 }, 'Egyptian');
  const dhuhr = schedule.prayers[1];

  // 1. Before +45m: stays scheduled
  const before = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: false,
    nowMs: dhuhr.notificationTimeMs - 1000,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(before.nextEntry.status, 'scheduled');
  assert.equal(before.shouldFireNotification, false);

  // 2. Exactly at +45m: fires Attempt 1
  const at45 = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: false,
    entry: before.nextEntry,
    nowMs: dhuhr.notificationTimeMs,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(at45.nextEntry.status, 'awaiting_response_1');
  assert.equal(at45.shouldFireNotification, true);
  assert.equal(at45.shouldShowOverlay, true);
  assert.equal(at45.reason, 'after_45_min');

  // 3. After 5m open with no response: moves to waiting_retry (+30m)
  const after5m = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: false,
    entry: at45.nextEntry,
    nowMs: dhuhr.notificationTimeMs + OPEN_NO_RESPONSE_TIMEOUT_MS,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(after5m.nextEntry.status, 'waiting_retry');
  assert.equal(after5m.shouldHideOverlay, true);
  assert.equal(
    after5m.nextEntry.retryAtMs,
    dhuhr.notificationTimeMs + OPEN_NO_RESPONSE_TIMEOUT_MS + RETRY_DELAY_MS,
  );

  // 4. Before 30m elapses: still waiting
  const midWait = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: false,
    entry: after5m.nextEntry,
    nowMs: (after5m.nextEntry.retryAtMs ?? 0) - 60000,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(midWait.nextEntry.status, 'waiting_retry');
  assert.equal(midWait.shouldFireNotification, false);

  // 5. After 30m elapses: fires Attempt 2
  const atRetry = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: false,
    entry: midWait.nextEntry,
    nowMs: after5m.nextEntry.retryAtMs ?? 0,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(atRetry.nextEntry.status, 'awaiting_response_2');
  assert.equal(atRetry.shouldFireNotification, true);
  assert.equal(atRetry.reason, 'retry_after_30_min');

  // 6. User responds: clears state
  const responded = evaluateNotificationStep({
    prayer: dhuhr,
    hasLoggedResponse: true,
    entry: atRetry.nextEntry,
    nowMs: (after5m.nextEntry.retryAtMs ?? 0) + 5000,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
  });
  assert.equal(responded.nextEntry.status, 'responded');
  assert.equal(responded.shouldHideOverlay, true);
});

test('wake/unlock immediately fires missed notification if phone was locked', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0);
  const schedule = computeDailyPrayers(date, { lat: 30.0444, lng: 31.2357 }, 'Egyptian');
  const fajr = schedule.prayers[0];

  const onUnlock = evaluateNotificationStep({
    prayer: fajr,
    hasLoggedResponse: false,
    nowMs: fajr.notificationTimeMs + 20 * 60 * 1000, // 20 mins after scheduled trigger
    isAppVisible: true,
    isWakeOrUnlockEvent: true,
  });

  assert.equal(onUnlock.shouldFireNotification, true);
  assert.equal(onUnlock.shouldShowOverlay, true);
  assert.equal(onUnlock.reason, 'wake_after_missed');
});

test('Thursday 9pm weekly audit trigger and summary aggregation work accurately', () => {
  // Dec 17, 2026 is a Thursday!
  const thuBefore9 = new Date(2026, 11, 17, 20, 59, 0);
  const thuAt9 = new Date(2026, 11, 17, 21, 0, 0);
  assert.equal(isThursdayNinePmAuditDue(thuBefore9, null).due, false);
  const dueRes = isThursdayNinePmAuditDue(thuAt9, null);
  assert.equal(dueRes.due, true);
  assert.equal(dueRes.weekKey, '2026-12-17');
  assert.equal(isThursdayNinePmAuditDue(thuAt9, '2026-12-17').due, false);

  const range = getAuditRange('weekly', thuAt9);
  assert.equal(range.endKey, '2026-12-17');

  const summary = computeAuditSummary(
    [
      {
        id: '1',
        uid: 'u1',
        memberName: 'عبدالله',
        dateKey: '2026-12-17',
        prayerKey: 'fajr',
        optionId: 'fajr_mosque',
        optionLabel: 'في الجامع',
        exitTimeLabel: '6:40 ص',
        respondedAtMs: 1000,
      },
      {
        id: '2',
        uid: 'u2',
        memberName: 'أحمد',
        dateKey: '2026-12-17',
        prayerKey: 'dhuhr',
        optionId: 'after_exit',
        optionLabel: 'بعد خروج وقتها',
        exitTimeLabel: '2:45 م',
        respondedAtMs: 2000,
      },
    ],
    range,
  );
  assert.equal(summary.totalLogged, 2);
  assert.equal(summary.mosqueCount, 1);
  assert.equal(summary.afterExitCount, 1);
  assert.equal(summary.onTimePercent, 50);
  assert.equal(summary.byMember.length, 2);
});

test('evaluateNotificationStep and isWeeklyAuditDue honor owner timingOverrides', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0);
  const schedule = computeDailyPrayers(date, { lat: 30.0444, lng: 31.2357 }, 'Egyptian');
  const asr = schedule.prayers[2];

  const first = evaluateNotificationStep({
    prayer: asr,
    hasLoggedResponse: false,
    nowMs: asr.notificationTimeMs,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
    timingOverrides: {
      noResponseTimeoutMs: 2 * 60 * 1000,
      retryDelayMs: 15 * 60 * 1000,
    },
  });
  assert.equal(first.nextEntry.status, 'awaiting_response_1');

  const snoozed = evaluateNotificationStep({
    prayer: asr,
    hasLoggedResponse: false,
    entry: first.nextEntry,
    nowMs: asr.notificationTimeMs + 2 * 60 * 1000,
    isAppVisible: true,
    isWakeOrUnlockEvent: false,
    timingOverrides: {
      noResponseTimeoutMs: 2 * 60 * 1000,
      retryDelayMs: 15 * 60 * 1000,
    },
  });
  assert.equal(snoozed.nextEntry.status, 'waiting_retry');
  assert.equal(
    snoozed.nextEntry.retryAtMs,
    asr.notificationTimeMs + 17 * 60 * 1000,
  );
});
