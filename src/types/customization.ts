export interface CustomTrackerWidget {
  id: string;
  title: string;
  description: string;
  targetCount: number;
}

export interface AppCustomizationConfig {
  appTitle: string;
  heroSubtitle: string;
  accentColor: string;
  notificationDelayMinutes: number;
  noResponseTimeoutMinutes: number;
  retryDelayMinutes: number;
  weeklyAuditDay: number; // 0 (Sunday) .. 6 (Saturday), default 4 (Thursday)
  weeklyAuditHour: number; // 0 .. 23, default 21 (9 PM)
  fajrQuestionOverride: string;
  motivationalBanner: string;
  customTrackers: CustomTrackerWidget[];
  hideFamilyPulse: boolean;
}

export interface CustomizationRevision {
  id: string;
  command: string;
  summaryAr: string;
  timestampMs: number;
  config: AppCustomizationConfig;
}
