import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase/config';
import {
  createFamilyGroup,
  ensureUserProfile,
  fetchFamilyGroup,
  joinFamilyGroupByCode,
  leaveFamilyGroup,
  savePrayerLogToFirestore,
  signInWithGoogle,
  signOutAccount,
  subscribeFamilyLogs,
  subscribeFamilyMembers,
  subscribePersonalLogs,
  updateUserProfileFields,
} from './firebase/prayerService';
import type {
  CalcMethodId,
  FamilyGroupData,
  FamilyMemberData,
  PrayerKey,
  PrayerLogRecord,
  PrayerOption,
  PrayerOptionId,
  PrayerScheduleItem,
  UserLocation,
  UserProfileData,
} from './types/prayer';
import type {
  AppCustomizationConfig,
  CustomizationRevision,
} from './types/customization';
import { DEFAULT_APP_CUSTOMIZATION } from './utils/appCustomization';
import {
  CITY_PRESETS,
  computeDailyPrayers,
  formatDateKey,
  type CityPreset,
} from './utils/prayerTimes';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePrayerNotifications } from './hooks/usePrayerNotifications';
import { AppShell, type AppTab } from './components/AppShell';
import { TodayView } from './components/TodayView';
import { FamilyView } from './components/FamilyView';
import { AuditView } from './components/AuditView';
import { SettingsView } from './components/SettingsView';
import { OwnerStudioView } from './components/OwnerStudioView';
import { PrayerPromptOverlay } from './components/PrayerPromptOverlay';
import { OnboardingSheet } from './components/OnboardingSheet';
import { ErrorBoundary } from './components/ErrorBoundary';

const LOCAL_LOGS_KEY = 'rafiq_salah_local_logs_v1';
const LOCAL_LOCATION_KEY = 'rafiq_salah_location_v1';
const LOCAL_THEME_KEY = 'rafiq_salah_theme_v1';

const DEFAULT_LOCATION: UserLocation = {
  lat: CITY_PRESETS[0].lat,
  lng: CITY_PRESETS[0].lng,
  cityName: CITY_PRESETS[0].cityName,
  calcMethod: CITY_PRESETS[0].calcMethod,
  locationLocked: false,
  timeZone: CITY_PRESETS[0].timeZone,
};

function loadLocalLocation(): UserLocation {
  try {
    const raw = localStorage.getItem(LOCAL_LOCATION_KEY);
    if (!raw) return DEFAULT_LOCATION;
    return { ...DEFAULT_LOCATION, ...(JSON.parse(raw) as Partial<UserLocation>) };
  } catch {
    return DEFAULT_LOCATION;
  }
}

function loadLocalLogs(): PrayerLogRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PrayerLogRecord[];
  } catch {
    return [];
  }
}

