export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type FajrOptionId =
  | 'fajr_mosque'
  | 'fajr_home_jamaah'
  | 'fajr_before_sunrise_solo'
  | 'fajr_after_sunrise';

export type StandardPrayerOptionId =
  | 'mosque_first'
  | 'mosque_second'
  | 'home_jamaah'
  | 'home_solo'
  | 'after_exit';

export type PrayerOptionId = FajrOptionId | StandardPrayerOptionId;

export type CalcMethodId =
  | 'Egyptian'
  | 'UmmAlQura'
  | 'MuslimWorldLeague'
  | 'Karachi'
  | 'NorthAmerica'
  | 'Kuwait'
  | 'Qatar'
  | 'Dubai';

export interface UserLocation {
  lat: number;
  lng: number;
  cityName: string;
  calcMethod: CalcMethodId;
  locationLocked: boolean;
  timeZone?: string;
}

export interface PrayerOption {
  id: PrayerOptionId;
  numberLabel: string;
  label: string;
  shortLabel: string;
  subLabel?: string;
  qualityTier: 'excellent' | 'good' | 'fair' | 'missed';
}

export interface PrayerScheduleItem {
  key: PrayerKey;
  arabicName: string;
  questionText: string;
  dateKey: string;
  adhanTimeMs: number;
  notificationTimeMs: number;
  exitTimeMs: number;
  adhanTimeLabel: string;
  notificationTimeLabel: string;
  exitTimeLabel: string;
  options: PrayerOption[];
}

export interface DailyPrayerSchedule {
  dateKey: string;
  sunriseTimeMs: number;
  sunriseTimeLabel: string;
  prayers: PrayerScheduleItem[];
}

export interface PrayerLogRecord {
  id: string;
  uid: string;
  dateKey: string;
  prayerKey: PrayerKey;
  optionId: PrayerOptionId;
  optionLabel: string;
  exitTimeLabel: string;
  respondedAtMs: number;
  memberName?: string;
  familyId?: string;
}

export type NotificationLifecycleStatus =
  | 'scheduled'
  | 'awaiting_response_1'
  | 'waiting_retry'
  | 'awaiting_response_2'
  | 'responded';

export interface PrayerNotificationEntry {
  key: string; // `${dateKey}_${prayerKey}`
  dateKey: string;
  prayerKey: PrayerKey;
  status: NotificationLifecycleStatus;
  firstSentAtMs?: number;
  retryAtMs?: number;
  secondSentAtMs?: number;
  lastSurfacedAtMs?: number;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  mode: 'solo' | 'family';
  familyId: string;
  cityName: string;
  lat: number;
  lng: number;
  calcMethod: CalcMethodId;
  locationLocked: boolean;
}

export interface FamilyGroupData {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
}

export interface FamilyMemberData {
  uid: string;
  familyId: string;
  displayName: string;
  role: 'owner' | 'member';
}

export type AuditPeriod = 'weekly' | 'monthly' | 'yearly';
