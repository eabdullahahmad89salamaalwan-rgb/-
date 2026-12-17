import type {
  AuditPeriod,
  PrayerKey,
  PrayerLogRecord,
  PrayerOptionId,
} from '../types/prayer';
import { formatDateKey, PRAYER_NAMES_AR } from './prayerTimes';

export interface AuditRange {
  period: AuditPeriod;
  title: string;
  subtitle: string;
  startKey: string;
  endKey: string;
  expectedPrayersPerUser: number;
}

export interface OptionBreakdown {
  optionId: PrayerOptionId;
  label: string;
  count: number;
}

export interface PrayerAuditRow {
  prayerKey: PrayerKey;
  arabicName: string;
  totalLogged: number;
  mosqueCount: number;
  jamaahCount: number;
  soloOnTimeCount: number;
  afterExitCount: number;
}

export interface MemberAuditSummary {
  uid: string;
  memberName: string;
  totalLogged: number;
  mosqueCount: number;
  jamaahCount: number;
  soloOnTimeCount: number;
  afterExitCount: number;
  commitmentPercent: number;
}

export interface FajrAuditBreakdown {
  totalLogged: number;
  mosqueCount: number;
  homeJamaahCount: number;
  beforeSunriseSoloCount: number;
  afterSunriseCount: number;
}

export interface StandardPrayerAuditRow {
  prayerKey: Exclude<PrayerKey, 'fajr'>;
  arabicName: string;
  totalLogged: number;
  mosqueFirstCount: number;
  mosqueSecondCount: number;
  homeJamaahCount: number;
  homeSoloCount: number;
  afterExitCount: number;
}

export interface AuditSummaryResult {
  range: AuditRange;
  totalLogged: number;
  mosqueCount: number;
  jamaahCount: number;
  soloOnTimeCount: number;
  afterExitCount: number;
  onTimePercent: number;
  byPrayer: PrayerAuditRow[];
  fajrBreakdown: FajrAuditBreakdown;
  standardPrayers: StandardPrayerAuditRow[];
  byMember: MemberAuditSummary[];
}

export function getAuditRange(
  period: AuditPeriod,
  referenceDate: Date = new Date(),
): AuditRange {
  const d = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );

  if (period === 'weekly') {
    // Week cycle ending Thursday 9:00 PM: Friday (day 5) -> Thursday (day 4)
    const dayOfWeek = d.getDay(); // Sun=0..Thu=4, Fri=5, Sat=6
    const daysSinceFriday = (dayOfWeek - 5 + 7) % 7;
    const friday = new Date(d);
    friday.setDate(d.getDate() - daysSinceFriday);
    const thursday = new Date(friday);
    thursday.setDate(friday.getDate() + 6);

    return {
      period,
      title: 'الجرد الأسبوعي',
      subtitle: 'الجمعة إلى الخميس (موعد الجرد: الخميس ٩:٠٠ م)',
      startKey: formatDateKey(friday),
      endKey: formatDateKey(thursday),
      expectedPrayersPerUser: 35,
    };
  }

  if (period === 'monthly') {
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const monthName = new Intl.DateTimeFormat('ar-EG', {
      month: 'long',
      year: 'numeric',
    }).format(d);

    return {
      period,
      title: 'الجرد الشهري',
      subtitle: monthName,
      startKey: formatDateKey(start),
      endKey: formatDateKey(end),
      expectedPrayersPerUser: end.getDate() * 5,
    };
  }

  // yearly
  const start = new Date(d.getFullYear(), 0, 1);
  const end = new Date(d.getFullYear(), 11, 31);
  const isLeap =
    (d.getFullYear() % 4 === 0 && d.getFullYear() % 100 !== 0) ||
    d.getFullYear() % 400 === 0;

  return {
    period,
    title: 'الجرد السنوي',
    subtitle: `عام ${d.getFullYear()}`,
    startKey: formatDateKey(start),
    endKey: formatDateKey(end),
    expectedPrayersPerUser: (isLeap ? 366 : 365) * 5,
  };
}

export function classifyOption(optionId: PrayerOptionId): 'mosque' | 'jamaah' | 'solo' | 'missed' {
  switch (optionId) {
    case 'fajr_mosque':
    case 'mosque_first':
    case 'mosque_second':
      return 'mosque';
    case 'fajr_home_jamaah':
    case 'home_jamaah':
      return 'jamaah';
    case 'fajr_before_sunrise_solo':
    case 'home_solo':
      return 'solo';
    case 'fajr_after_sunrise':
    case 'after_exit':
    default:
      return 'missed';
  }
}