function findNearestPresetName(lat: number, lng: number): {
  cityName: string;
  calcMethod: CalcMethodId;
  timeZone?: string;
} {
  let best: CityPreset | null = null;
  let bestDist = Infinity;
  for (const c of CITY_PRESETS) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  if (best && bestDist < 1.2) {
    return { cityName: best.cityName, calcMethod: best.calcMethod, timeZone: best.timeZone };
  }
  return {
    cityName: `موقعي (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`,
    calcMethod: 'Egyptian',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

function AppContent() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);

  const [location, setLocation] = useState<UserLocation>(() => loadLocalLocation());
  const [localLogs, setLocalLogs] = useState<PrayerLogRecord[]>(() => loadLocalLogs());
  const [cloudPersonalLogs, setCloudPersonalLogs] = useState<PrayerLogRecord[]>([]);
  const [familyGroup, setFamilyGroup] = useState<FamilyGroupData | null>(null);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberData[]>([]);
  const [familyLogs, setFamilyLogs] = useState<PrayerLogRecord[]>([]);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [appConfig, setAppConfig] = useState<AppCustomizationConfig>(
    DEFAULT_APP_CUSTOMIZATION,
  );
  const [revisions, setRevisions] = useState<CustomizationRevision[]>([]);
  const [ownerToken, setOwnerToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAppConfig = async () => {
      try {
        const res = await fetch('/api/app-config');
        if (!res.ok) return;
        const data = (await res.json()) as {
          config?: AppCustomizationConfig;
          revisions?: CustomizationRevision[];
        };
        if (active && data.config) {
          setAppConfig(data.config);
          setRevisions(Array.isArray(data.revisions) ? data.revisions : []);
        }
      } catch {
        // Fallback to default config silently
      }
    };
    void loadAppConfig();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (appConfig.appTitle) {
      document.title = appConfig.appTitle;
    }
  }, [appConfig.appTitle]);

  const autostartSkip = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [onboardingDone, setOnboardingDone] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      if (new URLSearchParams(window.location.search).get('autostart') === '1') {
        return true;
      }
    }
    return loadLocalLocation().locationLocked;
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(LOCAL_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [isDark]);

  // Persist local location
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_LOCATION_KEY, JSON.stringify(location));
    } catch {
      // Ignore
    }
  }, [location]);

  // Persist local logs
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(localLogs));
    } catch {
      // Ignore
    }
  }, [localLogs]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const loaded = await ensureUserProfile(nextUser, loadLocalLocation());
          setProfile(loaded);
          if (loaded.locationLocked) {
            setLocation({
              lat: loaded.lat,
              lng: loaded.lng,
              cityName: loaded.cityName,
              calcMethod: loaded.calcMethod,
              locationLocked: loaded.locationLocked,
            });
            setOnboardingDone(true);
          }
          if (loaded.familyId) {
            const grp = await fetchFamilyGroup(loaded.familyId);
            setFamilyGroup(grp);
          } else {
            setFamilyGroup(null);
          }
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setCloudPersonalLogs([]);
        setFamilyGroup(null);
        setFamilyMembers([]);
        setFamilyLogs([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const currentYearPrefix = String(new Date().getFullYear());
  const uid = user?.uid;
  const activeFamilyId = profile?.mode === 'family' ? profile.familyId : '';

  // Subscribe to personal logs when signed in
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribePersonalLogs(uid, currentYearPrefix, setCloudPersonalLogs);
  }, [authReady, uid, currentYearPrefix]);

  // Subscribe to family members & logs when in family mode
  useEffect(() => {
    if (!authReady || !uid || !activeFamilyId) {
      setFamilyMembers([]);
      setFamilyLogs([]);
      return;
    }
    const unsubMembers = subscribeFamilyMembers(activeFamilyId, setFamilyMembers);
    const unsubLogs = subscribeFamilyLogs(
      activeFamilyId,
      currentYearPrefix,
      setFamilyLogs,
    );
    return () => {
      unsubMembers();
      unsubLogs();
    };
  }, [authReady, uid, activeFamilyId, currentYearPrefix]);

  const personalLogs = user ? cloudPersonalLogs : localLogs;
  const displayName =
    profile?.displayName || user?.displayName || 'مصلّي';

  // Compute today's schedule
  const [dayTick, setDayTick] = useState(() => formatDateKey(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => {
      const nextKey = formatDateKey(new Date());
      setDayTick((prev) => (prev === nextKey ? prev : nextKey));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const schedule = useMemo(() => {
    const resolvedTz =
      location.timeZone ||
      CITY_PRESETS.find((c) => c.cityName === location.cityName)?.timeZone;
    return computeDailyPrayers(
      new Date(),
      { lat: location.lat, lng: location.lng },
      location.calcMethod,
      resolvedTz,
      {
        notificationDelayMinutes: appConfig.notificationDelayMinutes,
        fajrQuestionOverride: appConfig.fajrQuestionOverride,
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    location.lat,
    location.lng,
    location.calcMethod,
    location.timeZone,
    location.cityName,
    dayTick,
    appConfig.notificationDelayMinutes,
    appConfig.fajrQuestionOverride,
  ]);

  const todayLogs = useMemo(
    () => personalLogs.filter((l) => l.dateKey === schedule.dateKey),
    [personalLogs, schedule.dateKey],
  );

  const familyLogsToday = useMemo(
    () => familyLogs.filter((l) => l.dateKey === schedule.dateKey),
    [familyLogs, schedule.dateKey],
  );

  const handleSelectOption = useCallback(
    async (prayer: PrayerScheduleItem, option: PrayerOption) => {
      const respondedAtMs = Date.now();
      const newRecord: PrayerLogRecord = {
        id: `${prayer.dateKey}_${prayer.key}`,
        uid: user?.uid || 'local',
        dateKey: prayer.dateKey,
        prayerKey: prayer.key,
        optionId: option.id,
        optionLabel: option.label,
        exitTimeLabel: prayer.exitTimeLabel,
        respondedAtMs,
        memberName: displayName,
      };

      // Update local state optimistically
      setLocalLogs((prev) => {
        const filtered = prev.filter((item) => item.id !== newRecord.id);
        return [newRecord, ...filtered];
      });

      if (user) {
        await savePrayerLogToFirestore({
          uid: user.uid,
          memberName: displayName,
          familyId: activeFamilyId,
          log: {
            dateKey: prayer.dateKey,
            prayerKey: prayer.key,
            optionId: option.id,
            optionLabel: option.label,
            exitTimeLabel: prayer.exitTimeLabel,
            respondedAtMs,
          },
        });
      }
    },
    [user, displayName, activeFamilyId],
  );

  const handleSelectFromNotification = useCallback(
    (prayerKey: PrayerKey, optionId: PrayerOptionId) => {
      const prayer = schedule.prayers.find((p) => p.key === prayerKey);
      const opt = prayer?.options.find((o) => o.id === optionId);
      if (prayer && opt) {
        void handleSelectOption(prayer, opt);
      }
    },
    [schedule.prayers, handleSelectOption],
  );

  const {
    notifStates,
    activePrompt,
    weeklyAuditAlertWeek,
    permissionState,
    requestNotificationPermission,
    openPromptForPrayer,
    triggerTestNotification,
    dismissPrompt,
    acknowledgeWeeklyAudit,
  } = usePrayerNotifications({
    schedule,
    todayLogs,
    enabled: onboardingDone || autostartSkip,
    customization: {
      noResponseTimeoutMinutes: appConfig.noResponseTimeoutMinutes,
      retryDelayMinutes: appConfig.retryDelayMinutes,
      weeklyAuditDay: appConfig.weeklyAuditDay,
      weeklyAuditHour: appConfig.weeklyAuditHour,
    },
    onSelectFromNotification: handleSelectFromNotification,
  });

  // Handle URL launch from Service Worker notification click
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const pKey = params.get('promptPrayer') as PrayerKey | null;
    const optId = params.get('promptOption') as PrayerOptionId | null;
    if (!pKey) return;
    const target = schedule.prayers.find((p) => p.key === pKey);
    if (!target) return;
    if (optId) {
      const opt = target.options.find((o) => o.id === optId);
      if (opt) {
        void handleSelectOption(target, opt);
      }
    } else {
      openPromptForPrayer(target, 'after_45_min');
    }
    window.history.replaceState({}, '', '/');
  }, [schedule.prayers, handleSelectOption, openPromptForPrayer]);

  const handleDetectGpsOnce = async () => {
    if (!('geolocation' in navigator)) {
      setGpsError('المتصفح لا يدعم تحديد الموقع، يمكنك اختيار المدينة يدوياً.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 86400_000,
        });
      });

      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const nearest = findNearestPresetName(lat, lng);
      const nextLoc: UserLocation = {
        lat,
        lng,
        cityName: nearest.cityName,
        calcMethod: nearest.calcMethod,
        locationLocked: true,
        timeZone: nearest.timeZone,
      };
      setLocation(nextLoc);
      if (user) {
        await updateUserProfileFields(user.uid, nextLoc);
      }
    } catch {
      setGpsError(
        'تعذر الوصول لموقع GPS الآن. يمكنك اختيار مدينتك يدوياً من القائمة أدناه.',
      );
    } finally {
      setGpsLoading(false);
    }
  };

  const handleSelectPresetCity = (preset: CityPreset) => {
    const nextLoc: UserLocation = {
      lat: preset.lat,
      lng: preset.lng,
      cityName: preset.cityName,
      calcMethod: preset.calcMethod,
      locationLocked: true,
      timeZone: preset.timeZone,
    };
    setLocation(nextLoc);
    if (user) {
      void updateUserProfileFields(user.uid, nextLoc);
    }
  };

  const handleChangeCalcMethod = (calcMethod: CalcMethodId) => {
    setLocation((prev) => ({ ...prev, calcMethod }));
    if (user) {
      void updateUserProfileFields(user.uid, { calcMethod });
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'تعذر إتمام تسجيل الدخول. تأكد من السماح بالنوافذ المنبثقة.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
  };

  const handleJoinFamily = async (code: string) => {
    if (!user) return;
    const grp = await joinFamilyGroupByCode(user.uid, displayName, code);
    setFamilyGroup(grp);
    setProfile((prev) =>
      prev ? { ...prev, mode: 'family', familyId: grp.id } : prev,
    );
  };

  const handleCreateFamily = async (familyName: string) => {
    if (!user) return;
    const grp = await createFamilyGroup(user.uid, displayName, familyName);
    setFamilyGroup(grp);
    setProfile((prev) =>
      prev ? { ...prev, mode: 'family', familyId: grp.id } : prev,
    );
  };

  const handleSwitchToSolo = async () => {
    if (!user) return;
    await updateUserProfileFields(user.uid, { mode: 'solo' });
    setProfile((prev) => (prev ? { ...prev, mode: 'solo' } : prev));
  };

  const handleLeaveFamily = async () => {
    if (!user || !profile?.familyId) return;
    await leaveFamilyGroup(user.uid, profile.familyId);
    setFamilyGroup(null);
    setProfile((prev) =>
      prev ? { ...prev, mode: 'solo', familyId: '' } : prev,
    );
  };

  const handleUpdateDisplayName = async (newName: string) => {
    if (!user) return;
    await updateUserProfileFields(user.uid, { displayName: newName });
    setProfile((prev) => (prev ? { ...prev, displayName: newName } : prev));
  };

  const handleCompleteOnboarding = (initialMode: 'solo' | 'join' | 'create') => {
    setLocation((prev) => ({ ...prev, locationLocked: true }));
    if (user) {
      void updateUserProfileFields(user.uid, { locationLocked: true });
    }
    setOnboardingDone(true);
    if (initialMode === 'join' || initialMode === 'create') {
      setActiveTab('family');
    }
  };

  const activePromptCurrentLog = activePrompt
    ? todayLogs.find((l) => l.prayerKey === activePrompt.prayer.key)
    : undefined;

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      user={user}
      displayName={displayName}
      onSignIn={() => void handleSignIn()}
      onSignOut={() => void handleSignOut()}
      isOnline={isOnline}
      appTitle={appConfig.appTitle}
      accentColor={appConfig.accentColor}
    >
      {authError && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FDF6EC] dark:bg-[#241C11] border border-[#E7D4B5] dark:border-[#49371E] p-3 text-xs text-[#7B4F12] dark:text-[#F0C178]"
        >
          {authError}
        </div>
      )}

      {activeTab === 'today' && (
        <TodayView
          schedule={schedule}
          location={location}
          todayLogs={todayLogs}
          familyLogsToday={familyLogsToday}
          familyGroup={familyGroup}
          familyMembers={familyMembers}
          mode={profile?.mode ?? 'solo'}
          notifStates={notifStates}
          permissionState={permissionState}
          weeklyAuditAlertWeek={weeklyAuditAlertWeek}
          appConfig={appConfig}
          onAcknowledgeWeeklyAudit={acknowledgeWeeklyAudit}
          onRequestNotifications={requestNotificationPermission}
          onOpenPrayerPrompt={(prayer) => openPromptForPrayer(prayer, 'after_45_min')}
          onTriggerTestNotification={triggerTestNotification}
          onNavigateToTab={setActiveTab}
        />
      )}

      {activeTab === 'family' && (
        <FamilyView
          user={user}
          mode={profile?.mode ?? 'solo'}
          familyGroup={familyGroup}
          familyMembers={familyMembers}
          familyLogs={familyLogs}
          todayDateKey={schedule.dateKey}
          onSignIn={handleSignIn}
          onSwitchToSolo={handleSwitchToSolo}
          onJoinFamily={handleJoinFamily}
          onCreateFamily={handleCreateFamily}
          onLeaveFamily={handleLeaveFamily}
        />
      )}

      {activeTab === 'audits' && (
        <AuditView
          personalLogs={personalLogs}
          familyLogs={familyLogs}
          isFamilyMode={Boolean(profile?.mode === 'family' && familyGroup)}
          familyName={familyGroup?.name}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          user={user}
          displayName={displayName}
          location={location}
          permissionState={permissionState}
          isDark={isDark}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
          onToggleTheme={() => setIsDark((d) => !d)}
          onSignIn={handleSignIn}
          onUpdateDisplayName={handleUpdateDisplayName}
          onDetectGpsOnce={handleDetectGpsOnce}
          onSelectPresetCity={handleSelectPresetCity}
          onChangeCalcMethod={handleChangeCalcMethod}
          onRequestNotifications={requestNotificationPermission}
        />
      )}

      {activeTab === 'owner' && (
        <OwnerStudioView
          appConfig={appConfig}
          revisions={revisions}
          ownerToken={ownerToken}
          onTokenChange={setOwnerToken}
          onConfigUpdated={(nextConfig, nextRevisions) => {
            setAppConfig(nextConfig);
            setRevisions(nextRevisions);
          }}
        />
      )}

      {/* Priority Prayer Prompt Overlay */}
      {activePrompt && (
        <PrayerPromptOverlay
          prayer={activePrompt.prayer}
          reason={activePrompt.reason}
          triggeredAtMs={activePrompt.triggeredAtMs}
          selectedOptionId={activePromptCurrentLog?.optionId}
          notificationDelayMinutes={appConfig.notificationDelayMinutes}
          noResponseTimeoutMinutes={appConfig.noResponseTimeoutMinutes}
          retryDelayMinutes={appConfig.retryDelayMinutes}
          onSelectOption={(prayer, option) => {
            void handleSelectOption(prayer, option);
            dismissPrompt();
          }}
          onDismiss={dismissPrompt}
        />
      )}

      {/* First-launch Onboarding Sheet */}
      {!onboardingDone && (
        <OnboardingSheet
          location={location}
          permissionState={permissionState}
          onDetectGpsOnce={handleDetectGpsOnce}
          onSelectPresetCity={handleSelectPresetCity}
          onRequestNotifications={requestNotificationPermission}
          onComplete={handleCompleteOnboarding}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
