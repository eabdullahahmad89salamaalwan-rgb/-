import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDailyPrayers, NOTIFICATION_DELAY_MS } from './prayerTimes';

test('computeDailyPrayers computes all 5 prayers with 45-min notification delay', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0); // Dec 17, 2026
  const schedule = computeDailyPrayers(
    date,
    { lat: 30.0444, lng: 31.2357 },
    'Egyptian',
    'Africa/Cairo',
  );

  assert.equal(schedule.prayers.length, 5);
  assert.deepEqual(
    schedule.prayers.map((p) => p.key),
    ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
  );
  assert.match(schedule.prayers[0].adhanTimeLabel, /^5:\d{2} ص$/);

  for (const prayer of schedule.prayers) {
    assert.equal(prayer.notificationTimeMs - prayer.adhanTimeMs, NOTIFICATION_DELAY_MS);
    assert.ok(prayer.exitTimeMs > prayer.adhanTimeMs);
  }
});

test('Fajr has exactly 4 requested options and other prayers have 5 options with exit time', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0);
  const schedule = computeDailyPrayers(date, { lat: 30.0444, lng: 31.2357 }, 'Egyptian');

  const fajr = schedule.prayers[0];
  assert.equal(fajr.key, 'fajr');
  assert.equal(fajr.options.length, 4);
  assert.deepEqual(
    fajr.options.map((o) => o.label),
    ['في الجامع', 'في البيت جماعة', 'قبل الشروق بمفردي', 'بعد الشروق'],
  );
  assert.equal(fajr.exitTimeMs, schedule.sunriseTimeMs);

  for (const prayer of schedule.prayers.slice(1)) {
    assert.equal(prayer.options.length, 5);
    assert.deepEqual(
      prayer.options.map((o) => o.label),
      [
        'في المسجد جماعة أولى',
        'في المسجد جماعة ثانية',
        'في المنزل جماعة',
        'في المنزل لوحدي',
        'بعد خروج وقتها',
      ],
    );
    const lastOption = prayer.options[4];
    assert.ok(lastOption.subLabel?.includes(prayer.exitTimeLabel));
  }
});

test('computeDailyPrayers honors custom notificationDelayMinutes and fajrQuestionOverride', () => {
  const date = new Date(2026, 11, 17, 12, 0, 0);
  const schedule = computeDailyPrayers(
    date,
    { lat: 30.0444, lng: 31.2357 },
    'Egyptian',
    'Africa/Cairo',
    {
      notificationDelayMinutes: 30,
      fajrQuestionOverride: 'هل أدركت الفجر اليوم؟',
    },
  );

  assert.equal(schedule.prayers[0].questionText, 'هل أدركت الفجر اليوم؟');
  assert.equal(schedule.prayers[1].questionText, 'صليت الظهر؟');
  for (const prayer of schedule.prayers) {
    assert.equal(prayer.notificationTimeMs - prayer.adhanTimeMs, 30 * 60 * 1000);
  }
});
