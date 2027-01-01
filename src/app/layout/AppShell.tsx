import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SYNC_APPLIED_EVENT } from '@/core/sync/browserSync';
import { BarChart3, CalendarRange, House, List, Plus, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { loadProfile } from '@/core/profile/store';
import { avatarLabel } from '@/core/profile/display';
import { useKeyboardOpen } from '@/shared/hooks/useKeyboardOpen';
import { cn } from '@/shared/cn';

interface NavItem {
  to: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { to: '/', key: 'nav.home', icon: House, end: true },
  { to: '/history', key: 'nav.history', icon: List },
  { to: '/charts', key: 'nav.charts', icon: BarChart3 },
  { to: '/plans', key: 'nav.plans', icon: CalendarRange },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];

const BOTTOM_LEFT: NavItem[] = [
  { to: '/', key: 'nav.home', icon: House, end: true },
  { to: '/history', key: 'nav.history', icon: List },
];

const BOTTOM_RIGHT: NavItem[] = [
  { to: '/charts', key: 'nav.charts', icon: BarChart3 },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];

function Sidebar() {
  const { t } = useTranslation();
  const profile = loadProfile();
  const nickname = profile.nickname?.trim();
  const initial = avatarLabel(nickname) ?? 'B';

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-[#14161A] px-4 py-5 text-[#F2F1EC] lg:flex">
      <div className="flex items-baseline gap-1.5 px-1">
        <span className="font-mono text-[13px] font-semibold tracking-[0.1em]">BOJI</span>
        <span className="font-mono text-[13px] tracking-[0.1em] text-[#9BA0A8]">CLUB</span>
      </div>

      <Link
        to="/add"
        className="mt-5 mb-6 flex h-10 w-full items-center justify-center gap-2 rounded-[2px] bg-[#F2F1EC] text-[13px] font-semibold text-[#14161A] transition-colors hover:bg-white active:opacity-90"
      >
        <Plus size={15} strokeWidth={2.2} />
        {t('nav.record')}
      </Link>

      <nav className="flex flex-1 flex-col gap-0.5" aria-label="Main">
        {SIDEBAR_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-2.5 rounded-[2px] px-2.5 text-[12.5px] transition-colors duration-150 ease-standard',
                isActive
                  ? 'bg-[#F2F1EC] font-semibold text-[#14161A]'
                  : 'text-[#9BA0A8] hover:bg-[#22252B] hover:text-[#F2F1EC]',
              )
            }
          >
            <item.icon size={15} strokeWidth={1.8} />
            {t(item.key)}
          </NavLink>
        ))}
      </nav>

      <Link
        to="/settings/profile"
        className="flex items-center gap-2.5 border-t border-[#2A2D33] px-1 pt-4 transition-colors hover:text-white"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] bg-[#262930] font-mono text-[11px] text-[#9BA0A8]">
          {initial}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[11.5px] font-medium text-[#F2F1EC]">
            {nickname || t('profile.noNickname')}
          </div>
          <div className="truncate text-[11px] text-[#9BA0A8]">
            {profile.primarySport
              ? t(`sports.${profile.primarySport}`)
              : t('profile.noSport')}
          </div>
        </div>
      </Link>
    </aside>
  );
}

function MobileTopBar() {
  return (
    <header className="border-b border-border bg-surface pt-[env(safe-area-inset-top,0px)] lg:hidden">
      <div className="flex h-11 items-center px-4">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-[12px] font-semibold tracking-[0.1em] text-text">BOJI</span>
          <span className="font-mono text-[12px] tracking-[0.1em] text-text-3">CLUB</span>
        </div>
      </div>
    </header>
  );
}

function BottomTab({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors',
          isActive ? 'text-text' : 'text-text-3 hover:text-text-2',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
          <span className={isActive ? 'font-semibold' : undefined}>{t(item.key)}</span>
        </>
      )}
    </NavLink>
  );
}

function hideBottomNav(pathname: string): boolean {
  return (
    pathname === '/add' ||
    pathname.startsWith('/add/') ||
    pathname === '/plans/new' ||
    /^\/activity\/[^/]+\/edit$/.test(pathname)
  );
}

function BottomNav() {
  const { t } = useTranslation();
  const location = useLocation();
  if (hideBottomNav(location.pathname)) return null;

  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[var(--glass)] backdrop-blur-[14px] backdrop-saturate-150 lg:hidden"
      aria-label="Main"
    >
      <div className="mx-auto flex h-[52px] max-w-lg items-stretch">
        {BOTTOM_LEFT.map((item) => (
          <BottomTab key={item.to} item={item} />
        ))}
        <div className="relative flex w-14 items-center justify-center">
          <Link
            to="/add"
            aria-label={t('nav.record')}
            className="absolute -top-4 flex h-11 w-11 items-center justify-center rounded-[2px] bg-accent text-bg transition-colors duration-150 ease-standard hover:bg-accent-hover active:opacity-90"
          >
            <Plus size={20} strokeWidth={2.2} />
          </Link>
        </div>
        {BOTTOM_RIGHT.map((item) => (
          <BottomTab key={item.to} item={item} />
        ))}
      </div>
    </nav>
  );
}

export function AppShell() {
  const keyboardOpen = useKeyboardOpen();
  const location = useLocation();
  const navHidden = hideBottomNav(location.pathname);
  const isChat = location.pathname === '/chat';

  useEffect(() => {
    const onApplied = () => {
      const path = window.location.pathname;
      if (path === '/add' || path.startsWith('/add/') || path.startsWith('/plans/new') || path === '/chat') return;
      window.location.reload();
    };
    window.addEventListener(SYNC_APPLIED_EVENT, onApplied);
    return () => window.removeEventListener(SYNC_APPLIED_EVENT, onApplied);
  }, []);

  return (
    <div className="min-h-dvh bg-bg">
      <Sidebar />
      <div className="lg:pl-60">
        <MobileTopBar />
        <main>
          <div
            className={cn(
              'mx-auto w-full max-w-content px-4 pt-5 md:px-6 md:pt-7',
              keyboardOpen
                ? 'pb-1'
                : navHidden
                  ? 'pb-[calc(1.5rem_+_env(safe-area-inset-bottom,0px))]'
                  : isChat
                    ? 'pb-0 lg:pb-16'
                    : 'pb-[calc(6rem_+_env(safe-area-inset-bottom,0px))] lg:pb-16',
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>
      {!keyboardOpen && <BottomNav />}
    </div>
  );
}
