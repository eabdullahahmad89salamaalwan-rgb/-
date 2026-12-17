import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DailyPrayerSchedule,
  PrayerKey,
  PrayerLogRecord,
  PrayerNotificationEntry,
  PrayerOptionId,
  PrayerScheduleItem,
} from '../types/prayer';
import {
  evaluateNotificationStep,
  isWeeklyAuditDue,
  type NotificationFireReason,
} from '../utils/notificationState';

const NOTIF_STATE_STORAGE_KEY = 'rafiq_salah_notif_states_v1';
const AUDIT_ACK_STORAGE_KEY = 'rafiq_salah_thu_audit_ack_v1';

function loadSavedNotifStates(): Record<string, PrayerNotificationEntry> {
  try {
    const raw = localStorage.getItem(NOTIF_STATE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, PrayerNotificationEntry>;
  } catch {
    return {};
  }
}

function saveNotifStates(states: Record<string, PrayerNotificationEntry>) {
  try {
    localStorage.setItem(NOTIF_STATE_STORAGE_KEY, JSON.stringify(states));
  } catch {
    // Ignore storage quota issues
  }
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    return ready;
  } catch {
    return null;
  }
}

export async function dispatchSystemNotification(
  prayer: PrayerScheduleItem,
  reason: NotificationFireReason,
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const reasonPrefix =
    reason === 'retry_after_30_min'
      ? 'تذكير ثانٍ: '
      : reason === 'wake_after_missed'
        ? 'إشعار فوري عند فتح الهاتف: '
        : '';

  const title = `${reasonPrefix}${prayer.questionText}`;
  const body = prayer.options
    .map((opt) =>
      opt.subLabel ? `${opt.numberLabel}. ${opt.label} (${opt.subLabel})` : `${opt.numberLabel}. ${opt.label}`,
    )
    .join(' · ');

  const actions = prayer.options.slice(0, 2).map((opt) => ({
    action: opt.id,
    title: opt.shortLabel,
  }));

  try {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg && 'showNotification' in reg) {
      const baseOptions: NotificationOptions = {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `salah-${prayer.dateKey}-${prayer.key}`,
        requireInteraction: true,
        dir: 'rtl',
        lang: 'ar',
        data: {
          prayerKey: prayer.key,
          dateKey: prayer.dateKey,
        },
      };
      try {
        await reg.showNotification(title, {
          ...baseOptions,
          renotify: true,
          vibrate: [240, 120, 240],
          actions,
        } as NotificationOptions);
        return true;
      } catch {
        // Retry without actions/vibrate if host browser restricts notification actions
        await reg.showNotification(title, baseOptions);
        return true;
      }
    }

    const notif = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: `salah-${prayer.dateKey}-${prayer.key}`,
      requireInteraction: true,
      dir: 'rtl',
      lang: 'ar',
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function dispatchThursdayAuditNotification(): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  const title = 'الجرد الأسبوعي للأسرة — الخميس ٩:٠٠ م';
  const body = 'حان موعد الجرد الأسبوعي لمتابعة صلوات الأسبوع ومقارنة الالتزام.';
  try {
    const reg = await getActiveServiceWorkerRegistration();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag: 'salah-weekly-audit',
        renotify: true,
        requireInteraction: true,
        dir: 'rtl',
        lang: 'ar',
      } as NotificationOptions);
      return;
    }
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  } catch {
    // Ignore notification display failure
  }
}

export interface NotificationCustomization {
  noResponseTimeoutMinutes?: number;
  retryDelayMinutes?: number;
  weeklyAuditDay?: number;
  weeklyAuditHour?: number;
}

