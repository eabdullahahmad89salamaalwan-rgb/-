import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  PrayerTimes,
  SunnahTimes,
} from 'adhan';
import type {
  CalcMethodId,
  DailyPrayerSchedule,
  PrayerKey,
  PrayerOption,
  PrayerScheduleItem,
} from '../types/prayer';

export const NOTIFICATION_DELAY_MS = 45 * 60 * 1000; // 45 minutes (تلت تربع ساعة)

export interface CityPreset {
  cityName: string;
  lat: number;
  lng: number;
  calcMethod: CalcMethodId;
  timeZone: string;
}

export const CITY_PRESETS: CityPreset[] = [
  { cityName: 'القاهرة، مصر', lat: 30.0444, lng: 31.2357, calcMethod: 'Egyptian', timeZone: 'Africa/Cairo' },
  { cityName: 'الإسكندرية، مصر', lat: 31.2001, lng: 29.9187, calcMethod: 'Egyptian', timeZone: 'Africa/Cairo' },
  { cityName: 'مكة المكرمة', lat: 21.4225, lng: 39.8262, calcMethod: 'UmmAlQura', timeZone: 'Asia/Riyadh' },
  { cityName: 'المدينة المنورة', lat: 24.5247, lng: 39.5692, calcMethod: 'UmmAlQura', timeZone: 'Asia/Riyadh' },
  { cityName: 'الرياض', lat: 24.7136, lng: 46.6753, calcMethod: 'UmmAlQura', timeZone: 'Asia/Riyadh' },
  { cityName: 'جدة', lat: 21.4858, lng: 39.1925, calcMethod: 'UmmAlQura', timeZone: 'Asia/Riyadh' },
  { cityName: 'دبي', lat: 25.2048, lng: 55.2708, calcMethod: 'Dubai', timeZone: 'Asia/Dubai' },
  { cityName: 'عمّان', lat: 31.9454, lng: 35.9284, calcMethod: 'Egyptian', timeZone: 'Asia/Amman' },
  { cityName: 'الكويت', lat: 29.3759, lng: 47.9774, calcMethod: 'Kuwait', timeZone: 'Asia/Kuwait' },
  { cityName: 'الدوحة', lat: 25.2854, lng: 51.531, calcMethod: 'Qatar', timeZone: 'Asia/Qatar' },
];

export const CALC_METHOD_LABELS: Record<CalcMethodId, string> = {
  Egyptian: 'الهيئة المصرية العامة للمساحة',
  UmmAlQura: 'أم القرى (مكة المكرمة)',
  MuslimWorldLeague: 'رابطة العالم الإسلامي',
  Kuwait: 'الكويت',
  Qatar: 'قطر',
  Dubai: 'دبي',
  Karachi: 'جامعة العلوم الإسلامية بكراتشي',
  NorthAmerica: 'أمريكا الشمالية (ISNA)',
};

export const PRAYER_NAMES_AR: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

