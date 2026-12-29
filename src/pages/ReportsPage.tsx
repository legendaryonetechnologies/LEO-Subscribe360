import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText, Printer, BookmarkPlus, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import {
  computeAgeingBuckets,
  computeDashboardMetrics,
  computeSubscriptionMrr,
} from '../lib/calculations';
import { formatCurrency, formatDate } from '../lib/format';
import { exportTableToPdf, exportToCsv, exportToExcel } from '../lib/exports';
import { Button, Card, PageHeader, StatusBadge } from '../components/ui';

export const ReportsPage: React.FC = () => {
  const { db, saveReportSnapshot, addToast } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.reports;
  const [periodKey, setPeriodKey] = useState('2026-12');
  const [branchFilter, setBranchFilter] = useState('all');

  const scopedSubs = useMemo(
    () => db.subscriptions.filter((s) => !s.archived && (branchFilter === 'all' || s.branch === branchFilter)),
    [db.subscriptions, branchFilter]
  );
  const subIds = useMemo(() => new Set(scopedSubs.map((s) => s.id)), [scopedSubs]);
  const scopedInvoices = useMemo(
    () => db.invoices.filter((i) => !i.archived && subIds.has(i.subscriptionId) && i.status !== 'voided' && i.status !== 'reversed'),
    [db.invoices, subIds]
  );
  const scopedUsage = useMemo(
    () => db.usageEntries.filter((u) => !u.archived && subIds.has(u.subscriptionId)),
    [db.usageEntries, subIds]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(scopedSubs, scopedInvoices, scopedUsage),
    [scopedSubs, scopedInvoices, scopedUsage]
  );
  const ageing = useMemo(() => computeAgeingBuckets(scopedInvoices), [scopedInvoices]);

  const recordedRecurringInvoices = useMemo(
    () => scopedInvoices.filter((i) => i.status !== 'draft').reduce((s, i) => s + i.totalAmount, 0),
    [scopedInvoices]
  );
  const recordedPayments = useMemo(
    () => scopedInvoices.reduce((s, i) => s + i.paidAmount, 0),
    [scopedInvoices]
  );

  const retentionDenominator = metrics.activeCount + metrics.cancelledCount;
  const retentionPercent =
    retentionDenominator > 0
      ? Math.round((metrics.activeCount / retentionDenominator) * 1000) / 10
      : 100;

  const ageingChartData = [
    { bucket: 'Current', amount: ageing.current },
    { bucket: '1–30 days', amount: ageing.days1_30 },
    { bucket: '31–60 days', amount: ageing.days31_60 },
    { bucket: '61+ days', amount: ageing.days61Plus },
  ];

  const cohortRows = useMemo(() => {
    const map = new Map<string, { segment: string; total: number; active: number; trial: number; paused: number; cancelled: number; mrr: number }>();
    for (const s of scopedSubs) {
      const cust = db.customers.find((c) => c.id === s.customerId);
      const seg = cust?.segment ?? 'Other';
      const entry = map.get(seg) ?? { segment: seg, total: 0, active: 0, trial: 0, paused: 0, cancelled: 0, mrr: 0 };
      entry.total += 1;
      if (s.status === 'active' || s.status === 'past_due') entry.active += 1;
      else if (s.status === 'trial') entry.trial += 1;
      else if (s.status === 'paused') entry.paused += 1;
      else if (s.status === 'cancelled') entry.cancelled += 1;
      entry.mrr += computeSubscriptionMrr(s);
      map.set(seg, entry);
    }
    return Array.from(map.values());
  }, [scopedSubs, db.customers]);

  const handleSaveSnapshot = () => {
    saveReportSnapshot({
      title: `Subscription Cohort Snapshot — ${periodKey}${branchFilter !== 'all' ? ` (${branchFilter})` : ''}`,
      periodKey,
      activeCount: metrics.activeCount,
      newCount: scopedSubs.filter((s) => s.startDate.startsWith(periodKey)).length,
      renewedCount: metrics.renewalsDueCount,
      cancelledCount: metrics.cancelledCount,
      pausedCount: metrics.pausedCount,
      mrrEstimate: metrics.mrrEstimate,
      recordedRecurringInvoices,
      recordedPayments,
      outstandingAgeingTotal: ageing.totalOutstanding,
      retentionPercent,
      denominatorNote: `Retention = Active (${metrics.activeCount}) / (Active ${metrics.activeCount} + Cancelled ${metrics.cancelledCount}). MRR normalized from active & past-due plans.`,
      notes: 'Saved local report snapshot.',
      status: 'published',
    });
  };

  const exportHeaders = ['Segment', 'Total Subs', 'Active/Past Due', 'Trial', 'Paused', 'Cancelled', 'Retention %', 'MRR Estimate'];
  const exportRows = cohortRows.map((c) => {
    const den = c.active + c.cancelled;
    const ret = den > 0 ? ((c.active / den) * 100).toFixed(1) : '100.0';
    return [c.segment, c.total, c.active, c.trial, c.paused, c.cancelled, `${ret}%`, Math.round(c.mrr)];
  });

  return (
    <div>
      <PageHeader
        title="Revenue & Cohort Reports"
        subtitle="Transparent local calculations explaining every metric and denominator. No financial advice or live accounting integration."
        actions={
          <>
            <select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <option value="2026-12">2026-12</option>
              <option value="2026-11">2026-11</option>
              <option value="2026-10">2026-10</option>
              <option value="2027-01">2027-01</option>
            </select>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <option value="all">All Branches</option>
              {db.settings.branches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            {perms.export && (
              <>
                <Button variant="secondary" size="sm" onClick={() => { exportToCsv('leo-subscribe360-cohorts', exportHeaders, exportRows); addToast('CSV exported'); }}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={() => { exportToExcel('leo-subscribe360-cohorts', 'Cohorts', exportHeaders, exportRows); addToast('Excel exported'); }}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    exportTableToPdf({
                      title: 'Revenue & Cohort Report',
                      subtitle: `Period: ${periodKey} • Branch: ${branchFilter}`,
                      settings: db.settings,
                      headers: exportHeaders,
                      rows: exportRows,
                      filename: 'leo-subscribe360-cohort-report',
                      summaryLine: `MRR Est: ${formatCurrency(metrics.mrrEstimate, db.settings.currency, db.settings.locale)} | Retention: ${retentionPercent}% | Outstanding Ageing: ${formatCurrency(ageing.totalOutstanding, db.settings.currency, db.settings.locale)}`,
                    });
                    addToast('PDF exported');
                  }}
                >
                  <FileText className="h-3.5 w-3.5" /> PDF
                </Button>
              </>
            )}
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            {perms.write && (
              <Button variant="aqua" size="sm" onClick={handleSaveSnapshot}>
                <BookmarkPlus className="h-3.5 w-3.5" /> Save Snapshot
              </Button>
            )}
          </>
        }
      />

      {/* Methodology callout */}
      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-cyan-500/25 bg-[var(--brand-aqua-soft)] p-3.5 text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-aqua)]" />
        <div>
          <strong className="text-[var(--brand-aqua)]">Metric Definitions &amp; Denominators (Local Arithmetic):</strong>{' '}
          MRR Estimate normalizes active &amp; past-due plan+add-on rates after discount (Monthly ×1, Quarterly ÷3, Annual ÷12).
          Retention = Active ({metrics.activeCount}) ÷ (Active {metrics.activeCount} + Cancelled {metrics.cancelledCount}) = <strong>{retentionPercent}%</strong>.
          Churn uses denominator (Active + Paused + Cancelled).
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">MRR Estimate</div>
          <div className="mt-1 font-display text-xl font-extrabold text-[var(--brand-aqua)]">
            {formatCurrency(metrics.mrrEstimate, db.settings.currency, db.settings.locale)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">{metrics.activeCount} active/past-due subscription(s)</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Recorded Recurring Invoices</div>
          <div className="mt-1 font-display text-xl font-extrabold text-[var(--text-primary)]">
            {formatCurrency(recordedRecurringInvoices, db.settings.currency, db.settings.locale)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">Issued + paid local invoices (excl. drafts/void)</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Recorded Demo Payments</div>
          <div className="mt-1 font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(recordedPayments, db.settings.currency, db.settings.locale)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">Non-reversed simulated settlements</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Retention Rate</div>
          <div className="mt-1 font-display text-xl font-extrabold text-[var(--brand-purple)] dark:text-purple-300">
            {retentionPercent}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">Active ÷ (Active + Cancelled)</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 mb-5">
        {/* Cohort Table */}
        <Card className="lg:col-span-7 overflow-hidden print-card">
          <div className="border-b border-[var(--border-subtle)] px-4 py-3.5">
            <h2 className="font-display text-sm font-bold">Segment Cohort Breakdown</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Segment</th>
                  <th className="px-4 py-2.5 font-semibold">Total</th>
                  <th className="px-4 py-2.5 font-semibold">Active</th>
                  <th className="px-4 py-2.5 font-semibold">Trial</th>
                  <th className="px-4 py-2.5 font-semibold">Paused</th>
                  <th className="px-4 py-2.5 font-semibold">Cancelled</th>
                  <th className="px-4 py-2.5 font-semibold text-right">MRR Est.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {cohortRows.map((c) => (
                  <tr key={c.segment} className="hover:bg-[var(--bg-surface-alt)]/60">
                    <td className="px-4 py-2.5 font-bold">
                      <Link to="/subscriptions" className="text-[var(--brand-aqua)] hover:underline">{c.segment}</Link>
                    </td>
                    <td className="px-4 py-2.5">{c.total}</td>
                    <td className="px-4 py-2.5 text-emerald-600 font-semibold">{c.active}</td>
                    <td className="px-4 py-2.5">{c.trial}</td>
                    <td className="px-4 py-2.5">{c.paused}</td>
                    <td className="px-4 py-2.5 text-rose-600">{c.cancelled}</td>
                    <td className="px-4 py-2.5 text-right font-bold">{formatCurrency(c.mrr, db.settings.currency, db.settings.locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Ageing Chart */}
        <Card className="lg:col-span-5 p-4 print-card">
          <h2 className="font-display text-sm font-bold">Invoice Ageing Buckets</h2>
          <p className="text-[11px] text-[var(--text-muted)] mb-2">
            Total Outstanding: <strong>{formatCurrency(ageing.totalOutstanding, db.settings.currency, db.settings.locale)}</strong>
          </p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <Tooltip
                  formatter={(v: number) => formatCurrency(v, db.settings.currency, db.settings.locale)}
                  contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }}
                />
                <Bar dataKey="amount" fill="#0891b2" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Saved Snapshots */}
      <Card className="overflow-hidden print-card">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3.5">
          <h2 className="font-display text-sm font-bold">Saved Report Snapshots ({db.reportSnapshots.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Ref</th>
                <th className="px-4 py-2.5 font-semibold">Title / Period</th>
                <th className="px-4 py-2.5 font-semibold">Active</th>
                <th className="px-4 py-2.5 font-semibold">Cancelled</th>
                <th className="px-4 py-2.5 font-semibold">MRR Est.</th>
                <th className="px-4 py-2.5 font-semibold">Retention</th>
                <th className="px-4 py-2.5 font-semibold">Created</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {db.reportSnapshots.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-bold">{r.refId}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold">{r.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{r.denominatorNote}</div>
                  </td>
                  <td className="px-4 py-2.5">{r.activeCount}</td>
                  <td className="px-4 py-2.5">{r.cancelledCount}</td>
                  <td className="px-4 py-2.5 font-bold">{formatCurrency(r.mrrEstimate, db.settings.currency, db.settings.locale)}</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-600">{r.retentionPercent}%</td>
                  <td className="px-4 py-2.5 text-[var(--text-muted)]">{formatDate(r.createdAt, db.settings.dateFormat)}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
