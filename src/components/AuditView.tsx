import React, { useMemo, useState } from 'react';
import { Calendar, Trophy } from 'lucide-react';
import type { AuditPeriod, PrayerLogRecord } from '../types/prayer';
import { computeAuditSummary, getAuditRange } from '../utils/audits';

interface AuditViewProps {
  personalLogs: PrayerLogRecord[];
  familyLogs: PrayerLogRecord[];
  isFamilyMode: boolean;
  familyName?: string;
}

export const AuditView: React.FC<AuditViewProps> = ({
  personalLogs,
  familyLogs,
  isFamilyMode,
  familyName,
}) => {
  const [period, setPeriod] = useState<AuditPeriod>('weekly');
  const [scope, setScope] = useState<'personal' | 'family'>(
    isFamilyMode ? 'family' : 'personal',
  );

  const activeLogs =
    scope === 'family' && isFamilyMode ? familyLogs : personalLogs;

  const summary = useMemo(() => {
    const range = getAuditRange(period, new Date());
    return computeAuditSummary(activeLogs, range);
  }, [activeLogs, period]);

  return (
    <div className="space-y-6">
      {/* Header & Period Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#17201C] dark:text-[#EDF2EF]">
            {summary.range.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6861] dark:text-[#9AA8A1] flex items-center gap-2">
            <Calendar className="w-4 h-4 shrink-0 text-[#0F6E52] dark:text-[#25A67E]" />
            <span>
              {summary.range.subtitle} ·{' '}
              <span className="font-mono-nums">
                {summary.range.startKey} / {summary.range.endKey}
              </span>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isFamilyMode && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B]">
              <button
                type="button"
                onClick={() => setScope('family')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  scope === 'family'
                    ? 'bg-[#0F6E52] text-white'
                    : 'text-[#5A6861] dark:text-[#9AA8A1]'
                }`}
              >
                {familyName || 'الأسرة'}
              </button>
              <button
                type="button"
                onClick={() => setScope('personal')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  scope === 'personal'
                    ? 'bg-[#0F6E52] text-white'
                    : 'text-[#5A6861] dark:text-[#9AA8A1]'
                }`}
              >
                سجلي الشخصي
              </button>
            </div>
          )}

          <div
            role="tablist"
            aria-label="فترة الجرد"
            className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B]"
          >
            {[
              { id: 'weekly', label: 'أسبوعي (الخميس ٩ م)' },
              { id: 'monthly', label: 'شهري' },
              { id: 'yearly', label: 'سنوي' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={period === tab.id}
                type="button"
                onClick={() => setPeriod(tab.id as AuditPeriod)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  period === tab.id
                    ? 'bg-[#17201C] dark:bg-[#25A67E] text-white dark:text-[#0D1110]'
                    : 'text-[#5A6861] dark:text-[#9AA8A1] hover:text-[#17201C] dark:hover:text-[#EDF2EF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-4 space-y-1">
          <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            إجمالي الصلوات المسجلة
          </div>
          <div className="text-2xl font-bold font-mono-nums text-[#17201C] dark:text-[#EDF2EF]">
            {summary.totalLogged}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-4 space-y-1">
          <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            في المسجد / الجامع
          </div>
          <div className="text-2xl font-bold font-mono-nums text-[#0F6E52] dark:text-[#25A67E]">
            {summary.mosqueCount}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-4 space-y-1">
          <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            جماعة في المنزل
          </div>
          <div className="text-2xl font-bold font-mono-nums text-[#17201C] dark:text-[#EDF2EF]">
            {summary.jamaahCount}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-4 space-y-1">
          <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            نسبة الصلاة في الوقت
          </div>
          <div className="text-2xl font-bold font-mono-nums text-[#B47B2B] dark:text-[#F0C178]">
            {summary.onTimePercent}%
          </div>
        </div>
      </div>

      {/* Section 1: Dedicated Fajr Audit (4 options) */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] overflow-hidden">
        <div className="p-5 border-b border-[#E6E2D8] dark:border-[#232E2B] flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">جرد صلاة الفجر (٤ خيارات)</h2>
          <span className="text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
            الإجمالي: {summary.fajrBreakdown.totalLogged}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-[#E6E2D8] dark:border-[#232E2B] bg-[#F8F7F4] dark:bg-[#111715] text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                <th className="py-3 px-4 font-semibold">في الجامع</th>
                <th className="py-3 px-3 font-semibold">في البيت جماعة</th>
                <th className="py-3 px-3 font-semibold">قبل الشروق بمفردي</th>
                <th className="py-3 px-3 font-semibold">بعد الشروق</th>
                <th className="py-3 px-4 font-semibold">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-4 px-4 font-mono-nums text-[#0F6E52] dark:text-[#25A67E] font-bold">
                  {summary.fajrBreakdown.mosqueCount}
                </td>
                <td className="py-4 px-3 font-mono-nums font-semibold">
                  {summary.fajrBreakdown.homeJamaahCount}
                </td>
                <td className="py-4 px-3 font-mono-nums">
                  {summary.fajrBreakdown.beforeSunriseSoloCount}
                </td>
                <td className="py-4 px-3 font-mono-nums text-[#B47B2B] dark:text-[#F0C178] font-semibold">
                  {summary.fajrBreakdown.afterSunriseCount}
                </td>
                <td className="py-4 px-4 font-mono-nums font-bold">
                  {summary.fajrBreakdown.totalLogged}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Dedicated Remaining 4 Prayers Audit (5 options) */}
      <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] overflow-hidden">
        <div className="p-5 border-b border-[#E6E2D8] dark:border-[#232E2B] flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">جرد باقي الصلوات (٥ خيارات)</h2>
          <span className="text-xs text-[#5A6861] dark:text-[#9AA8A1]">
            الظهر · العصر · المغرب · العشاء
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="border-b border-[#E6E2D8] dark:border-[#232E2B] bg-[#F8F7F4] dark:bg-[#111715] text-xs text-[#5A6861] dark:text-[#9AA8A1]">
                <th className="py-3 px-4 font-semibold">الصلاة</th>
                <th className="py-3 px-3 font-semibold">في المسجد جماعة أولى</th>
                <th className="py-3 px-3 font-semibold">في المسجد جماعة ثانية</th>
                <th className="py-3 px-3 font-semibold">في المنزل جماعة</th>
                <th className="py-3 px-3 font-semibold">في المنزل لوحدي</th>
                <th className="py-3 px-3 font-semibold">بعد خروج وقتها</th>
                <th className="py-3 px-4 font-semibold">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8] dark:divide-[#232E2B]">
              {summary.standardPrayers.map((row) => (
                <tr key={row.prayerKey}>
                  <td className="py-3.5 px-4 font-bold">{row.arabicName}</td>
                  <td className="py-3.5 px-3 font-mono-nums text-[#0F6E52] dark:text-[#25A67E] font-semibold">
                    {row.mosqueFirstCount}
                  </td>
                  <td className="py-3.5 px-3 font-mono-nums text-[#0F6E52] dark:text-[#25A67E]">
                    {row.mosqueSecondCount}
                  </td>
                  <td className="py-3.5 px-3 font-mono-nums">{row.homeJamaahCount}</td>
                  <td className="py-3.5 px-3 font-mono-nums">{row.homeSoloCount}</td>
                  <td className="py-3.5 px-3 font-mono-nums text-[#B47B2B] dark:text-[#F0C178]">
                    {row.afterExitCount}
                  </td>
                  <td className="py-3.5 px-4 font-mono-nums font-bold">
                    {row.totalLogged}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Family Members Audit Comparison */}
      {scope === 'family' && isFamilyMode && (
        <section className="rounded-2xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#B47B2B]" />
            <span>جرد أفراد الأسرة</span>
          </h2>

          {summary.byMember.length === 0 ? (
            <p className="text-sm text-[#5A6861] dark:text-[#9AA8A1]">
              لا توجد صلوات مسجلة للأسرة في هذه الفترة حتى الآن.
            </p>
          ) : (
            <div className="space-y-3">
              {summary.byMember.map((m) => (
                <div
                  key={m.uid}
                  className="p-4 rounded-xl bg-[#F8F7F4] dark:bg-[#1E2724] border border-[#E6E2D8] dark:border-[#293531] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-sm">{m.memberName}</div>
                    <div className="text-xs text-[#5A6861] dark:text-[#9AA8A1] font-mono-nums">
                      المسجد: {m.mosqueCount} · البيت جماعة: {m.jamaahCount} · مفرداً:{' '}
                      {m.soloOnTimeCount} · بعد الوقت: {m.afterExitCount}
                    </div>
                  </div>
                  <div className="text-sm font-bold font-mono-nums text-[#0F6E52] dark:text-[#25A67E] shrink-0">
                    التزام في الوقت: {m.commitmentPercent}% ({m.totalLogged} صلاة)
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
