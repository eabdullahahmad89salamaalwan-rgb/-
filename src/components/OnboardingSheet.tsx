import React, { useState } from 'react';
import { Bell, CheckCircle2, MapPin, Users } from 'lucide-react';
import { CITY_PRESETS, type CityPreset } from '../utils/prayerTimes';
import type { UserLocation } from '../types/prayer';

interface OnboardingSheetProps {
  location: UserLocation;
  permissionState: NotificationPermission;
  onDetectGpsOnce: () => Promise<void>;
  onSelectPresetCity: (preset: CityPreset) => void;
  onRequestNotifications: () => Promise<NotificationPermission>;
  onComplete: (initialMode: 'solo' | 'join' | 'create') => void;
  gpsLoading: boolean;
  gpsError: string | null;
}

export const OnboardingSheet: React.FC<OnboardingSheetProps> = ({
  location,
  permissionState,
  onDetectGpsOnce,
  onSelectPresetCity,
  onRequestNotifications,
  onComplete,
  gpsLoading,
  gpsError,
}) => {
  const [selectedMode, setSelectedMode] = useState<'solo' | 'join' | 'create'>('solo');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 space-y-6 my-auto">
        <div className="space-y-1.5">
          <h2
            id="onboarding-title"
            className="text-2xl font-bold text-[#17201C] dark:text-[#EDF2EF]"
          >
            إعداد رفيق الصلاة لأول مرة
          </h2>
          <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1]">
            تحديد الموقع يتم لمرة واحدة فقط لحساب مواقيت الصلاة وأوقات خروجها بدقة.
          </p>
        </div>

        {/* Step 1: One-time Location */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#17201C] dark:text-[#EDF2EF] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
              <span>١. تحديد الموقع (لمرة واحدة)</span>
            </h3>
            {location.locationLocked && (
              <span className="text-xs font-medium text-[#0F6E52] dark:text-[#25A67E]">
                تم التحديد: {location.cityName}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={gpsLoading}
            onClick={() => void onDetectGpsOnce()}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F6E52] text-white text-sm font-medium hover:bg-[#0C5A43] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {gpsLoading ? 'جاري تحديد موقعك...' : 'تحديد موقعي تلقائياً لمرة واحدة (GPS)'}
          </button>

          {gpsError && (
            <p className="text-xs text-[#B47B2B] dark:text-[#E5B060]">{gpsError}</p>
          )}

          <div>
            <label
              htmlFor="onboarding-city-select"
              className="block text-xs text-[#5A6861] dark:text-[#9AA8A1] mb-1.5"
            >
              أو اختر مدينتك مباشرة:
            </label>
            <select
              id="onboarding-city-select"
              value={location.cityName}
              onChange={(e) => {
                const found = CITY_PRESETS.find((c) => c.cityName === e.target.value);
                if (found) onSelectPresetCity(found);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-sm text-[#17201C] dark:text-[#EDF2EF]"
            >
              {!CITY_PRESETS.some((c) => c.cityName === location.cityName) && (
                <option value={location.cityName}>{location.cityName}</option>
              )}
              {CITY_PRESETS.map((city) => (
                <option key={city.cityName} value={city.cityName}>
                  {city.cityName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 2: Mode Selection */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[#17201C] dark:text-[#EDF2EF] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>٢. نظام المتابعة</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { id: 'solo', label: 'لوحدي' },
              { id: 'join', label: 'الانضمام لأسرة بالكود' },
              { id: 'create', label: 'تكوين أسرة جديدة' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedMode(opt.id as 'solo' | 'join' | 'create')}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  selectedMode === opt.id
                    ? 'bg-[#0F6E52] text-white border-[#0F6E52]'
                    : 'bg-[#F8F7F4] dark:bg-[#1E2724] border-[#E6E2D8] dark:border-[#293531] text-[#17201C] dark:text-[#EDF2EF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Notification Permission */}
        <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531]">
          <div className="space-y-0.5">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
              <span>تنبيهات ما بعد الأذان بـ ٤٥ دقيقة</span>
            </div>
            <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
              {permissionState === 'granted'
                ? 'تم تفعيل الإشعارات بنجاح'
                : 'اسمح بالإشعارات لتظهر فوق التطبيقات وفور فتح الهاتف'}
            </p>
          </div>
          {permissionState === 'granted' ? (
            <CheckCircle2 className="w-6 h-6 text-[#0F6E52] dark:text-[#25A67E] shrink-0" />
          ) : (
            <button
              type="button"
              onClick={() => void onRequestNotifications()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-semibold hover:border-[#0F6E52] whitespace-nowrap shrink-0 cursor-pointer"
            >
              تفعيل
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onComplete(selectedMode)}
          className="w-full min-h-[48px] rounded-xl bg-[#17201C] dark:bg-[#25A67E] text-white dark:text-[#0D1110] text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer"
        >
          حفظ والبدء في التطبيق
        </button>
      </div>
    </div>
  );
};