function getCalculationParams(method: CalcMethodId): CalculationParameters {
  switch (method) {
    case 'UmmAlQura':
      return CalculationMethod.UmmAlQura();
    case 'MuslimWorldLeague':
      return CalculationMethod.MuslimWorldLeague();
    case 'Karachi':
      return CalculationMethod.Karachi();
    case 'NorthAmerica':
      return CalculationMethod.NorthAmerica();
    case 'Kuwait':
      return CalculationMethod.Kuwait();
    case 'Qatar':
      return CalculationMethod.Qatar();
    case 'Dubai':
      return CalculationMethod.Dubai();
    case 'Egyptian':
    default:
      return CalculationMethod.Egyptian();
  }
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTimeArabic(timestampMs: number, timeZone?: string): string {
  const d = new Date(timestampMs);
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).formatToParts(d);
      const hour = parts.find((p) => p.type === 'hour')?.value ?? '12';
      const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
      const dayPeriod = parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM';
      const period = dayPeriod.toUpperCase() === 'PM' ? 'م' : 'ص';
      return `${hour}:${minute} ${period}`;
    } catch {
      // Fallback to device timezone below
    }
  }
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'م' : 'ص';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${hours}:${minutes} ${period}`;
}

export function buildFajrOptions(sunriseTimeLabel: string): PrayerOption[] {
  return [
    {
      id: 'fajr_mosque',
      numberLabel: '١',
      label: 'في الجامع',
      shortLabel: 'في الجامع',
      qualityTier: 'excellent',
    },
    {
      id: 'fajr_home_jamaah',
      numberLabel: '٢',
      label: 'في البيت جماعة',
      shortLabel: 'البيت جماعة',
      qualityTier: 'good',
    },
    {
      id: 'fajr_before_sunrise_solo',
      numberLabel: '٣',
      label: 'قبل الشروق بمفردي',
      shortLabel: 'قبل الشروق بمفردي',
      subLabel: `قبل الشروق (${sunriseTimeLabel})`,
      qualityTier: 'fair',
    },
    {
      id: 'fajr_after_sunrise',
      numberLabel: '٤',
      label: 'بعد الشروق',
      shortLabel: 'بعد الشروق',
      subLabel: `خرج وقته عند الشروق ${sunriseTimeLabel}`,
      qualityTier: 'missed',
    },
  ];
}

export function buildStandardPrayerOptions(exitTimeLabel: string): PrayerOption[] {
  return [
    {
      id: 'mosque_first',
      numberLabel: '١',
      label: 'في المسجد جماعة أولى',
      shortLabel: 'جماعة أولى',
      qualityTier: 'excellent',
    },
    {
      id: 'mosque_second',
      numberLabel: '٢',
      label: 'في المسجد جماعة ثانية',
      shortLabel: 'جماعة ثانية',
      qualityTier: 'good',
    },
    {
      id: 'home_jamaah',
      numberLabel: '٣',
      label: 'في المنزل جماعة',
      shortLabel: 'المنزل جماعة',
      qualityTier: 'good',
    },
    {
      id: 'home_solo',
      numberLabel: '٤',
      label: 'في المنزل لوحدي',
      shortLabel: 'المنزل لوحدي',
      qualityTier: 'fair',
    },
    {
      id: 'after_exit',
      numberLabel: '٥',
      label: 'بعد خروج وقتها',
      shortLabel: 'بعد خروج الوقت',
      subLabel: `وقت الخروج: ${exitTimeLabel}`,
      qualityTier: 'missed',
    },
  ];
}

export interface PrayerScheduleCustomOptions {
  notificationDelayMinutes?: number;
  fajrQuestionOverride?: string;
}

export function computeDailyPrayers(
  date: Date,
  coords: { lat: number; lng: number },
  calcMethod: CalcMethodId = 'Egyptian',
  timeZone?: string,
  customOptions?: PrayerScheduleCustomOptions,
): DailyPrayerSchedule {
  const coordinates = new Coordinates(coords.lat, coords.lng);
  const params = getCalculationParams(calcMethod);
  const times = new PrayerTimes(coordinates, date, params);
  const sunnah = new SunnahTimes(times);
  const dateKey = formatDateKey(date);

  const delayMs =
    typeof customOptions?.notificationDelayMinutes === 'number' &&
    customOptions.notificationDelayMinutes > 0
      ? customOptions.notificationDelayMinutes * 60 * 1000
      : NOTIFICATION_DELAY_MS;
  const fajrOverride = customOptions?.fajrQuestionOverride?.trim();

  const sunriseMs = times.sunrise.getTime();
  const sunriseLabel = formatTimeArabic(sunriseMs, timeZone);

  const rawDefs: Array<{
    key: PrayerKey;
    adhanMs: number;
    exitMs: number;
  }> = [
    {
      key: 'fajr',
      adhanMs: times.fajr.getTime(),
      exitMs: sunriseMs,
    },
    {
      key: 'dhuhr',
      adhanMs: times.dhuhr.getTime(),
      exitMs: times.asr.getTime(),
    },
    {
      key: 'asr',
      adhanMs: times.asr.getTime(),
      exitMs: times.maghrib.getTime(),
    },
    {
      key: 'maghrib',
      adhanMs: times.maghrib.getTime(),
      exitMs: times.isha.getTime(),
    },
    {
      key: 'isha',
      adhanMs: times.isha.getTime(),
      exitMs: sunnah.middleOfTheNight.getTime(),
    },
  ];

  const prayers: PrayerScheduleItem[] = rawDefs.map(({ key, adhanMs, exitMs }) => {
    const notificationMs = adhanMs + delayMs;
    const exitTimeLabel = formatTimeArabic(exitMs, timeZone);
    const arabicName = PRAYER_NAMES_AR[key];
    const questionText =
      key === 'fajr' && fajrOverride ? fajrOverride : `صليت ${arabicName}؟`;

    return {
      key,
      arabicName,
      questionText,
      dateKey,
      adhanTimeMs: adhanMs,
      notificationTimeMs: notificationMs,
      exitTimeMs: exitMs,
      adhanTimeLabel: formatTimeArabic(adhanMs, timeZone),
      notificationTimeLabel: formatTimeArabic(notificationMs, timeZone),
      exitTimeLabel,
      options:
        key === 'fajr'
          ? buildFajrOptions(sunriseLabel)
          : buildStandardPrayerOptions(exitTimeLabel),
    };
  });

  return {
    dateKey,
    sunriseTimeMs: sunriseMs,
    sunriseTimeLabel: sunriseLabel,
    prayers,
  };
}
