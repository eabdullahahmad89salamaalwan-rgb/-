import React, { useState } from 'react';
import { Bell, LogIn, MapPin, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CalcMethodId, UserLocation } from '../types/prayer';
import {
  CALC_METHOD_LABELS,
  CITY_PRESETS,
  type CityPreset,
} from '../utils/prayerTimes';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: User | null;
  displayName: string;
  location: UserLocation;
  permissionState: NotificationPermission;
  isDark: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  onUpdateDisplayName: (name: string) => Promise<void>;
  onDetectGpsOnce: () => Promise<void>;
  onSelectPresetCity: (preset: CityPreset) => void;
  onChangeCalcMethod: (method: CalcMethodId) => void;
  onRequestNotifications: () => Promise<NotificationPermission>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  displayName,
  location,
  permissionState,
  isDark,
  gpsLoading,
  gpsError,
  onToggleTheme,
  onSignIn,
  onUpdateDisplayName,
  onDetectGpsOnce,
  onSelectPresetCity,
  onChangeCalcMethod,
  onRequestNotifications,
}) => {
  const [nameDraft, setNameDraft] = useState(displayName);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    await onUpdateDisplayName(nameDraft.trim());
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
          الإعدادات والتطبيق المستقل
        </h1>
        <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1]">
          إدارة الحساب، الموقع المحفوظ لمرة واحدة، مواقيت الصلاة، وإعدادات الإشعارات فوق التطبيقات.
        </p>
      </div>

      {/* Account Section */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
          <span>الحساب وحفظ البيانات</span>
        </h2>

        {user ? (
          <form onSubmit={(e) => void handleSaveName(e)} className="space-y-3">
            <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
              مسجل الدخول بـ {user.email}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <label htmlFor="settings-display-name" className="sr-only">
                  الاسم الظاهر للأسرة
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="الاسم الظاهر للأسرة"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-sm"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#0F6E52] text-white text-xs font-semibold hover:bg-[#0C5A43] whitespace-nowrap cursor-pointer"
              >
                {savedNotice ? 'تم الحفظ' : 'حفظ الاسم'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
              البيانات محفوظة حالياً على هذا الجهاز فقط. سجّل الدخول لحفظها ومشاركتها مع الأسرة.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F6E52] text-white text-xs font-semibold hover:bg-[#0C5A43] whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل الدخول بحساب جوجل</span>
            </button>
          </div>
        )}
      </section>

      {/* One-time Location & Prayer Method */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>الموقع ومواقيت الصلاة</span>
          </h2>
          <span className="text-xs text-[#0F6E52] dark:text-[#25A67E] font-medium">
            {location.locationLocked ? 'محفوظ لمرة واحدة' : 'جاهز للتحديد'}
          </span>
        </div>

        <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
          الموقع الحالي: {location.cityName} ({location.lat.toFixed(3)}, {location.lng.toFixed(3)})
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="settings-city-select"
              className="block text-xs text-[#5A6861] dark:text-[#9AA8A1] mb-1.5"
            >
              المدينة
            </label>
            <select
              id="settings-city-select"
              value={location.cityName}
              onChange={(e) => {
                const found = CITY_PRESETS.find((c) => c.cityName === e.target.value);
                if (found) onSelectPresetCity(found);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-sm"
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

          <div>
            <label
              htmlFor="settings-calc-method"
              className="block text-xs text-[#5A6861] dark:text-[#9AA8A1] mb-1.5"
            >
              طريقة الحساب الفقهية
            </label>
            <select
              id="settings-calc-method"
              value={location.calcMethod}
              onChange={(e) => onChangeCalcMethod(e.target.value as CalcMethodId)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-sm"
            >
              {Object.entries(CALC_METHOD_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={gpsLoading}
          onClick={() => void onDetectGpsOnce()}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-semibold hover:border-[#0F6E52] transition-colors cursor-pointer"
        >
          {gpsLoading ? 'جاري تحديد الموقع...' : 'إعادة تحديد الموقع عبر GPS'}
        </button>

        {gpsError && (
          <p className="text-xs text-[#B47B2B] dark:text-[#F0C178]">{gpsError}</p>
        )}
      </section>

      {/* Notifications & Android Overlay Guide */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>الظهور فوق التطبيقات وإشعارات الهاتف</span>
          </h2>
          <span className="text-xs font-medium text-[#0F6E52] dark:text-[#25A67E]">
            {permissionState === 'granted' ? 'الإذن مفعّل' : 'غير مفعّل'}
          </span>
        </div>

        <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
          لضمان ظهور الإشعار فوق التطبيقات الأخرى وفور فتح شاشة الهاتف بعد التثبيت:
        </p>

        <ol className="text-xs text-[#5A6861] dark:text-[#9AA8A1] list-decimal list-inside space-y-1.5 leading-relaxed">
          <li>ثبّت التطبيق على الشاشة الرئيسية ليفتح كبرنامج مستقل.</li>
          <li>فعّل إذن الإشعارات من الزر أدناه.</li>
          <li>في إعدادات إشعارات التطبيق على أندرويد، فعّل خيار «الظهور كإشعار منبثق / Pop on screen» وشاشة القفل.</li>
        </ol>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void onRequestNotifications()}
            className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#0F6E52] text-white text-sm font-semibold hover:bg-[#0C5A43] whitespace-nowrap cursor-pointer"
          >
            {permissionState === 'granted'
              ? 'إذن الإشعارات مفعّل'
              : 'تفعيل إذن الإشعارات'}
          </button>

          <PWAInstallButton variant="full" />
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>المظهر</span>
          </h2>
          <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            تبديل بين المظهر النهاري والمظهر الليلي الهادئ لصلاة الفجر
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-semibold hover:border-[#0F6E52] whitespace-nowrap cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
        </button>
      </section>
    </div>
  );
};
