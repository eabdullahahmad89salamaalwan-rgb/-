import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  DailyPrayerSchedule,
  FamilyGroupData,
  FamilyMemberData,
  PrayerKey,
  PrayerLogRecord,
  PrayerNotificationEntry,
  PrayerScheduleItem,
  UserLocation,
} from '../types/prayer';
import type { AppCustomizationConfig } from '../types/customization';
import { DEFAULT_APP_CUSTOMIZATION } from '../utils/appCustomization';
import { PRAYER_NAMES_AR } from '../utils/prayerTimes';
import { PWAInstallButton } from './PWAInstallButton';

interface TodayViewProps {
  schedule: DailyPrayerSchedule;
  location: UserLocation;
  todayLogs: PrayerLogRecord[];
  familyLogsToday: PrayerLogRecord[];
  familyGroup: FamilyGroupData | null;
  familyMembers: FamilyMemberData[];
  mode: 'solo' | 'family';
  notifStates: Record<string, PrayerNotificationEntry>;
  permissionState: NotificationPermission;
  weeklyAuditAlertWeek: string | null;
  appConfig?: AppCustomizationConfig;
  onAcknowledgeWeeklyAudit: (weekKey: string) => void;
  onRequestNotifications: () => Promise<NotificationPermission>;
  onOpenPrayerPrompt: (prayer: PrayerScheduleItem) => void;
  onTriggerTestNotification: (prayer: PrayerScheduleItem) => Promise<boolean>;
  onNavigateToTab: (tab: 'family' | 'audits' | 'settings') => void;
}

const CUSTOM_TRACKERS_STORAGE_KEY = 'rafiq_salah_custom_trackers_v1';

