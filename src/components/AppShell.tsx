import React from 'react';
import {
  BarChart3,
  CalendarCheck2,
  LogIn,
  LogOut,
  Settings,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export type AppTab = 'today' | 'family' | 'audits' | 'settings' | 'owner';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: User | null;
  displayName: string;
  onSignIn: () => void;
  onSignOut: () => void;
  isOnline: boolean;
  appTitle?: string;
  accentColor?: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: 'اليوم', icon: CalendarCheck2 },
  { id: 'family', label: 'العائلة', icon: Users },
  { id: 'audits', label: 'الجرد', icon: BarChart3 },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
  { id: 'owner', label: 'التعديل', icon: SlidersHorizontal },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  user,
  displayName,
  onSignIn,
  onSignOut,
  isOnline,
  appTitle = 'رفيق الصلاة',
  accentColor = '#0F6E52',
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] dark:bg-[#0D1110] text-[#17201C] dark:text-[#EDF2EF]">
      {/* Top Bar: 3-zone contract on desktop, compact 52px sticky bar on mobile */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/90 dark:bg-[#161D1B]/90 backdrop-blur-md border-b border-[#E6E2D8] dark:border-[#232E2B]">
        <div className="max-w-6xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-6">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            style={{ color: accentColor }}
            className="text-lg md:text-xl font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            {appTitle}
          </button>

          {/* Zone 2: Desktop single-line nav links (5 links) */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-tab-${item.id}`}
                  onClick={() => onSelectTab(item.id)}
                  style={active ? { borderBottomColor: accentColor } : undefined}
                  className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#17201C] dark:text-[#EDF2EF]'
                      : 'border-transparent text-[#5A6861] dark:text-[#9AA8A1] hover:text-[#17201C] dark:hover:text-[#EDF2EF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="تسجيل الخروج"
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E6E2D8] dark:border-[#232E2B] text-xs font-medium text-[#17201C] dark:text-[#EDF2EF] hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[110px] truncate">{displayName}</span>
                <LogOut className="w-3.5 h-3.5 shrink-0 text-[#5A6861] dark:text-[#9AA8A1]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                style={{ backgroundColor: accentColor }}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-1.5 rounded-xl text-white text-xs font-medium hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>تسجيل الدخول</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {!isOnline && (
        <div className="bg-[#B47B2B] text-white text-xs font-medium text-center py-1.5 px-4">
          الوضع غير المتصل — يتم حفظ الصلوات محلياً وستتم مزامنتها فور عودة الإنترنت
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (<= 64px height, 5 thumb targets) */}
      <nav
        aria-label="شريط التنقل السفلي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#161D1B]/95 backdrop-blur-md border-t border-[#E6E2D8] dark:border-[#232E2B]"
      >
        <div className="grid grid-cols-5 h-full">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`mobile-nav-tab-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                style={active ? { color: accentColor } : undefined}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  active ? '' : 'text-[#5A6861] dark:text-[#9AA8A1]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-1 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
