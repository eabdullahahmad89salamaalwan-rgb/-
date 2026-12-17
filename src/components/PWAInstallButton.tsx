import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{
  variant?: 'compact' | 'full';
  tone?: 'default' | 'on-dark';
}> = ({ variant = 'full', tone = 'default' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'compact'
            ? 'inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0F6E52] text-white text-xs font-medium hover:bg-[#0C5A43] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-xl bg-[#0F6E52] text-white text-sm font-medium hover:bg-[#0C5A43] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>تثبيت التطبيق على الهاتف</span>
      </button>
    );
  }

  const guideButtonClass =
    variant === 'compact'
      ? tone === 'on-dark'
        ? 'inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl bg-black/45 backdrop-blur-md border border-white/30 text-white text-xs font-medium hover:bg-black/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-[#17201C] dark:text-[#EDF2EF] text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-[#17201C] dark:text-[#EDF2EF] text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={guideButtonClass}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{isIOS ? 'تثبيت التطبيق على آيفون' : 'تثبيت كتطبيق مستقل'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161D1B] border border-[#E6E2D8] dark:border-[#232E2B] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3
                id="pwa-install-guide-title"
                className="text-lg font-bold text-[#17201C] dark:text-[#EDF2EF]"
              >
                تشغيل رفيق الصلاة كتطبيق مستقل
              </h3>
              <button
                type="button"
                aria-label="إغلاق دليل التثبيت"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#5A6861] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2 text-sm text-[#5A6861] dark:text-[#9AA8A1] list-decimal list-inside leading-relaxed">
                <li>اضغط على زر المشاركة (Share) في متصفح سفاري بالأسفل.</li>
                <li>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
                <li>افتح التطبيق من أيقونته ليظهر كبرنامج مستقل تماماً بدون شريط المتصفح.</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-[#5A6861] dark:text-[#9AA8A1] list-decimal list-inside leading-relaxed">
                <li>افتح قائمة المتصفح (النقاط الثلاث أعلى الشاشة).</li>
                <li>اختر «تثبيت التطبيق» (Install App) أو «الإضافة للشاشة الرئيسية».</li>
                <li>سيُفتح التطبيق كبرنامج مستقل بذاته في هاتفك ويعمل مع تنبيهات الخلفية.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#0F6E52] text-white text-sm font-medium hover:bg-[#0C5A43] transition-colors cursor-pointer"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};
