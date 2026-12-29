import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  CalendarClock,
  IndianRupee,
  TrendingDown,
  Gauge,
  AlertTriangle,
  ArrowRight,
  Plus,
  Receipt,
  GitCompareArrows,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import {
  computeCreditBalances,
  computeDashboardMetrics,
  computeSubscriptionMrr,
} from '../lib/calculations';
import { formatCurrency, formatDate, formatDateTime } from '../lib/format';
import { Button, Card, PageHeader, StatusBadge } from '../components/ui';

const STATUS_COLORS: Record<string, string> = {
  active: '#0891b2',
  trial: '#6366f1',
  past_due: '#e11d48',
  paused: '#d97706',
  cancelled: '#64748b',
};

export const DashboardPage: React.FC = () => {
  const { db } = useAppStore();
  const navigate = useNavigate();
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const filteredSubs = useMemo(() => {
    return db.subscriptions.filter(
      (s) => !s.archived && (branchFilter === 'all' || s.branch === branchFilter)
    );
  }, [db.subscriptions, branchFilter]);

  const filteredSubIds = useMemo(() => new Set(filteredSubs.map((s) => s.id)), [filteredSubs]);

  const filteredInvoices = useMemo(
    () => db.invoices.filter((i) => !i.archived && filteredSubIds.has(i.subscriptionId)),
    [db.invoices, filteredSubIds]
  );

  const filteredUsage = useMemo(
    () => db.usageEntries.filter((u) => !u.archived && filteredSubIds.has(u.subscriptionId)),
    [db.usageEntries, filteredSubIds]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredSubs, filteredInvoices, filteredUsage),
    [filteredSubs, filteredInvoices, filteredUsage]
  );

  const statusBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of filteredSubs) {
      counts[s.status] = (counts[s.status] ?? 0) + 1;
    }
    return Object.entries(counts).map(([name, value]) => ({
      name: name.replace('_', ' '),
      key: name,
      value,
      color: STATUS_COLORS[name] ?? '#64748b',
    }));
  }, [filteredSubs]);

  const mrrByPlan = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filteredSubs) {
      const mrr = computeSubscriptionMrr(s);
      if (mrr <= 0) continue;
      map.set(s.planNameSnapshot, (map.get(s.planNameSnapshot) ?? 0) + mrr);
    }
    return Array.from(map.entries())
      .map(([plan, mrr]) => ({ plan, mrr: Math.round(mrr) }))
      .sort((a, b) => b.mrr - a.mrr);
  }, [filteredSubs]);

  const pendingApprovals = useMemo(() => {
    const lc = db.lifecycleChanges
      .filter((l) => !l.archived && l.approvalStatus === 'pending')
      .map((l) => {
        const c = db.customers.find((x) => x.id === l.customerId);
        return {
          id: l.id,
          kind: 'Lifecycle',
          title: `${l.action.toUpperCase()} — ${c?.alias ?? 'Customer'}`,
          meta: `${l.refId} • Effective ${formatDate(l.effectiveDate, db.settings.dateFormat)}`,
          to: `/lifecycle/${l.id}`,
        };
      });
    const adj = db.usageEntries
      .filter((u) => !u.archived && u.entryType === 'adjustment' && u.approvalStatus === 'pending')
      .map((u) => ({
        id: u.id,
        kind: 'Usage Adj',
        title: `${u.benefitLabel}: +${u.adjustmentAmount} ${u.unit}`,
        meta: `${u.refId} • ${u.periodKey}`,
        to: `/usage`,
      }));
    const plans = db.plans
      .filter((p) => !p.archived && p.status === 'draft')
      .map((p) => ({
        id: p.id,
        kind: 'Draft Plan',
        title: `${p.name} (${p.code})`,
        meta: `${p.refId} • ${formatCurrency(p.price, p.currency, db.settings.locale)}`,
        to: `/plans/${p.id}`,
      }));
    return [...lc, ...adj, ...plans];
  }, [db]);

  const topUsageAlerts = useMemo(
    () =>
      computeCreditBalances(filteredUsage)
        .filter((b) => b.allocated > 0)
        .sort((a, b) => b.utilizationPercent - a.utilizationPercent)
        .slice(0, 5),
    [filteredUsage]
  );

  const kpis = [
    {
      label: 'Active Subscribers',
      value: metrics.activeCount,
      sub: `${metrics.trialCount} in trial • ${metrics.pausedCount} paused`,
      icon: Users,
      accent: 'text-cyan-600 dark:text-cyan-400 bg-[var(--brand-aqua-soft)]',
      to: '/subscriptions?status=active',
    },
    {
      label: 'Renewals Due (30d)',
      value: metrics.renewalsDueCount,
      sub: 'Upcoming & recent renewal dates',
      icon: CalendarClock,
      accent: 'text-purple-700 dark:text-purple-300 bg-[var(--brand-purple-soft)]',
      to: '/subscriptions',
    },
    {
      label: 'MRR Estimate (Local)',
      value: formatCurrency(metrics.mrrEstimate, db.settings.currency, db.settings.locale),
      sub: 'Normalized from active plans',
      icon: IndianRupee,
      accent: 'text-emerald-700 dark:text-emerald-400 bg-[var(--status-success-bg)]',
      to: '/reports',
    },
    {
      label: 'Churn Rate (Demo)',
      value: `${metrics.churnRate}%`,
      sub: `${metrics.cancelledCount} cancelled / active+paused+cancelled`,
      icon: TrendingDown,
      accent: 'text-rose-700 dark:text-rose-400 bg-[var(--status-danger-bg)]',
      to: '/reports',
    },
    {
      label: 'Avg Plan Usage',
      value: `${metrics.avgUtilization}%`,
      sub: `${metrics.lowCreditAlerts.length} benefit pool(s) ≥ 80%`,
      icon: Gauge,
      accent: 'text-amber-700 dark:text-amber-400 bg-[var(--status-warn-bg)]',
      to: '/usage',
    },
    {
      label: 'Outstanding Balances',
      value: formatCurrency(metrics.outstandingBalance, db.settings.currency, db.settings.locale),
      sub: `${metrics.overdueCount} overdue demo invoice(s)`,
      icon: AlertTriangle,
      accent: 'text-rose-700 dark:text-rose-400 bg-[var(--status-danger-bg)]',
      to: '/invoices',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Subscription Command Center"
        subtitle="Real-time local metrics derived strictly from persisted subscriber, usage, invoice, and lifecycle records."
        badge="Demo Session • No Real Billing"
        actions={
          <>
            <select
              aria-label="Filter dashboard by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">All Branches</option>
              {db.settings.branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <Button variant="secondary" size="sm" onClick={() => navigate('/invoices')}>
              <Receipt className="h-3.5 w-3.5" />
              Generate Invoice
            </Button>
            <Button variant="aqua" size="sm" onClick={() => navigate('/subscriptions')}>
              <Plus className="h-3.5 w-3.5" />
              Enroll Subscriber
            </Button>
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 mb-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="group block">
              <Card className="h-full p-4 transition-all hover:border-cyan-500/50 hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {kpi.label}
                  </span>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${kpi.accent}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-2 font-display text-xl font-extrabold text-[var(--text-primary)] group-hover:text-[var(--brand-aqua)]">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)] line-clamp-1">{kpi.sub}</div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Main industry-specific workspace: Renewal & Approval Queue + Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 mb-5">
        {/* Renewal Queue (primary operational resource) */}
        <Card className="lg:col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Upcoming Renewal &amp; Action Queue
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Active subscriptions renewing within 30 days — click to inspect or generate invoice.
              </p>
            </div>
            <Link
              to="/subscriptions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-aqua)] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Subscriber</th>
                  <th className="px-4 py-2.5 font-semibold">Plan</th>
                  <th className="px-4 py-2.5 font-semibold">Renewal</th>
                  <th className="px-4 py-2.5 font-semibold">MRR Est.</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {metrics.renewalsDueList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No renewals due within 30 days for the selected branch.
                    </td>
                  </tr>
                ) : (
                  metrics.renewalsDueList.map((s) => {
                    const cust = db.customers.find((c) => c.id === s.customerId);
                    return (
                      <tr
                        key={s.id}
                        onClick={() => navigate(`/subscriptions/${s.id}`)}
                        className="cursor-pointer hover:bg-[var(--bg-surface-alt)]/70"
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[var(--text-primary)]">{cust?.alias ?? '—'}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{s.subscriptionId}</div>
                        </td>
                        <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                          {s.planNameSnapshot} <span className="text-[10px] text-[var(--text-muted)]">v{s.planVersionSnapshot}</span>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                          {formatDate(s.renewalDate, db.settings.dateFormat)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[var(--brand-aqua)]">
                          {formatCurrency(computeSubscriptionMrr(s), db.settings.currency, db.settings.locale)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={s.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Pending Approvals & Exceptions */}
        <Card className="lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Pending Reviews &amp; Approvals ({pendingApprovals.length})
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Human review queue for lifecycle transitions, adjustments and draft plans.
              </p>
            </div>
            <Link to="/lifecycle" className="text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
              Desk
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {pendingApprovals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-xs text-[var(--text-muted)]">
                <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" />
                No pending approvals.
              </div>
            ) : (
              pendingApprovals.map((item) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-surface-alt)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[var(--brand-purple-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--brand-purple)]">
                        {item.kind}
                      </span>
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.meta}</div>
                  </div>
                  <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                </Link>
              ))
            )}
          </div>
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/50 px-4 py-2.5 flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-muted)]">Quick workflow step:</span>
            <Link
              to="/lifecycle"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] dark:text-purple-300 hover:underline"
            >
              <GitCompareArrows className="h-3.5 w-3.5" /> Request Plan Change
            </Link>
          </div>
        </Card>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 mb-5">
        <Card className="lg:col-span-7 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                MRR Estimate by Configured Plan
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Normalized monthly equivalent (annual ÷ 12, quarterly ÷ 3) for active &amp; past-due accounts.
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            {mrrByPlan.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                No active recurring plans for this filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mrrByPlan} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="plan" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip
                    formatter={(val: number) =>
                      formatCurrency(val, db.settings.currency, db.settings.locale)
                    }
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="mrr"
                    fill="#341c69"
                    radius={[6, 6, 0, 0]}
                    onClick={() => navigate('/subscriptions')}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-4">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Subscription Status Mix
          </h2>
          <p className="text-[11px] text-[var(--text-muted)] mb-2">
            Click a slice to inspect the Subscription Registry.
          </p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusBreakdown}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={78}
                  paddingAngle={3}
                  onClick={(entry) => navigate(`/subscriptions?status=${entry.key}`)}
                  className="cursor-pointer"
                >
                  {statusBreakdown.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-[11px]">
            {statusBreakdown.map((s) => (
              <Link
                key={s.key}
                to={`/subscriptions?status=${s.key}`}
                className="flex items-center gap-1.5 text-[var(--text-secondary)] hover:underline capitalize"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name} ({s.value})
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom row: Entitlement utilization + Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Top Entitlement Utilization Pools
            </h2>
            <Link to="/usage" className="text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
              Open Ledger
            </Link>
          </div>
          <div className="space-y-3">
            {topUsageAlerts.map((b) => {
              const sub = db.subscriptions.find((s) => s.id === b.subscriptionId);
              const cust = db.customers.find((c) => c.id === sub?.customerId);
              const barColor =
                b.utilizationPercent >= 85
                  ? 'bg-rose-500'
                  : b.utilizationPercent >= 65
                  ? 'bg-amber-500'
                  : 'bg-cyan-500';
              return (
                <div key={`${b.subscriptionId}-${b.benefitKey}-${b.periodKey}`}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--text-primary)]">
                      {cust?.alias ?? sub?.subscriptionId} • {b.benefitLabel}
                    </span>
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {b.used.toLocaleString('en-IN')} / {(b.allocated + b.adjusted).toLocaleString('en-IN')} {b.unit} ({b.utilizationPercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-alt)]">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, b.utilizationPercent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-6 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Recent Activity Audit Trail
            </h2>
            <Link to="/settings" className="text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
              Full Log
            </Link>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {db.activityLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">{log.summary}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {log.actor} • {log.module} {log.entityRef ? `• ${log.entityRef}` : ''}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                  {formatDateTime(log.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