export function computeAuditSummary(
  logs: PrayerLogRecord[],
  range: AuditRange,
): AuditSummaryResult {
  const filtered = logs.filter(
    (log) => log.dateKey >= range.startKey && log.dateKey <= range.endKey,
  );

  const prayerOrder: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const prayerMap = new Map<PrayerKey, PrayerAuditRow>();
  for (const key of prayerOrder) {
    prayerMap.set(key, {
      prayerKey: key,
      arabicName: PRAYER_NAMES_AR[key],
      totalLogged: 0,
      mosqueCount: 0,
      jamaahCount: 0,
      soloOnTimeCount: 0,
      afterExitCount: 0,
    });
  }

  const memberMap = new Map<string, MemberAuditSummary>();

  let mosqueCount = 0;
  let jamaahCount = 0;
  let soloOnTimeCount = 0;
  let afterExitCount = 0;

  for (const log of filtered) {
    const category = classifyOption(log.optionId);
    const pRow = prayerMap.get(log.prayerKey);
    if (pRow) {
      pRow.totalLogged += 1;
      if (category === 'mosque') pRow.mosqueCount += 1;
      else if (category === 'jamaah') pRow.jamaahCount += 1;
      else if (category === 'solo') pRow.soloOnTimeCount += 1;
      else pRow.afterExitCount += 1;
    }

    if (category === 'mosque') mosqueCount += 1;
    else if (category === 'jamaah') jamaahCount += 1;
    else if (category === 'solo') soloOnTimeCount += 1;
    else afterExitCount += 1;

    const existingMember = memberMap.get(log.uid) ?? {
      uid: log.uid,
      memberName: log.memberName || 'عضو الأسرة',
      totalLogged: 0,
      mosqueCount: 0,
      jamaahCount: 0,
      soloOnTimeCount: 0,
      afterExitCount: 0,
      commitmentPercent: 0,
    };

    existingMember.totalLogged += 1;
    if (log.memberName) existingMember.memberName = log.memberName;
    if (category === 'mosque') existingMember.mosqueCount += 1;
    else if (category === 'jamaah') existingMember.jamaahCount += 1;
    else if (category === 'solo') existingMember.soloOnTimeCount += 1;
    else existingMember.afterExitCount += 1;

    memberMap.set(log.uid, existingMember);
  }

  const totalLogged = filtered.length;
  const onTimeTotal = mosqueCount + jamaahCount + soloOnTimeCount;
  const onTimePercent =
    totalLogged > 0 ? Math.round((onTimeTotal / totalLogged) * 100) : 0;

  const byMember = Array.from(memberMap.values())
    .map((m) => ({
      ...m,
      commitmentPercent:
        m.totalLogged > 0
          ? Math.round(
              ((m.mosqueCount + m.jamaahCount + m.soloOnTimeCount) /
                m.totalLogged) *
                100,
            )
          : 0,
    }))
    .sort((a, b) => b.mosqueCount - a.mosqueCount || b.totalLogged - a.totalLogged);

  const fajrBreakdown: FajrAuditBreakdown = {
    totalLogged: 0,
    mosqueCount: 0,
    homeJamaahCount: 0,
    beforeSunriseSoloCount: 0,
    afterSunriseCount: 0,
  };

  const standardOrder: Array<Exclude<PrayerKey, 'fajr'>> = [
    'dhuhr',
    'asr',
    'maghrib',
    'isha',
  ];
  const standardMap = new Map<Exclude<PrayerKey, 'fajr'>, StandardPrayerAuditRow>();
  for (const key of standardOrder) {
    standardMap.set(key, {
      prayerKey: key,
      arabicName: PRAYER_NAMES_AR[key],
      totalLogged: 0,
      mosqueFirstCount: 0,
      mosqueSecondCount: 0,
      homeJamaahCount: 0,
      homeSoloCount: 0,
      afterExitCount: 0,
    });
  }

  for (const log of filtered) {
    if (log.prayerKey === 'fajr') {
      fajrBreakdown.totalLogged += 1;
      if (log.optionId === 'fajr_mosque') fajrBreakdown.mosqueCount += 1;
      else if (log.optionId === 'fajr_home_jamaah') fajrBreakdown.homeJamaahCount += 1;
      else if (log.optionId === 'fajr_before_sunrise_solo') fajrBreakdown.beforeSunriseSoloCount += 1;
      else fajrBreakdown.afterSunriseCount += 1;
    } else {
      const sRow = standardMap.get(log.prayerKey);
      if (sRow) {
        sRow.totalLogged += 1;
        if (log.optionId === 'mosque_first') sRow.mosqueFirstCount += 1;
        else if (log.optionId === 'mosque_second') sRow.mosqueSecondCount += 1;
        else if (log.optionId === 'home_jamaah') sRow.homeJamaahCount += 1;
        else if (log.optionId === 'home_solo') sRow.homeSoloCount += 1;
        else sRow.afterExitCount += 1;
      }
    }
  }

  return {
    range,
    totalLogged,
    mosqueCount,
    jamaahCount,
    soloOnTimeCount,
    afterExitCount,
    onTimePercent,
    byPrayer: prayerOrder.map((k) => prayerMap.get(k)!),
    fajrBreakdown,
    standardPrayers: standardOrder.map((k) => standardMap.get(k)!),
    byMember,
  };
}
