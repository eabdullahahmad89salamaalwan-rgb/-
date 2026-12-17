import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_CUSTOMIZATION,
  sanitizeCustomizationConfig,
  sanitizeHexColor,
} from './appCustomization';

test('sanitizeHexColor accepts valid #RRGGBB and rejects invalid values', () => {
  assert.equal(sanitizeHexColor('#1e4d8c', '#0F6E52'), '#1E4D8C');
  assert.equal(sanitizeHexColor('javascript:alert(1)', '#0F6E52'), '#0F6E52');
  assert.equal(sanitizeHexColor('#fff', '#0F6E52'), '#0F6E52');
});

test('sanitizeCustomizationConfig clamps numeric bounds and sanitizes custom trackers', () => {
  const next = sanitizeCustomizationConfig(
    {
      appTitle: 'تطبيقي المبارك',
      accentColor: '#1E4D8C',
      notificationDelayMinutes: 999,
      noResponseTimeoutMinutes: 0,
      retryDelayMinutes: 15,
      weeklyAuditDay: 5,
      weeklyAuditHour: 20,
      motivationalBanner: 'أقم صلاتك تنعم حياتك',
      customTrackers: [
        { id: 'sunnah', title: 'السنن الرواتب', description: '١٢ ركعة يومياً', targetCount: 12 },
        { id: 'bad id!', title: 'أذكار الصباح', description: 'قراءة الأذكار', targetCount: 1 },
        { id: 'empty', title: '   ', description: 'ignored', targetCount: 1 },
      ],
    },
    DEFAULT_APP_CUSTOMIZATION,
  );

  assert.equal(next.appTitle, 'تطبيقي المبارك');
  assert.equal(next.accentColor, '#1E4D8C');
  assert.equal(next.notificationDelayMinutes, 120);
  assert.equal(next.noResponseTimeoutMinutes, 1);
  assert.equal(next.retryDelayMinutes, 15);
  assert.equal(next.weeklyAuditDay, 5);
  assert.equal(next.weeklyAuditHour, 20);
  assert.equal(next.customTrackers.length, 2);
  assert.equal(next.customTrackers[0].id, 'sunnah');
  assert.equal(next.customTrackers[1].id, 'tracker_2');
});
