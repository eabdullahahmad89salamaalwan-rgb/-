import type {
  PrayerNotificationEntry,
  PrayerScheduleItem,
} from '../types/prayer';

export const OPEN_NO_RESPONSE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes without response while open
export const RETRY_DELAY_MS = 30 * 60 * 1000; // 30 minutes retry delay (نصف ساعة)

export interface NotificationTimingOverrides {
  noResponseTimeoutMs?: number;
  retryDelayMs?: number;
}

export interface NotificationEvaluationInput {
  prayer: PrayerScheduleItem;
  hasLoggedResponse: boolean;
  entry?: PrayerNotificationEntry;
  nowMs: number;
  isAppVisible: boolean;
  isWakeOrUnlockEvent: boolean;
  timingOverrides?: NotificationTimingOverrides;
}

export type NotificationFireReason =
  | 'after_45_min'
  | 'wake_after_missed'
  | 'retry_after_30_min';

export interface NotificationEvaluationResult {
  nextEntry: PrayerNotificationEntry;
  shouldFireNotification: boolean;
  shouldShowOverlay: boolean;
  shouldHideOverlay: boolean;
  reason?: NotificationFireReason;
}

export function evaluateNotificationStep(
  input: NotificationEvaluationInput,
): NotificationEvaluationResult {
  const {
    prayer,
    hasLoggedResponse,
    entry,
    nowMs,
    isAppVisible,
    isWakeOrUnlockEvent,
    timingOverrides,
  } = input;
  const noResponseTimeoutMs =
    timingOverrides?.noResponseTimeoutMs ?? OPEN_NO_RESPONSE_TIMEOUT_MS;
  const retryDelayMs = timingOverrides?.retryDelayMs ?? RETRY_DELAY_MS;
  const key = `${prayer.dateKey}_${prayer.key}`;

  const baseEntry: PrayerNotificationEntry = entry ?? {
    key,
    dateKey: prayer.dateKey,
    prayerKey: prayer.key,
    status: 'scheduled',
  };

  if (hasLoggedResponse) {
    return {
      nextEntry: {
        ...baseEntry,
        status: 'responded',
      },
      shouldFireNotification: false,
      shouldShowOverlay: false,
      shouldHideOverlay: true,
    };
  }

  // Before Adhan + 45 minutes: stay scheduled
  if (nowMs < prayer.notificationTimeMs) {
    return {
      nextEntry: {
        ...baseEntry,
        status: 'scheduled',
      },
      shouldFireNotification: false,
      shouldShowOverlay: false,
      shouldHideOverlay: false,
    };
  }

  // Scheduled -> first trigger at Adhan + 45m (or immediately on unlock if phone was closed)
  if (baseEntry.status === 'scheduled') {
    const reason: NotificationFireReason =
      isWakeOrUnlockEvent && nowMs - prayer.notificationTimeMs > 60 * 1000
        ? 'wake_after_missed'
        : 'after_45_min';

    return {
      nextEntry: {
        ...baseEntry,
        status: 'awaiting_response_1',
        firstSentAtMs: nowMs,
        lastSurfacedAtMs: nowMs,
      },
      shouldFireNotification: true,
      shouldShowOverlay: true,
      shouldHideOverlay: false,
      reason,
    };
  }

  // Attempt 1 sent: check 5-minute no-response timeout while open, or wake-after-locked re-surface
  if (baseEntry.status === 'awaiting_response_1') {
    const firstSent = baseEntry.firstSentAtMs ?? nowMs;

    if (isAppVisible && nowMs - firstSent >= noResponseTimeoutMs) {
      return {
        nextEntry: {
          ...baseEntry,
          status: 'waiting_retry',
          retryAtMs: nowMs + retryDelayMs,
        },
        shouldFireNotification: false,
        shouldShowOverlay: false,
        shouldHideOverlay: true,
      };
    }

    // If user unlocked phone and hasn't seen it for >15 seconds, surface immediately
    if (
      isWakeOrUnlockEvent &&
      nowMs - (baseEntry.lastSurfacedAtMs ?? 0) > 15 * 1000
    ) {
      return {
        nextEntry: {
          ...baseEntry,
          lastSurfacedAtMs: nowMs,
        },
        shouldFireNotification: true,
        shouldShowOverlay: true,
        shouldHideOverlay: false,
        reason: 'wake_after_missed',
      };
    }

    return {
      nextEntry: baseEntry,
      shouldFireNotification: false,
      shouldShowOverlay: false,
      shouldHideOverlay: false,
    };
  }

  // Waiting retry window
  if (baseEntry.status === 'waiting_retry') {
    const retryAt = baseEntry.retryAtMs ?? nowMs + retryDelayMs;
    if (nowMs >= retryAt) {
      return {
        nextEntry: {
          ...baseEntry,
          status: 'awaiting_response_2',
          secondSentAtMs: nowMs,
          lastSurfacedAtMs: nowMs,
        },
        shouldFireNotification: true,
        shouldShowOverlay: true,
        shouldHideOverlay: false,
        reason: 'retry_after_30_min',
      };
    }

    return {
      nextEntry: baseEntry,
      shouldFireNotification: false,
      shouldShowOverlay: false,
      shouldHideOverlay: false,
    };
  }

  // Attempt 2 active: if unlocked after being locked, re-surface immediately
  if (baseEntry.status === 'awaiting_response_2') {
    if (
      isWakeOrUnlockEvent &&
      nowMs - (baseEntry.lastSurfacedAtMs ?? 0) > 15 * 1000
    ) {
      return {
        nextEntry: {
          ...baseEntry,
          lastSurfacedAtMs: nowMs,
        },
        shouldFireNotification: true,
        shouldShowOverlay: true,
        shouldHideOverlay: false,
        reason: 'wake_after_missed',
      };
    }
  }

  return {
    nextEntry: baseEntry,
    shouldFireNotification: false,
    shouldShowOverlay: false,
    shouldHideOverlay: false,
  };
}

/**
 * Checks whether the weekly Thursday 9:00 PM audit alert is due.
 * Returns the week identifier (Thursday dateKey) if due and not yet acknowledged.
 */
export function getWeeklyAuditKey(
  date: Date,
  targetDay = 4,
  targetHour = 21,
): string | null {
  if (date.getDay() !== targetDay) return null;
  if (date.getHours() < targetHour) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getThursdayNinePmWeekKey(date: Date): string | null {
  return getWeeklyAuditKey(date, 4, 21);
}

export function isWeeklyAuditDue(
  nowDate: Date,
  lastAcknowledgedWeekKey: string | null,
  targetDay = 4,
  targetHour = 21,
): { due: boolean; weekKey: string | null } {
  const weekKey = getWeeklyAuditKey(nowDate, targetDay, targetHour);
  if (!weekKey) return { due: false, weekKey: null };
  return {
    due: lastAcknowledgedWeekKey !== weekKey,
    weekKey,
  };
}

export function isThursdayNinePmAuditDue(
  nowDate: Date,
  lastAcknowledgedWeekKey: string | null,
): { due: boolean; weekKey: string | null } {
  return isWeeklyAuditDue(nowDate, lastAcknowledgedWeekKey, 4, 21);
}