function loadTrackerProgress(): Record<string, number> {
  try {
    const raw = localStorage.getItem(CUSTOM_TRACKERS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '٠٠:٠٠:٠٠';
  const totalSec = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const TodayView: React.FC<TodayViewProps> = ({
  schedule,
  location,
  todayLogs,
  familyLogsToday,
  familyGroup,
  familyMembers,
  mode,
  notifStates,
  permissionState,
  weeklyAuditAlertWeek,
  appConfig = DEFAULT_APP_CUSTOMIZATION,
  onAcknowledgeWeeklyAudit,
  onRequestNotifications,
  onOpenPrayerPrompt,
  onTriggerTestNotification,
  onNavigateToTab,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [imgFailed, setImgFailed] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [trackerProgress, setTrackerProgress] = useState<Record<string, number>>(
    () => loadTrackerProgress(),
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const updateTrackerCount = (trackerId: string, nextValue: number) => {
    const key = `${schedule.dateKey}_${trackerId}`;
    setTrackerProgress((prev) => {
      const next = { ...prev, [key]: Math.max(0, nextValue) };
      try {
        localStorage.setItem(CUSTOM_TRACKERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota failures
      }
      return next;
    });
  };

  const logByPrayer = new Map<PrayerKey, PrayerLogRecord>();
  for (const l of todayLogs) {
    if (l.dateKey === schedule.dateKey) {
      logByPrayer.set(l.prayerKey, l);
    }
  }

  const nextPrayer =
    schedule.prayers.find((p) => p.adhanTimeMs > nowMs) ?? schedule.prayers[0];
  const nextNotifPrayer = schedule.prayers.find(
    (p) => !logByPrayer.has(p.key) && p.notificationTimeMs > nowMs,
  );

  const todayArabicDate = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(nowMs));

  const loggedCount = logByPrayer.size;
  const accentColor = appConfig.accentColor || '#0F6E52';

  return (
    <div className="space-y-6">
      {/* Thursday 9 PM Weekly Audit Banner */}
      {weeklyAuditAlertWeek && (
        <div className="rounded-2xl bg-[#FDF6EC] dark:bg-[#241C11] border border-[#E7D4B5] dark:border-[#49371E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#7B4F12] dark:text-[#F0C178]">
              حان موعد الجرد الأسبوعي (الخميس ٩:٠٠ مساءً)
            </h2>
            <p className="text-xs text-[#8D601E] dark:text-[#D9AA65]">
              راجع ملخص صلوات الأسبوع لك وللأسرة وتابع نسبة الالتزام بالمسجد والجماعة.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onAcknowledgeWeeklyAudit(weeklyAuditAlertWeek);
                onNavigateToTab('audits');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B47B2B] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap cursor-pointer"
            >
              عرض الجرد الأسبوعي
            </button>
            <button
              type="button"
              onClick={() => onAcknowledgeWeeklyAudit(weeklyAuditAlertWeek)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E7D4B5] dark:border-[#49371E] text-xs font-medium text-[#7B4F12] dark:text-[#F0C178] whitespace-nowrap cursor-pointer"
            >
              لاحقاً
            </button>
          </div>
        </div>
      )}

      {/* Owner AI Custom Motivational Banner */}
      {appConfig.motivationalBanner.trim() && (
        <div
          data-testid="custom-motivational-banner"
          className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] px-5 py-3.5 flex items-center gap-3 text-sm font-medium text-[#17201C] dark:text-[#EDF2EF]"
        >
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
          <p className="leading-relaxed">{appConfig.motivationalBanner}</p>
        </div>
      )}

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Primary Column: Hero + 5 Prayers + Optional Custom Trackers */}
        <div className="lg:col-span-8 space-y-6">
          {/* Hero Dawn Courtyard Card */}
          <section
            style={{ backgroundColor: accentColor }}
            className="relative rounded-3xl overflow-hidden border border-[#E6E2D8] dark:border-[#232E2B] min-h-[220px] flex flex-col justify-end"
          >
            {!imgFailed && (
              <img
                src="/src/assets/images/courtyard_dawn_1797509165094.jpg"
                alt="ساحة مسجد هادئة وقت الفجر"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/45" />

            <div className="relative z-10 p-5 sm:p-7 space-y-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/95">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{location.cityName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{todayArabicDate}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-nums">الشروق {schedule.sunriseTimeLabel}</span>
                </div>
                <PWAInstallButton variant="compact" tone="on-dark" />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-white/80">
                    {nextPrayer.adhanTimeMs > nowMs
                      ? `الصلاة القادمة: ${nextPrayer.arabicName} (${nextPrayer.adhanTimeLabel})`
                      : `فجر الغد بإذن الله`}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    صلوات اليوم ({loggedCount} / ٥)
                  </h1>
                  {appConfig.heroSubtitle.trim() && (
                    <p className="text-xs text-white/90">{appConfig.heroSubtitle}</p>
                  )}
                  {nextNotifPrayer && (
                    <p className="text-xs text-white/85 font-mono-nums">
                      الإشعار القادم لـ {nextNotifPrayer.arabicName} بعد{' '}
                      {formatCountdown(nextNotifPrayer.notificationTimeMs - nowMs)} (الساعة{' '}
                      {nextNotifPrayer.notificationTimeLabel})
                    </p>
                  )}
                </div>

                <div className="text-left shrink-0">
                  <div className="text-[11px] text-white/75">المتبقي للأذان القادم</div>
                  <div className="text-2xl sm:text-3xl font-semibold font-mono-nums">
                    {nextPrayer.adhanTimeMs > nowMs
                      ? formatCountdown(nextPrayer.adhanTimeMs - nowMs)
                      : '٠٠:٠٠:٠٠'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 5 Prayers Interactive Checklist */}
          <section className="space-y-3" aria-label="جدول الصلوات الخمس">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-lg font-bold text-[#17201C] dark:text-[#EDF2EF]">
                متابعة الصلوات الخمس
              </h2>
              <span className="text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
                يظهر الإشعار بعد كل أذان بـ {appConfig.notificationDelayMinutes} دقيقة
              </span>
            </div>

            <div className="space-y-3">
              {schedule.prayers.map((prayer) => {
                const log = logByPrayer.get(prayer.key);
                const notifEntry = notifStates[`${prayer.dateKey}_${prayer.key}`];
                const isDueNow = nowMs >= prayer.notificationTimeMs && !log;

                let statusText = `مجدول للإشعار ${prayer.notificationTimeLabel}`;
                if (log) {
                  statusText = `تم التسجيل: ${log.optionLabel}`;
                } else if (notifEntry?.status === 'waiting_retry') {
                  statusText = `لم يُرد خلال ${appConfig.noResponseTimeoutMinutes} د · سيعاد الإرسال بعد ${appConfig.retryDelayMinutes} د`;
                } else if (
                  notifEntry?.status === 'awaiting_response_1' ||
                  notifEntry?.status === 'awaiting_response_2'
                ) {
                  statusText = 'تم إرسال التنبيه · بانتظار اختيارك';
                } else if (isDueNow) {
                  statusText = 'حان موعد التسجيل الآن';
                }

                return (
                  <div
                    key={prayer.key}
                    data-testid={`prayer-row-${prayer.key}`}
                    style={isDueNow ? { borderColor: accentColor } : undefined}
                    className={`rounded-2xl bg-white dark:bg-[#161D1B] border p-4 sm:p-5 transition-colors ${
                      isDueNow ? '' : 'border-[#E6E2D8] dark:border-[#232E2B]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-lg font-bold text-[#17201C] dark:text-[#EDF2EF]">
                            {prayer.arabicName}
                          </h3>
                          {log && (
                            <CheckCircle2
                              className="w-4 h-4 shrink-0"
                              style={{ color: accentColor }}
                            />
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
                          <span>الأذان {prayer.adhanTimeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>التنبيه {prayer.notificationTimeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>خروج الوقت {prayer.exitTimeLabel}</span>
                        </div>

                        <p
                          className={`text-xs font-medium ${
                            log
                              ? 'text-[#0F6E52] dark:text-[#25A67E]'
                              : isDueNow
                                ? 'text-[#B47B2B] dark:text-[#E5B060]'
                                : 'text-[#5A6861] dark:text-[#9AA8A1]'
                          }`}
                        >
                          {statusText}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onTriggerTestNotification(prayer)}
                          aria-label={`تجربة إشعار ${prayer.arabicName}`}
                          title="تجربة الإشعار فوق التطبيقات"
                          className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-[#5A6861] dark:text-[#9AA8A1] hover:text-[#17201C] dark:hover:text-[#EDF2EF] hover:border-[#0F6E52] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <BellRing className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenPrayerPrompt(prayer)}
                          style={!log ? { backgroundColor: accentColor } : undefined}
                          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            log
                              ? 'bg-[#F8F7F4] dark:bg-[#1E2724] text-[#17201C] dark:text-[#EDF2EF] border border-[#E6E2D8] dark:border-[#293531] hover:border-[#0F6E52]'
                              : 'text-white hover:opacity-95'
                          }`}
                        >
                          {log ? 'تعديل الاختيار' : `تسجيل ${prayer.arabicName}`}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Owner AI Custom Trackers */}
          {appConfig.customTrackers.length > 0 && (
            <section
              aria-label="متابعات يومية إضافية"
              data-testid="custom-trackers-section"
              className="space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="text-lg font-bold text-[#17201C] dark:text-[#EDF2EF]">
                  متابعات يومية إضافية
                </h2>
                <span className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                  مضافة من قسم التعديل
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {appConfig.customTrackers.map((tracker) => {
                  const key = `${schedule.dateKey}_${tracker.id}`;
                  const current = trackerProgress[key] ?? 0;
                  const completed = current >= tracker.targetCount;

                  return (
                    <div
                      key={tracker.id}
                      className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#17201C] dark:text-[#EDF2EF]">
                            {tracker.title}
                          </h3>
                          <span className="text-xs font-mono-nums font-semibold text-[#5A6861] dark:text-[#9AA8A1]">
                            {current} / {tracker.targetCount}
                          </span>
                        </div>
                        {tracker.description && (
                          <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                            {tracker.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateTrackerCount(
                              tracker.id,
                              completed ? tracker.targetCount : current + 1,
                            )
                          }
                          style={
                            completed ? undefined : { backgroundColor: accentColor }
                          }
                          className={`flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            completed
                              ? 'bg-[#EEF7F3] dark:bg-[#11251E] text-[#0F6E52] dark:text-[#6EE7B7] border border-[#BCE0D1] dark:border-[#1E4739]'
                              : 'text-white hover:opacity-95'
                          }`}
                        >
                          {completed ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              <span>تم الإنجاز</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-4 h-4" />
                              <span>تسجيل ({tracker.targetCount > 1 ? '+١' : 'تم'})</span>
                            </>
                          )}
                        </button>

                        {current > 0 && (
                          <button
                            type="button"
                            aria-label={`تصفير ${tracker.title}`}
                            onClick={() => updateTrackerCount(tracker.id, 0)}
                            className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-[#5A6861] dark:text-[#9AA8A1] flex items-center justify-center cursor-pointer hover:text-[#17201C] dark:hover:text-[#EDF2EF]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Secondary Column: Notification Engine & Family Today Pulse */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Notification Engine Card */}
          <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Bell className="w-4 h-4" style={{ color: accentColor }} />
                <span>نظام التنبيه الذكي</span>
              </h2>
              <span
                className="text-xs font-medium"
                style={{
                  color:
                    permissionState === 'denied' ? '#B47B2B' : accentColor,
                }}
              >
                {permissionState === 'granted'
                  ? 'مفعّل'
                  : permissionState === 'denied'
                    ? 'محظور مؤقتاً'
                    : 'يحتاج إذن'}
              </span>
            </div>

            <ul className="space-y-2 text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
              <li className="flex items-start gap-2">
                <Clock
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{ color: accentColor }}
                />
                <span>
                  يرسل إشعاراً بعد الأذان بـ {appConfig.notificationDelayMinutes} دقيقة لكل صلاة.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Sparkles
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{ color: accentColor }}
                />
                <span>إذا كان الهاتف مغلقاً يظهر التنبيه فور فتحه مباشرة.</span>
              </li>
              <li className="flex items-start gap-2">
                <BellRing
                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  style={{ color: accentColor }}
                />
                <span>
                  عند عدم الرد لمدة {appConfig.noResponseTimeoutMinutes} دقائق والهاتف مفتوح يعاد الإرسال بعد {appConfig.retryDelayMinutes} دقيقة.
                </span>
              </li>
            </ul>

            {permissionState !== 'granted' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onRequestNotifications();
                    if (res === 'granted') {
                      setNotifFeedback('تم تفعيل إشعارات النظام بنجاح.');
                    } else {
                      setNotifFeedback(
                        'لم يُمنح إذن إشعارات النظام داخل نافذة المعاينة؛ ثبّت التطبيق على الهاتف أو افتحه في نافذة مستقلة وفعّل الإشعارات.',
                      );
                    }
                  }}
                  style={{ backgroundColor: accentColor }}
                  className="w-full min-h-[44px] rounded-xl text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  تفعيل إذن الإشعارات الآن
                </button>
                {permissionState === 'denied' && (
                  <p className="text-[11px] text-[#8D601E] dark:text-[#D9AA65] leading-relaxed">
                    لظهور الإشعار فوق التطبيقات، فعّل الإشعارات من إعدادات الموقع أو بعد تثبيت التطبيق على الهاتف.
                  </p>
                )}
              </div>
            )}

            {notifFeedback && (
              <p
                role="status"
                data-testid="notif-feedback"
                className="text-[11px] font-medium text-[#0F6E52] dark:text-[#25A67E] leading-relaxed"
              >
                {notifFeedback}
              </p>
            )}

            <div className="pt-2 border-t border-[#E6E2D8] dark:border-[#232E2B] space-y-2">
              <div className="text-xs font-medium text-[#5A6861] dark:text-[#9AA8A1]">
                تجربة الإشعار الفوري:
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const sentOs = await onTriggerTestNotification(schedule.prayers[0]);
                    setNotifFeedback(
                      sentOs
                        ? 'تم إرسال إشعار النظام فوق التطبيقات مع نافذة السؤال.'
                        : 'تم عرض نافذة السؤال. لإشعار النظام فوق التطبيقات اسمح بالإشعارات أولاً.',
                    );
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-xs font-semibold hover:border-[#0F6E52] transition-colors cursor-pointer"
                >
                  تجربة إشعار الفجر (٤ خيارات)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const sentOs = await onTriggerTestNotification(schedule.prayers[1]);
                    setNotifFeedback(
                      sentOs
                        ? 'تم إرسال إشعار النظام فوق التطبيقات مع نافذة السؤال.'
                        : 'تم عرض نافذة السؤال. لإشعار النظام فوق التطبيقات اسمح بالإشعارات أولاً.',
                    );
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-xs font-semibold hover:border-[#0F6E52] transition-colors cursor-pointer"
                >
                  تجربة إشعار الظهر (٥ خيارات + وقت الخروج)
                </button>
              </div>
            </div>
          </section>

          {/* Family Snapshot Card */}
          {!appConfig.hideFamilyPulse && (
            <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Users className="w-4 h-4" style={{ color: accentColor }} />
                  <span>
                    {mode === 'family' && familyGroup ? familyGroup.name : 'متابعة الأسرة'}
                  </span>
                </h2>
                {familyGroup && (
                  <span className="text-xs font-mono-nums font-semibold text-[#5A6861] dark:text-[#9AA8A1]">
                    كود: {familyGroup.id}
                  </span>
                )}
              </div>

              {mode === 'family' && familyGroup ? (
                <div className="space-y-3">
                  {familyLogsToday.length === 0 ? (
                    <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
                      لم يسجل أي فرد من الأسرة صلواته اليوم بعد. سيظهر اختيار كل فرد هنا فور تسجيله.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E6E2D8] dark:divide-[#232E2B]">
                      {familyLogsToday.slice(0, 8).map((item) => (
                        <div
                          key={item.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#17201C] dark:text-[#EDF2EF]">
                              {item.memberName || 'عضو'}
                            </span>
                            <span className="text-[#5A6861] dark:text-[#9AA8A1] mx-1.5">·</span>
                            <span className="text-[#5A6861] dark:text-[#9AA8A1]">
                              {PRAYER_NAMES_AR[item.prayerKey]}
                            </span>
                          </div>
                          <span
                            className="font-medium truncate max-w-[160px]"
                            style={{ color: accentColor }}
                          >
                            {item.optionLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                    عدد الأعضاء: {familyMembers.length} ·{' '}
                    <button
                      type="button"
                      onClick={() => onNavigateToTab('family')}
                      style={{ color: accentColor }}
                      className="font-semibold underline-offset-4 hover:underline cursor-pointer"
                    >
                      عرض جدول الأسرة الكامل
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
                    أنت تستخدم التطبيق حالياً في الوضع الفردي. يمكنك تكوين أسرة أو الانضمام بكود الأسرة لمشاهدة اختيارات بعضكم البعض والجرد الأسبوعي.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('family')}
                    style={{ borderColor: accentColor, color: accentColor }}
                    className="w-full min-h-[44px] rounded-xl border text-xs font-semibold hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    الانضمام لأسرة أو تكوين أسرة
                  </button>
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};
