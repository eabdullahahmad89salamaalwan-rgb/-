import type {
  AppCustomizationConfig,
  CustomTrackerWidget,
} from '../types/customization';

export const DEFAULT_APP_CUSTOMIZATION: AppCustomizationConfig = {
  appTitle: 'رفيق الصلاة',
  heroSubtitle: '',
  accentColor: '#0F6E52',
  notificationDelayMinutes: 45,
  noResponseTimeoutMinutes: 5,
  retryDelayMinutes: 30,
  weeklyAuditDay: 4, // Thursday
  weeklyAuditHour: 21, // 9:00 PM
  fajrQuestionOverride: '',
  motivationalBanner: '',
  customTrackers: [],
  hideFamilyPulse: false,
};

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampText(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, maxLen);
  return cleaned;
}

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function sanitizeCustomTrackers(
  raw: unknown,
  fallback: CustomTrackerWidget[],
): CustomTrackerWidget[] {
  if (!Array.isArray(raw)) return fallback;
  const out: CustomTrackerWidget[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawId =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(rec.id)
        ? rec.id
        : `tracker_${out.length + 1}`;
    if (seen.has(rawId)) continue;
    const title = clampText(rec.title, 50, '');
    if (!title) continue;
    seen.add(rawId);
    out.push({
      id: rawId,
      title,
      description: clampText(rec.description, 120, ''),
      targetCount: clampInt(rec.targetCount, 1, 100, 1),
    });
  }
  return out;
}

export function sanitizeCustomizationConfig(
  raw: unknown,
  base: AppCustomizationConfig = DEFAULT_APP_CUSTOMIZATION,
): AppCustomizationConfig {
  if (!raw || typeof raw !== 'object') return { ...base };
  const r = raw as Record<string, unknown>;

  const appTitle = clampText(r.appTitle, 40, base.appTitle) || base.appTitle;

  return {
    appTitle,
    heroSubtitle:
      typeof r.heroSubtitle === 'string'
        ? clampText(r.heroSubtitle, 140, '')
        : base.heroSubtitle,
    accentColor: sanitizeHexColor(r.accentColor, base.accentColor),
    notificationDelayMinutes: clampInt(
      r.notificationDelayMinutes,
      1,
      120,
      base.notificationDelayMinutes,
    ),
    noResponseTimeoutMinutes: clampInt(
      r.noResponseTimeoutMinutes,
      1,
      60,
      base.noResponseTimeoutMinutes,
    ),
    retryDelayMinutes: clampInt(
      r.retryDelayMinutes,
      5,
      120,
      base.retryDelayMinutes,
    ),
    weeklyAuditDay: clampInt(r.weeklyAuditDay, 0, 6, base.weeklyAuditDay),
    weeklyAuditHour: clampInt(r.weeklyAuditHour, 0, 23, base.weeklyAuditHour),
    fajrQuestionOverride:
      typeof r.fajrQuestionOverride === 'string'
        ? clampText(r.fajrQuestionOverride, 80, '')
        : base.fajrQuestionOverride,
    motivationalBanner:
      typeof r.motivationalBanner === 'string'
        ? clampText(r.motivationalBanner, 200, '')
        : base.motivationalBanner,
    customTrackers:
      r.customTrackers !== undefined
        ? sanitizeCustomTrackers(r.customTrackers, base.customTrackers)
        : base.customTrackers,
    hideFamilyPulse:
      typeof r.hideFamilyPulse === 'boolean'
        ? r.hideFamilyPulse
        : base.hideFamilyPulse,
  };
}
