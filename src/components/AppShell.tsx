import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  Users,
  Activity,
  Receipt,
  GitCompareArrows,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ShieldAlert,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GlobalSearchModal } from './GlobalSearchModal';
import { ToastContainer } from './ui';
import { useAppStore } from '../store/useAppStore';
import { ROLE_LIST, ROLE_PERMISSIONS } from '../lib/permissions';
import { computeDashboardMetrics } from '../lib/calculations';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, group: 'Overview' },
  { label: 'Plans & Add-ons', to: '/plans', icon: Layers, group: 'Catalog & Registry' },
  { label: 'Customer & Subscriptions', to: '/subscriptions', icon: Users, group: 'Catalog & Registry' },
  { label: 'Entitlement & Usage', to: '/usage', icon: Activity, group: 'Operations' },
  { label: 'Billing & Invoices', to: '/invoices', icon: Receipt, group: 'Operations' },
  { label: 'Lifecycle Desk', to: '/lifecycle', icon: GitCompareArrows, group: 'Operations' },
  { label: 'Revenue & Cohorts', to: '/reports', icon: BarChart3, group: 'Insights' },
  { label: 'Settings', to: '/settings', icon: Settings, group: 'System' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setSearchOpen,
    toggleTheme,
    switchRole,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (db.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [db.settings.theme]);

  // Ctrl+K shortcut for global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setSearchOpen]);

  const roleMeta = ROLE_PERMISSIONS[db.settings.activeRole];

  const notifications = useMemo(() => {
    const metrics = computeDashboardMetrics(db.subscriptions, db.invoices, db.usageEntries);
    const pendingLifecycle = db.lifecycleChanges.filter(
      (l) => !l.archived && l.approvalStatus === 'pending'
    );
    const pendingAdjustments = db.usageEntries.filter(
      (u) => !u.archived && u.entryType === 'adjustment' && u.approvalStatus === 'pending'
    );
    const draftPlans = db.plans.filter((p) => !p.archived && p.status === 'draft');

    const items: { id: string; title: string; meta: string; to: string; tone: 'warn' | 'info' | 'danger' }[] = [];
    for (const lc of pendingLifecycle) {
      items.push({
        id: lc.id,
        title: `Lifecycle approval: ${lc.action.toUpperCase()} (${lc.refId})`,
        meta: `Effective ${lc.effectiveDate}`,
        to: `/lifecycle/${lc.id}`,
        tone: 'warn',
      });
    }
    for (const adj of pendingAdjustments) {
      items.push({
        id: adj.id,
        title: `Credit adjustment pending (${adj.refId})`,
        meta: `${adj.benefitLabel}: +${adj.adjustmentAmount}`,
        to: `/usage`,
        tone: 'info',
      });
    }
    if (metrics.overdueCount > 0) {
      items.push({
        id: 'overdue',
        title: `${metrics.overdueCount} overdue demo invoice(s)`,
        meta: `Click to review balances`,
        to: `/invoices`,
        tone: 'danger',
      });
    }
    for (const p of draftPlans) {
      items.push({
        id: p.id,
        title: `Draft plan awaiting review: ${p.code}`,
        meta: p.name,
        to: `/plans/${p.id}`,
        tone: 'info',
      });
    }
    for (const alert of metrics.lowCreditAlerts.slice(0, 3)) {
      items.push({
        id: `low-${alert.subscriptionId}-${alert.benefitKey}`,
        title: `High usage alert (${alert.utilizationPercent}%)`,
        meta: `${alert.benefitLabel} — ${alert.periodKey}`,
        to: `/usage`,
        tone: 'warn',
      });
    }
    return items;
  }, [db]);

  const currentBreadcrumb = useMemo(() => {
    const segs = location.pathname.split('/').filter(Boolean);
    if (segs.length === 0) return 'Dashboard';
    const base = segs[0];
    const map: Record<string, string> = {
      dashboard: 'Dashboard',
      plans: 'Plans & Add-ons',
      subscriptions: 'Customer & Subscriptions',
      usage: 'Entitlement & Usage Ledger',
      invoices: 'Billing Cycle & Invoices',
      lifecycle: 'Lifecycle Desk',
      reports: 'Revenue & Cohort Reports',
      settings: 'Settings',
    };
    return map[base] ?? base;
  }, [location.pathname]);

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-on-dark)]">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-3.5">
        <NavLink to="/dashboard" className="min-w-0" onClick={() => isMobile && setMobileNavOpen(false)}>
          <BrandLogo compact={!isMobile && sidebarCollapsed} darkSurface />
        </NavLink>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-purple-200 hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden rounded-lg p-1 text-purple-200/80 hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const hidden = item.to === '/settings' && !roleMeta.permissions.settings.read;
          if (hidden) return null;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => isMobile && setMobileNavOpen(false)}
              title={!isMobile && sidebarCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[var(--bg-sidebar-active)] text-white shadow-inner ring-1 ring-cyan-400/35'
                    : 'text-[var(--text-on-dark-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-cyan-300' : 'text-purple-300/75 group-hover:text-cyan-200'
                    }`}
                  />
                  {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer note */}
      <div className="border-t border-white/10 p-3">
        {(!sidebarCollapsed || isMobile) ? (
          <div className="rounded-xl bg-white/5 px-3 py-2.5 text-[11px] text-purple-200/80">
            <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Local Demo Mode
            </div>
            <p className="mt-1 leading-relaxed">
              Browser-only storage. Simulated billing &amp; role controls.
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Local Demo Mode — Browser-only storage">
            <ShieldAlert className="h-4 w-4 text-cyan-300" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block sticky top-0 h-screen no-print ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 h-full w-64 shadow-2xl">{sidebarContent(true)}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-4 backdrop-blur-md sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--brand-purple)] dark:text-purple-300">
                LEO Subscribe360
              </span>
              <span>/</span>
              <span className="font-medium text-[var(--text-primary)] truncate">{currentBreadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Search button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:border-cyan-500/50 hover:text-[var(--text-primary)] sm:w-56"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline truncate">Search records...</span>
              <kbd className="ml-auto hidden rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] sm:inline">
                Ctrl K
              </kbd>
            </button>

            {/* Role switcher */}
            <select
              aria-label="Switch demo role"
              value={db.settings.activeRole}
              onChange={(e) => switchRole(e.target.value as typeof db.settings.activeRole)}
              className="hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-cyan-500 focus:outline-none md:block cursor-pointer"
            >
              {ROLE_LIST.map((r) => (
                <option key={r.role} value={r.role}>
                  Role: {r.label}
                </option>
              ))}
            </select>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)]"
            >
              {db.settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                className="relative rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)]"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-elevated)]">
                    <div className="flex items-center justify-between px-2.5 py-2 border-b border-[var(--border-subtle)]">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Work Queue &amp; Alerts ({notifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      {notifications.length === 0 ? (
                        <div className="flex flex-col items-center py-6 text-xs text-[var(--text-muted)]">
                          <CheckCircle2 className="mb-1.5 h-5 w-5 text-emerald-500" />
                          All clear — no pending alerts.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.to);
                            }}
                            className="flex w-full items-start gap-2.5 px-2.5 py-2.5 text-left hover:bg-[var(--bg-surface-alt)] rounded-lg"
                          >
                            {n.tone === 'danger' ? (
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                            ) : n.tone === 'warn' ? (
                              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                            ) : (
                              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">
                                {n.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">{n.meta}</div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7 max-w-[1600px] w-full mx-auto">
          {children}
        </main>

        {/* Subtle footer */}
        <footer className="border-t border-[var(--border-subtle)] px-6 py-3 text-center text-[11px] text-[var(--text-muted)] no-print">
          Powered by <strong className="font-semibold text-[var(--text-secondary)]">Legendary One</strong> •{' '}
          {db.settings.tagline} • Frontend-only demonstration with synthetic data stored locally in your browser.
        </footer>
      </div>

      <GlobalSearchModal />
      <ToastContainer />
    </div>
  );
};
