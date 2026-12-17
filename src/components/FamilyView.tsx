import React, { useState } from 'react';
import { Check, Copy, LogIn, PlusCircle, UserCheck, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FamilyGroupData,
  FamilyMemberData,
  PrayerKey,
  PrayerLogRecord,
} from '../types/prayer';
import { PRAYER_NAMES_AR } from '../utils/prayerTimes';

interface FamilyViewProps {
  user: User | null;
  mode: 'solo' | 'family';
  familyGroup: FamilyGroupData | null;
  familyMembers: FamilyMemberData[];
  familyLogs: PrayerLogRecord[];
  todayDateKey: string;
  onSignIn: () => Promise<void>;
  onSwitchToSolo: () => Promise<void>;
  onJoinFamily: (code: string) => Promise<void>;
  onCreateFamily: (familyName: string) => Promise<void>;
  onLeaveFamily: () => Promise<void>;
}

const PRAYERS_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const FamilyView: React.FC<FamilyViewProps> = ({
  user,
  mode,
  familyGroup,
  familyMembers,
  familyLogs,
  todayDateKey,
  onSignIn,
  onSwitchToSolo,
  onJoinFamily,
  onCreateFamily,
  onLeaveFamily,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [newFamilyName, setNewFamilyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    if (!familyGroup) return;
    try {
      await navigator.clipboard.writeText(familyGroup.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await onJoinFamily(joinCode);
      setJoinCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر الانضمام للأسرة');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await onCreateFamily(newFamilyName);
      setNewFamilyName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تكوين الأسرة');
    } finally {
      setBusy(false);
    }
  };

  const todayFamilyLogs = familyLogs.filter((l) => l.dateKey === todayDateKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
            مجموعة الأسرة والمتابعة المشتركة
          </h1>
          <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1]">
            اختر البقاء فردياً أو انضم بكود الأسرة ليظهر اختيار كل فرد للبقية مع الجرد الأسبوعي.
          </p>
        </div>
        {familyGroup && mode === 'family' && (
          <button
            type="button"
            onClick={() => void onSwitchToSolo()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap self-start cursor-pointer"
          >
            الانتقال للوضع الفردي مؤقتاً
          </button>
        )}
      </div>

      {!user && (
        <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#17201C] dark:text-[#EDF2EF]">
              سجّل دخولك لتفعيل مجموعة الأسرة وحفظ السجلات
            </h2>
            <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1] leading-relaxed">
              يتطلب إنشاء أسرة أو الدخول بكود الأسرة تسجيل الدخول بحساب جوجل لحفظ صلواتك ومزامنتها لحظياً مع بقية أفراد الأسرة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0F6E52] text-white text-sm font-semibold hover:bg-[#0C5A43] transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>تسجيل الدخول بحساب جوجل</span>
          </button>
        </div>
      )}

      {/* Active Family View */}
      {user && familyGroup && mode === 'family' ? (
        <div className="space-y-6">
          {/* Invite Code Card */}
          <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                المجموعة النشطة · {familyMembers.length} أفراد
              </div>
              <h2 className="text-xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
                {familyGroup.name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="px-4 py-2 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] font-mono-nums text-base font-bold tracking-wider text-[#0F6E52] dark:text-[#25A67E]">
                {familyGroup.id}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#0F6E52] text-white text-xs font-semibold hover:bg-[#0C5A43] whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'تم النسخ' : 'نسخ كود الأسرة'}</span>
              </button>
              <button
                type="button"
                onClick={() => void onLeaveFamily()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-medium text-[#9A3412] dark:text-[#FDBA74] hover:bg-black/5 dark:hover:bg-white/5 whitespace-nowrap cursor-pointer"
              >
                مغادرة الأسرة
              </button>
            </div>
          </div>

          {/* Today's Family Matrix */}
          <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] overflow-hidden">
            <div className="p-5 border-b border-[#E6E2D8] dark:border-[#232E2B] flex items-center justify-between gap-2">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F6E52] dark:text-[#25A67E]" />
                <span>اختيارات الأسرة لصلوات اليوم</span>
              </h3>
              <span className="text-xs font-mono-nums text-[#5A6861] dark:text-[#9AA8A1]">
                {todayDateKey}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-[#E6E2D8] dark:border-[#232E2B] bg-[#F8F7F4] dark:bg-[#111715] text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                    <th className="py-3 px-4 font-semibold">الفرد</th>
                    {PRAYERS_ORDER.map((pk) => (
                      <th key={pk} className="py-3 px-3 font-semibold whitespace-nowrap">
                        {PRAYER_NAMES_AR[pk]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8] dark:divide-[#232E2B]">
                  {familyMembers.map((member) => {
                    return (
                      <tr key={member.uid}>
                        <td className="py-3.5 px-4 font-semibold whitespace-nowrap">
                          {member.displayName}
                          {member.uid === user.uid && (
                            <span className="text-xs text-[#0F6E52] dark:text-[#25A67E] mr-1.5">
                              (أنت)
                            </span>
                          )}
                        </td>
                        {PRAYERS_ORDER.map((pk) => {
                          const found = todayFamilyLogs.find(
                            (l) => l.uid === member.uid && l.prayerKey === pk,
                          );
                          return (
                            <td key={pk} className="py-3.5 px-3 text-xs whitespace-nowrap">
                              {found ? (
                                <span
                                  className={
                                    found.optionId === 'after_exit' ||
                                    found.optionId === 'fajr_after_sunrise'
                                      ? 'font-medium text-[#B47B2B] dark:text-[#F0C178]'
                                      : 'font-medium text-[#0F6E52] dark:text-[#25A67E]'
                                  }
                                >
                                  {found.optionLabel}
                                </span>
                              ) : (
                                <span className="text-[#8E9B94]">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* Join or Create Family Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Join Family by Code */}
          <form
            onSubmit={(e) => void handleJoinSubmit(e)}
            className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#0F6E52] dark:text-[#25A67E]" />
                <span>الدخول إلى أسرة بكود الدعوة</span>
              </h2>
              <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                اكتب الكود الذي شاركه معك مسؤول الأسرة للانضمام فوراً.
              </p>
            </div>

            <div>
              <label
                htmlFor="join-family-code-input"
                className="block text-xs font-medium text-[#5A6861] dark:text-[#9AA8A1] mb-1.5"
              >
                كود الأسرة
              </label>
              <input
                id="join-family-code-input"
                type="text"
                dir="ltr"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="مثال: SALAH7"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-base font-mono-nums tracking-widest uppercase text-center"
              />
            </div>

            <button
              type="submit"
              disabled={!user || busy || joinCode.trim().length < 4}
              className="w-full min-h-[46px] rounded-xl bg-[#0F6E52] text-white text-sm font-semibold hover:bg-[#0C5A43] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'جاري الانضمام...' : 'انضمام لجروب الأسرة'}
            </button>
          </form>

          {/* Create New Family */}
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-[#0F6E52] dark:text-[#25A67E]" />
                <span>تكوين أسرة جديدة</span>
              </h2>
              <p className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                أنشئ مجموعة جديدة لأسرتك واحصل على كود خاص ترسله لهم.
              </p>
            </div>

            <div>
              <label
                htmlFor="create-family-name-input"
                className="block text-xs font-medium text-[#5A6861] dark:text-[#9AA8A1] mb-1.5"
              >
                اسم الأسرة
              </label>
              <input
                id="create-family-name-input"
                type="text"
                value={newFamilyName}
                onChange={(e) => setNewFamilyName(e.target.value)}
                placeholder="مثال: أسرة آل عبد الله"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={!user || busy || newFamilyName.trim().length < 2}
              className="w-full min-h-[46px] rounded-xl bg-[#17201C] dark:bg-[#25A67E] text-white dark:text-[#0D1110] text-sm font-semibold hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {busy ? 'جاري الإنشاء...' : 'تكوين الأسرة وإنشاء الكود'}
            </button>
          </form>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-[#FDF6EC] dark:bg-[#241C11] border border-[#E7D4B5] dark:border-[#49371E] p-3.5 text-xs font-medium text-[#7B4F12] dark:text-[#F0C178]"
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
};
