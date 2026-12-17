import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  RotateCcw,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AppCustomizationConfig,
  CustomizationRevision,
} from '../types/customization';

interface OwnerStudioViewProps {
  appConfig: AppCustomizationConfig;
  revisions: CustomizationRevision[];
  ownerToken: string | null;
  onTokenChange: (token: string | null) => void;
  onConfigUpdated: (
    nextConfig: AppCustomizationConfig,
    nextRevisions: CustomizationRevision[],
  ) => void;
}

type OwnerAuthMode = 'loading' | 'env' | 'claimed' | 'needs_claim';

const WEEKDAY_NAMES_AR = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const QUICK_COMMANDS: Array<{ label: string; command: string }> = [
  {
    label: 'إضافة متابعة السنن والأذكار',
    command:
      'أضف في الشاشة الرئيسية أقسام متابعة يومية تفاعلية لكل من: السنن الرواتب (١٢ ركعة)، وأذكار الصباح والمساء (مرتين يومياً)، وورد القرآن اليومي.',
  },
  {
    label: 'تطوير المظهر والرسالة الترحيبية',
    command:
      'غيّر اللون الأساسي للتطبيق إلى الأزرق الهادئ #1E4D8C وأضف رسالة إيمانية محفزة في الرئيسية عن فضل المحافظة على الصلاة في وقتها.',
  },
  {
    label: 'تعديل توقيت التنبيه والتكرار',
    command:
      'اجعل تنبيه الصلاة يظهر بعد الأذان بـ ٣٠ دقيقة، وإعادة الإرسال بعد ٢٠ دقيقة عند عدم الرد خلال ٥ دقائق.',
  },
];

