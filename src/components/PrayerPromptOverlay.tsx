import React, { useEffect, useState } from 'react';
import { BellRing, Clock, X } from 'lucide-react';
import type { PrayerOption, PrayerScheduleItem } from '../types/prayer';
import {
  OPEN_NO_RESPONSE_TIMEOUT_MS,
  type NotificationFireReason,
} from '../utils/notificationState';

interface PrayerPromptOverlayProps {
  prayer: PrayerScheduleItem;
  reason: NotificationFireReason;
  triggeredAtMs: number;
  selectedOptionId?: string;
  notificationDelayMinutes?: number;
  noResponseTimeoutMinutes?: number;
  retryDelayMinutes?: number;
  onSelectOption: (prayer: PrayerScheduleItem, option: PrayerOption) => void;
  onDismiss: () => void;
}

export const PrayerPromptOverlay: React.FC<PrayerPromptOverlayProps> = ({
  prayer,
  reason,
  triggeredAtMs,
  selectedOptionId,
  notificationDelayMinutes = 45,
  noResponseTimeoutMinutes = 5,
  retryDelayMinutes = 30,
  onSelectOption,
  onDismiss,
}) => {
  const timeoutMs =
    noResponseTimeoutMinutes > 0
      ? noResponseTimeoutMinutes * 60 * 1000
      : OPEN_NO_RESPONSE_TIMEOUT_MS;

  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.max(0, Math.ceil((triggeredAtMs + timeoutMs - Date.now()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      const rem = Math.max(
        0,
        Math.ceil((triggeredAtMs + timeoutMs - Date.now()) / 1000),
      );
      setRemainingSec(rem);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [triggeredAtMs, timeoutMs]);

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  const reasonLabel =
    reason === 'wake_after_missed'
      ? 'تنبيه فوري فور فتح الهاتف'
      : reason === 'retry_after_30_min'
        ? `إعادة الإرسال بعد ${retryDelayMinutes} دقيقة`
        : `بعد الأذان بـ ${notificationDelayMinutes} دقيقة`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prayer-prompt-heading"
      data-testid="prayer-prompt-overlay"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#E6E2D8] dark:border-[#232E2B] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#0F6E52] dark:text-[#25A67E] font-medium">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>{reasonLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">الأذان {prayer.adhanTimeLabel}</span>
            </div>
            <h2
              id="prayer-prompt-heading"
              className="text-2xl font-bold text-[#17201C] dark:text-[#EDF2EF]"
            >
              {prayer.questionText}
            </h2>
          </div>

          <button
            type="button"
            aria-label="إغلاق نافذة السؤال مؤقتاً"
            onClick={onDismiss}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A6861] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Options list */}
        <div className="p-5 space-y-2.5">
          {prayer.options.map((opt) => {
            const isSelected = selectedOptionId === opt.id;
            const isAfterExit =
              opt.id === 'after_exit' || opt.id === 'fajr_after_sunrise';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectOption(prayer, opt)}
                className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border text-right flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#0F6E52] text-white border-[#0F6E52]'
                    : isAfterExit
                      ? 'bg-[#FDF6EC] dark:bg-[#241C11] border-[#E7D4B5] dark:border-[#49371E] text-[#7B4F12] dark:text-[#F0C178] hover:bg-[#F9ECD8] dark:hover:bg-[#2E2315]'
                      : 'bg-[#F8F7F4] dark:bg-[#1E2724] border-[#E6E2D8] dark:border-[#293531] text-[#17201C] dark:text-[#EDF2EF] hover:border-[#0F6E52] dark:hover:border-[#25A67E]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-[#161D1B] text-[#0F6E52] dark:text-[#25A67E] border border-[#E6E2D8] dark:border-[#232E2B]'
                    }`}
                  >
                    {opt.numberLabel}
                  </span>
                  <span className="font-semibold text-base truncate">{opt.label}</span>
                </div>

                {opt.subLabel && (
                  <span
                    className={`text-xs font-mono-nums shrink-0 ${
                      isSelected
                        ? 'text-white/90'
                        : isAfterExit
                          ? 'text-[#9A6316] dark:text-[#E5B060]'
                          : 'text-[#5A6861] dark:text-[#9AA8A1]'
                    }`}
                  >
                    {opt.subLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer 5-min timer notice */}
        <div className="px-6 py-3.5 bg-[#F8F7F4] dark:bg-[#111715] border-t border-[#E6E2D8] dark:border-[#232E2B] flex items-center justify-between gap-3 text-xs text-[#5A6861] dark:text-[#9AA8A1]">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              عند عدم الرد خلال {noResponseTimeoutMinutes} دقائق سيعاد الإرسال بعد {retryDelayMinutes} دقيقة
            </span>
          </div>
          <span className="font-mono-nums font-semibold text-[#17201C] dark:text-[#EDF2EF] shrink-0">
            {mins}:{secs}
          </span>
        </div>
      </div>
    </div>
  );
};