export function usePrayerNotifications(params: {
  schedule: DailyPrayerSchedule;
  todayLogs: PrayerLogRecord[];
  enabled: boolean;
  customization?: NotificationCustomization;
  onSelectFromNotification?: (prayerKey: PrayerKey, optionId: PrayerOptionId) => void;
}) {
  const { schedule, todayLogs, enabled, customization, onSelectFromNotification } = params;
  const [notifStates, setNotifStates] = useState<Record<string, PrayerNotificationEntry>>(
    () => loadSavedNotifStates(),
  );
  const [activePrompt, setActivePrompt] = useState<{
    prayer: PrayerScheduleItem;
    reason: NotificationFireReason;
    triggeredAtMs: number;
  } | null>(null);

  const [weeklyAuditAlertWeek, setWeeklyAuditAlertWeek] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default',
  );

  const notifStatesRef = useRef(notifStates);
  notifStatesRef.current = notifStates;

  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  const logsRef = useRef(todayLogs);
  logsRef.current = todayLogs;

  const customRef = useRef(customization);
  customRef.current = customization;

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied' as NotificationPermission;
    }
    const res = await Notification.requestPermission();
    setPermissionState(res);
    return res;
  }, []);

  const runCheck = useCallback((isWakeOrUnlockEvent: boolean) => {
    if (!enabled) return;

    const nowMs = Date.now();
    const isVisible =
      typeof document === 'undefined' || document.visibilityState === 'visible';
    const currentSchedule = scheduleRef.current;
    const currentLogs = logsRef.current;

    const loggedPrayerKeys = new Set(
      currentLogs
        .filter((l) => l.dateKey === currentSchedule.dateKey)
        .map((l) => l.prayerKey),
    );

    const updatedStates = { ...notifStatesRef.current };
    let statesChanged = false;
    let promptToShow: {
      prayer: PrayerScheduleItem;
      reason: NotificationFireReason;
      triggeredAtMs: number;
    } | null = null;
    let shouldClearActivePromptForPrayer: PrayerKey | null = null;

    const custom = customRef.current;
    const timingOverrides =
      custom
        ? {
            noResponseTimeoutMs:
              typeof custom.noResponseTimeoutMinutes === 'number'
                ? custom.noResponseTimeoutMinutes * 60 * 1000
                : undefined,
            retryDelayMs:
              typeof custom.retryDelayMinutes === 'number'
                ? custom.retryDelayMinutes * 60 * 1000
                : undefined,
          }
        : undefined;

    // Iterate newest passed prayers first so the latest due prayer surfaces on wake
    const reversedPrayers = [...currentSchedule.prayers].reverse();
    for (const prayer of reversedPrayers) {
      const entryKey = `${prayer.dateKey}_${prayer.key}`;
      const hasLogged = loggedPrayerKeys.has(prayer.key);
      const evalResult = evaluateNotificationStep({
        prayer,
        hasLoggedResponse: hasLogged,
        entry: updatedStates[entryKey],
        nowMs,
        isAppVisible: isVisible,
        isWakeOrUnlockEvent,
        timingOverrides,
      });

      if (
        JSON.stringify(evalResult.nextEntry) !==
        JSON.stringify(updatedStates[entryKey])
      ) {
        updatedStates[entryKey] = evalResult.nextEntry;
        statesChanged = true;
      }

      if (evalResult.shouldFireNotification && evalResult.reason && !promptToShow) {
        promptToShow = {
          prayer,
          reason: evalResult.reason,
          triggeredAtMs:
            evalResult.nextEntry.secondSentAtMs ??
            evalResult.nextEntry.firstSentAtMs ??
            nowMs,
        };
        void dispatchSystemNotification(prayer, evalResult.reason);
      }

      if (evalResult.shouldHideOverlay) {
        shouldClearActivePromptForPrayer = prayer.key;
      }
    }

    if (statesChanged) {
      setNotifStates(updatedStates);
      saveNotifStates(updatedStates);
    }

    if (promptToShow) {
      setActivePrompt(promptToShow);
    } else if (shouldClearActivePromptForPrayer) {
      setActivePrompt((prev) =>
        prev && prev.prayer.key === shouldClearActivePromptForPrayer ? null : prev,
      );
    }

    // Weekly audit check (default Thursday 9:00 PM)
    const ackWeek = localStorage.getItem(AUDIT_ACK_STORAGE_KEY);
    const auditDue = isWeeklyAuditDue(
      new Date(nowMs),
      ackWeek,
      custom?.weeklyAuditDay ?? 4,
      custom?.weeklyAuditHour ?? 21,
    );
    if (auditDue.due && auditDue.weekKey) {
      setWeeklyAuditAlertWeek(auditDue.weekKey);
      void dispatchThursdayAuditNotification();
    }
  }, [enabled]);

  // Periodic tick + wake/unlock/visibility listeners
  useEffect(() => {
    if (!enabled) return;
    runCheck(true);

    const interval = window.setInterval(() => {
      runCheck(false);
    }, 10_000);

    const handleVisibilityOrWake = () => {
      if (document.visibilityState === 'visible') {
        runCheck(true);
      }
    };

    const handleFocusOrPageshow = () => {
      runCheck(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityOrWake);
    window.addEventListener('focus', handleFocusOrPageshow);
    window.addEventListener('pageshow', handleFocusOrPageshow);
    window.addEventListener('online', handleFocusOrPageshow);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrWake);
      window.removeEventListener('focus', handleFocusOrPageshow);
      window.removeEventListener('pageshow', handleFocusOrPageshow);
      window.removeEventListener('online', handleFocusOrPageshow);
    };
  }, [enabled, runCheck]);

  // Listen to Service Worker notification clicks
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'PRAYER_NOTIFICATION_CLICK') return;
      const prayer = scheduleRef.current.prayers.find(
        (p) => p.key === data.prayerKey,
      );
      if (!prayer) return;

      if (data.action && onSelectFromNotification) {
        onSelectFromNotification(prayer.key, data.action as PrayerOptionId);
        setActivePrompt(null);
      } else {
        setActivePrompt({
          prayer,
          reason: 'after_45_min',
          triggeredAtMs: Date.now(),
        });
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [onSelectFromNotification]);

  const openPromptForPrayer = useCallback(
    (prayer: PrayerScheduleItem, reason: NotificationFireReason = 'after_45_min') => {
      setActivePrompt({
        prayer,
        reason,
        triggeredAtMs: Date.now(),
      });
    },
    [],
  );

  const triggerTestNotification = useCallback(
    async (prayer: PrayerScheduleItem): Promise<boolean> => {
      setActivePrompt({
        prayer,
        reason: 'after_45_min',
        triggeredAtMs: Date.now(),
      });
      return dispatchSystemNotification(prayer, 'after_45_min');
    },
    [],
  );

  const dismissPrompt = useCallback(() => {
    setActivePrompt(null);
  }, []);

  const acknowledgeWeeklyAudit = useCallback((weekKey: string) => {
    localStorage.setItem(AUDIT_ACK_STORAGE_KEY, weekKey);
    setWeeklyAuditAlertWeek(null);
  }, []);

  return {
    notifStates,
    activePrompt,
    weeklyAuditAlertWeek,
    permissionState,
    requestNotificationPermission,
    openPromptForPrayer,
    triggerTestNotification,
    dismissPrompt,
    acknowledgeWeeklyAudit,
    runWakeCheck: () => runCheck(true),
  };
}