function formatHourAr(hour24: number): string {
  const period = hour24 >= 12 ? 'مساءً' : 'صباحاً';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${h12}:00 ${period}`;
}

function formatMinutesAr(minutes: number): string {
  if (minutes === 1) return 'دقيقة واحدة';
  if (minutes === 2) return 'دقيقتان';
  if (minutes >= 3 && minutes <= 10) return `${minutes} دقائق`;
  return `${minutes} دقيقة`;
}

export const OwnerStudioView: React.FC<OwnerStudioViewProps> = ({
  appConfig,
  revisions,
  ownerToken,
  onTokenChange,
  onConfigUpdated,
}) => {
  const [authMode, setAuthMode] = useState<OwnerAuthMode>('loading');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [command, setCommand] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/owner/status');
        if (!res.ok) throw new Error('status_error');
        const data = (await res.json()) as {
          configured?: boolean;
          mode?: 'env' | 'claimed' | 'needs_claim';
        };
        if (active) {
          setAuthMode(data.mode ?? 'claimed');
        }
      } catch {
        if (active) {
          setAuthMode('claimed');
        }
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleUnlockOrClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = passcode.trim();
    if (cleaned.length < 4) {
      setAuthError('يرجى إدخال الكود السري للمالك (٤ أرقام على الأقل).');
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    const endpoint =
      authMode === 'needs_claim' ? '/api/owner/claim' : '/api/owner/unlock';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        mode?: 'env' | 'claimed';
        error?: string;
      };

      if (!res.ok || !data.token) {
        setAuthError(data.error || 'تعذر التحقق من الكود السري.');
        return;
      }

      if (data.mode) {
        setAuthMode(data.mode);
      }
      setPasscode('');
      onTokenChange(data.token);
    } catch {
      setAuthError('تعذر الاتصال بالخادم للتحقق من الكود السري.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRunAiCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerToken) return;
    const trimmed = command.trim();
    if (!trimmed) {
      setActionError('اكتب الأمر الذي تريد من الذكاء الاصطناعي تنفيذه أولاً.');
      return;
    }

    setAiLoading(true);
    setActionError(null);
    setLastSummary(null);

    try {
      const res = await fetch('/api/owner/ai-modify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ command: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        summaryAr?: string;
        config?: AppCustomizationConfig;
        revisions?: CustomizationRevision[];
        error?: string;
      };

      if (res.status === 401) {
        onTokenChange(null);
        setAuthError(data.error || 'انتهت جلسة المالك، يرجى إدخال الكود السري مجدداً.');
        return;
      }

      if (!res.ok || !data.config) {
        setActionError(data.error || 'تعذر تنفيذ التعديل بالذكاء الاصطناعي.');
        return;
      }

      onConfigUpdated(data.config, data.revisions ?? revisions);
      setLastSummary(data.summaryAr || 'تم تنفيذ التعديل بنجاح وتحديث التطبيق مباشرة.');
      setCommand('');
    } catch {
      setActionError('حدث خطأ أثناء الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRollback = async (revisionId: string) => {
    if (!ownerToken) return;
    setAiLoading(true);
    setActionError(null);
    try {
      const res = await fetch('/api/owner/rollback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ revisionId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        config?: AppCustomizationConfig;
        revisions?: CustomizationRevision[];
        error?: string;
      };
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      if (!res.ok || !data.config) {
        setActionError(data.error || 'تعذر استرجاع هذه النسخة.');
        return;
      }
      onConfigUpdated(data.config, data.revisions ?? revisions);
      setLastSummary('تم استرجاع النسخة المختارة وتطبيقها فوراً.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!ownerToken) return;
    setAiLoading(true);
    setActionError(null);
    try {
      const res = await fetch('/api/owner/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        config?: AppCustomizationConfig;
        revisions?: CustomizationRevision[];
        error?: string;
      };
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      if (!res.ok || !data.config) {
        setActionError(data.error || 'تعذر استعادة الإعدادات الافتراضية.');
        return;
      }
      onConfigUpdated(data.config, data.revisions ?? revisions);
      setLastSummary('تمت استعادة جميع إعدادات التطبيق إلى الحالة الافتراضية.');
    } catch {
      setActionError('تعذر الاتصال بالخادم.');
    } finally {
      setAiLoading(false);
    }
  };

  // Locked Gate Screen
  if (!ownerToken) {
    const isClaimMode = authMode === 'needs_claim';
    return (
      <div className="max-w-lg mx-auto py-6 sm:py-10">
        <section
          aria-labelledby="owner-gate-heading"
          className="rounded-3xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#0F6E52] dark:text-[#25A67E]" />
            </div>
            <div className="space-y-1">
              <h1
                id="owner-gate-heading"
                className="text-xl font-bold text-[#17201C] dark:text-[#EDF2EF]"
              >
                {isClaimMode
                  ? 'تهيئة الكود السري للمالك لأول مرة'
                  : 'قسم التعديل — خاص بالمالك'}
              </h1>
              <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
                {isClaimMode
                  ? 'هذا القسم محمي ولا يفتح إلا بكود المالك السري. أدخل الكود السري المعتمد لحفظه وتفعيل المهندس الذكي لتطوير التطبيق.'
                  : 'أدخل الكود السري للمالك لفتح الذكاء الاصطناعي المستقل المسؤول عن تعديل وتطوير التطبيق بأوامرك.'}
              </p>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              data-testid="owner-auth-error"
              className="rounded-2xl bg-[#FDF6EC] dark:bg-[#241C11] border border-[#E7D4B5] dark:border-[#49371E] p-3.5 text-xs font-medium text-[#7B4F12] dark:text-[#F0C178]"
            >
              {authError}
            </div>
          )}

          <form onSubmit={(e) => void handleUnlockOrClaim(e)} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="owner-passcode-input"
                className="block text-xs font-semibold text-[#17201C] dark:text-[#EDF2EF]"
              >
                {isClaimMode ? 'تعيين الكود السري للمالك' : 'الكود السري للمالك'}
              </label>
              <div className="relative flex items-center">
                <input
                  id="owner-passcode-input"
                  data-testid="owner-passcode-input"
                  type={showPasscode ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  minLength={4}
                  maxLength={32}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••"
                  disabled={authMode === 'loading' || authLoading}
                  className="w-full min-h-[48px] pl-12 pr-4 rounded-2xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-base font-mono-nums tracking-widest text-center text-[#17201C] dark:text-[#EDF2EF] focus:outline-none focus:border-[#0F6E52]"
                />
                <button
                  type="button"
                  aria-label={showPasscode ? 'إخفاء الكود' : 'إظهار الكود'}
                  onClick={() => setShowPasscode((prev) => !prev)}
                  className="absolute left-1.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5A6861] dark:text-[#9AA8A1] hover:text-[#17201C] dark:hover:text-[#EDF2EF] cursor-pointer"
                >
                  {showPasscode ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              data-testid="owner-unlock-submit"
              disabled={authMode === 'loading' || authLoading}
              className="w-full min-h-[48px] rounded-2xl bg-[#0F6E52] text-white text-sm font-semibold hover:bg-[#0C5A43] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {authLoading
                  ? 'جارٍ التحقق...'
                  : isClaimMode
                    ? 'حفظ الكود وفتح قسم التعديل'
                    : 'فتح قسم التعديل'}
              </span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  // Unlocked Owner AI Studio
  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <section className="rounded-3xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: appConfig.accentColor }}
          >
            <Bot className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
              قسم التعديل — المهندس الذكي المستقل
            </h1>
            <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
              ألقِ أوامرك بالعربية ليقوم الذكاء الاصطناعي المستقل بتطوير التطبيق وتعديله فوراً مع سجل نسخ قابل للاسترجاع.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleResetDefaults()}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-semibold text-[#5A6861] dark:text-[#9AA8A1] hover:text-[#17201C] dark:hover:text-[#EDF2EF] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>

          <button
            type="button"
            data-testid="owner-lock-button"
            onClick={() => onTokenChange(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#17201C] dark:bg-[#232E2B] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-90"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>قفل القسم</span>
          </button>
        </div>
      </section>

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDF6EC] dark:bg-[#241C11] border border-[#E7D4B5] dark:border-[#49371E] p-4 text-xs font-medium text-[#7B4F12] dark:text-[#F0C178]"
        >
          {actionError}
        </div>
      )}

      {lastSummary && (
        <div
          role="status"
          className="rounded-2xl bg-[#EEF7F3] dark:bg-[#11251E] border border-[#BCE0D1] dark:border-[#1E4739] p-4 flex items-start gap-2.5 text-xs font-medium text-[#0F6E52] dark:text-[#6EE7B7]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{lastSummary}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* AI Command Input */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#17201C] dark:text-[#EDF2EF]">
            إصدار أمر تطوير للذكاء الاصطناعي
          </h2>

          <form onSubmit={(e) => void handleRunAiCommand(e)} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="owner-ai-command"
                className="block text-xs font-medium text-[#5A6861] dark:text-[#9AA8A1]"
              >
                اكتب ما تريد إضافته أو تغييره في التطبيق (الألوان، العناوين، مواقيت الإشعار، السنن والأذكار، الجرد):
              </label>
              <textarea
                id="owner-ai-command"
                data-testid="owner-ai-command"
                rows={4}
                maxLength={1000}
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="مثال: أضف قسم متابعة للسنن الرواتب وأذكار الصباح والمساء في الصفحة الرئيسية، واجعل رسالة التذكير: حافظ على صلاتك يبارك الله في يومك."
                className="w-full rounded-2xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] p-4 text-sm text-[#17201C] dark:text-[#EDF2EF] leading-relaxed focus:outline-none focus:border-[#0F6E52]"
              />
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#5A6861] dark:text-[#9AA8A1]">
                أوامر سريعة جاهزة للتعبئة:
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_COMMANDS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setCommand(item.command)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-xs font-medium text-[#17201C] dark:text-[#EDF2EF] hover:border-[#0F6E52] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              data-testid="owner-ai-submit"
              disabled={aiLoading}
              style={{ backgroundColor: appConfig.accentColor }}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {aiLoading ? 'جارٍ تنفيذ التعديل بالذكاء الاصطناعي...' : 'تنفيذ التعديل الآن'}
              </span>
            </button>
          </form>
        </section>

        {/* Active Settings Summary */}
        <aside className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2 text-[#17201C] dark:text-[#EDF2EF]">
            <SlidersHorizontal className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>الإعدادات النشطة حالياً</span>
          </h2>

          <dl className="divide-y divide-[#E6E2D8] dark:divide-[#232E2B] text-xs">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">اسم التطبيق</dt>
              <dd className="font-semibold text-[#17201C] dark:text-[#EDF2EF]">
                {appConfig.appTitle}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">اللون الأساسي</dt>
              <dd className="flex items-center gap-2 font-mono-nums">
                <span
                  className="w-4 h-4 rounded-md border border-black/10"
                  style={{ backgroundColor: appConfig.accentColor }}
                />
                <span>{appConfig.accentColor}</span>
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">تأخير الإشعار بعد الأذان</dt>
              <dd className="font-semibold font-mono-nums">
                {formatMinutesAr(appConfig.notificationDelayMinutes)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">مهلة انتظار الرد</dt>
              <dd className="font-semibold font-mono-nums">
                {formatMinutesAr(appConfig.noResponseTimeoutMinutes)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">إعادة الإرسال عند عدم الرد</dt>
              <dd className="font-semibold font-mono-nums">
                بعد {formatMinutesAr(appConfig.retryDelayMinutes)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">موعد الجرد الأسبوعي</dt>
              <dd className="font-semibold font-mono-nums">
                {WEEKDAY_NAMES_AR[appConfig.weeklyAuditDay] ?? 'الخميس'} ·{' '}
                {formatHourAr(appConfig.weeklyAuditHour)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#5A6861] dark:text-[#9AA8A1]">أقسام المتابعة الإضافية</dt>
              <dd className="font-semibold font-mono-nums">
                {appConfig.customTrackers.length} أقسام
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Revision History */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold flex items-center gap-2 text-[#17201C] dark:text-[#EDF2EF]">
            <History className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>سجل تعديلات الذكاء الاصطناعي</span>
          </h2>
          <span className="text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
            {revisions.length} تعديل
          </span>
        </div>

        {revisions.length === 0 ? (
          <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            لم تُنفَّذ تعديلات بعد. كل أمر ترسله سيُحفظ هنا كنسخة يمكن استرجاعها في أي وقت.
          </p>
        ) : (
          <div className="divide-y divide-[#E6E2D8] dark:divide-[#232E2B]">
            {revisions.map((rev) => (
              <div
                key={rev.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-[#17201C] dark:text-[#EDF2EF]">
                    {rev.command}
                  </div>
                  <div className="text-xs text-[#0F6E52] dark:text-[#25A67E]">
                    {rev.summaryAr}
                  </div>
                  <div className="text-[11px] text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
                    {new Intl.DateTimeFormat('ar-EG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(rev.timestampMs))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleRollback(rev.id)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-medium text-[#17201C] dark:text-[#EDF2EF] hover:border-[#0F6E52] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  استرجاع هذه النسخة
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
