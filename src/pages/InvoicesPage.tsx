import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Download, Eye, Receipt, FileSpreadsheet, FileText } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { previewCycleInvoice } from '../lib/calculations';
import { invoiceCreateSchema } from '../lib/validation';
import { formatCurrency, formatDate } from '../lib/format';
import { exportTableToPdf, exportToCsv, exportToExcel } from '../lib/exports';
import { Invoice } from '../types/domain';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  inputClass,
} from '../components/ui';

export const InvoicesPage: React.FC = () => {
  const { db, generateCycleInvoice, issueDraftInvoice, addToast } = useAppStore();
  const navigate = useNavigate();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.invoices;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');

  const liveSubs = db.subscriptions.filter((s) => !s.archived && s.status !== 'cancelled');
  const [modalOpen, setModalOpen] = useState(false);
  const [subscriptionId, setSubscriptionId] = useState(liveSubs[0]?.id ?? '');
  const [periodKey, setPeriodKey] = useState('2027-01');
  const [periodStart, setPeriodStart] = useState('2027-01-01');
  const [periodEnd, setPeriodEnd] = useState('2027-01-31');
  const [prorationRule, setProrationRule] = useState<Invoice['prorationRule']>(db.settings.defaultProrationRule);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [dueDate, setDueDate] = useState('2027-01-16');
  const [notes, setNotes] = useState('');
  const [asDraft, setAsDraft] = useState(false);
  const [formError, setFormError] = useState('');

  const selectedSub = liveSubs.find((s) => s.id === subscriptionId);
  const preview = useMemo(() => {
    if (!selectedSub) return null;
    return previewCycleInvoice(selectedSub, periodStart, periodEnd, prorationRule, Number(discountAmount) || 0);
  }, [selectedSub, periodStart, periodEnd, prorationRule, discountAmount]);

  const periods = useMemo(() => {
    const set = new Set(db.invoices.map((i) => i.periodKey));
    return Array.from(set).sort().reverse();
  }, [db.invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.invoices.filter((i) => {
      if (i.archived) return false;
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (periodFilter !== 'all' && i.periodKey !== periodFilter) return false;
      if (!q) return true;
      const cust = db.customers.find((c) => c.id === i.customerId);
      const sub = db.subscriptions.find((s) => s.id === i.subscriptionId);
      return (
        i.invoiceNumber.toLowerCase().includes(q) ||
        i.periodKey.toLowerCase().includes(q) ||
        (cust?.alias ?? '').toLowerCase().includes(q) ||
        (sub?.subscriptionId ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.invoices, db.customers, db.subscriptions, search, statusFilter, periodFilter]);

  const totals = useMemo(() => {
    const live = filtered.filter((i) => i.status !== 'voided' && i.status !== 'reversed');
    return {
      total: live.reduce((s, i) => s + i.totalAmount, 0),
      paid: live.reduce((s, i) => s + i.paidAmount, 0),
      balance: live.reduce((s, i) => s + i.balanceAmount, 0),
    };
  }, [filtered]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = invoiceCreateSchema.safeParse({
      subscriptionId,
      periodKey,
      periodStart,
      periodEnd,
      prorationRule,
      discountAmount: Number(discountAmount) || 0,
      dueDate,
      notes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid invoice input.');
      return;
    }
    const res = generateCycleInvoice({ ...parsed.data, asDraft });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not generate invoice.');
      return;
    }
    setFormError('');
    setModalOpen(false);
    setNotes('');
    if (res.id) navigate(`/invoices/${res.id}`);
  };

  const exportRows = () =>
    filtered.map((i) => {
      const cust = db.customers.find((c) => c.id === i.customerId);
      const sub = db.subscriptions.find((s) => s.id === i.subscriptionId);
      return [
        i.invoiceNumber,
        cust?.alias ?? '—',
        sub?.subscriptionId ?? '—',
        i.periodKey,
        i.planRate,
        i.addonsTotal,
        i.prorationRule,
        i.discountAmount,
        i.totalAmount,
        i.paidAmount,
        i.balanceAmount,
        i.dueDate,
        i.status,
      ];
    });

  const exportHeaders = ['Invoice #', 'Customer', 'Subscription', 'Period', 'Plan Rate', 'Add-ons', 'Proration', 'Discount', 'Total', 'Paid', 'Balance', 'Due Date', 'Status'];

  return (
    <div>
      <PageHeader
        title="Billing Cycle & Invoices"
        subtitle="Generate one local demo invoice per subscription cycle with live proration preview. No payment gateway or real charges."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => { exportToCsv('leo-subscribe360-invoices', exportHeaders, exportRows()); addToast('CSV exported'); }}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => { exportToExcel('leo-subscribe360-invoices', 'Invoices', exportHeaders, exportRows()); addToast('Excel exported'); }}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                exportTableToPdf({
                  title: 'Billing Cycle Invoices',
                  subtitle: `Period: ${periodFilter === 'all' ? 'All Periods' : periodFilter}`,
                  settings: db.settings,
                  headers: ['Invoice #', 'Customer', 'Period', 'Total', 'Paid', 'Balance', 'Due', 'Status'],
                  rows: filtered.map((i) => {
                    const cust = db.customers.find((c) => c.id === i.customerId);
                    return [
                      i.invoiceNumber,
                      cust?.alias ?? '—',
                      i.periodKey,
                      formatCurrency(i.totalAmount, i.currency, db.settings.locale),
                      formatCurrency(i.paidAmount, i.currency, db.settings.locale),
                      formatCurrency(i.balanceAmount, i.currency, db.settings.locale),
                      i.dueDate,
                      i.status,
                    ];
                  }),
                  filename: 'leo-subscribe360-invoices',
                  summaryLine: `Filtered Totals — Billed: ${formatCurrency(totals.total, db.settings.currency, db.settings.locale)} | Paid: ${formatCurrency(totals.paid, db.settings.currency, db.settings.locale)} | Balance: ${formatCurrency(totals.balance, db.settings.currency, db.settings.locale)}`,
                });
                addToast('PDF exported');
              }}
            >
              <FileText className="h-3.5 w-3.5" /> PDF
            </Button>
            {perms.write && (
              <Button variant="aqua" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Generate Cycle Invoice
              </Button>
            )}
          </>
        }
      />

      {/* Summary strip */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Filtered Billed Total</div>
          <div className="mt-1 font-display text-lg font-extrabold text-[var(--text-primary)]">
            {formatCurrency(totals.total, db.settings.currency, db.settings.locale)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Recorded Demo Payments</div>
          <div className="mt-1 font-display text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totals.paid, db.settings.currency, db.settings.locale)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Outstanding Balance</div>
          <div className="mt-1 font-display text-lg font-extrabold text-rose-600 dark:text-rose-400">
            {formatCurrency(totals.balance, db.settings.currency, db.settings.locale)}
          </div>
        </Card>
      </div>

      <Card className="mb-4 p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice #, customer, SUB ID..." className={`${inputClass} pl-9`} />
          </div>
          <select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Periods</option>
            {periods.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="issued">Issued</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="voided">Voided</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={<Receipt className="h-6 w-6" />} title="No invoices found" description="Adjust filters or generate a local billing cycle invoice." /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Subscription / Customer</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Plan / Add-ons</th>
                  <th className="px-4 py-3 font-semibold">Proration</th>
                  <th className="px-4 py-3 font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Balance</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((i) => {
                  const cust = db.customers.find((c) => c.id === i.customerId);
                  const sub = db.subscriptions.find((s) => s.id === i.subscriptionId);
                  return (
                    <tr key={i.id} className="hover:bg-[var(--bg-surface-alt)]/60">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link to={`/invoices/${i.id}`} className="font-bold text-[var(--brand-purple)] dark:text-purple-300 hover:underline">
                          {i.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{cust?.alias ?? '—'}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{sub?.subscriptionId}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium">{i.periodKey}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatCurrency(i.planRate, i.currency, db.settings.locale)}
                        {i.addonsTotal > 0 && <div className="text-[10px] text-[var(--text-muted)]">+ {formatCurrency(i.addonsTotal, i.currency, db.settings.locale)} add-ons</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                        {i.prorationRule} ({(i.prorationFactor * 100).toFixed(0)}%)
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold">{formatCurrency(i.totalAmount, i.currency, db.settings.locale)}</td>
                      <td className={`px-4 py-3 whitespace-nowrap font-bold ${i.balanceAmount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'}`}>
                        {formatCurrency(i.balanceAmount, i.currency, db.settings.locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--text-muted)]">{formatDate(i.dueDate, db.settings.dateFormat)}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={i.status} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex gap-1">
                          {perms.approve && i.status === 'draft' && (
                            <Button variant="ghost" size="sm" onClick={() => issueDraftInvoice(i.id)}>Issue</Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => navigate(`/invoices/${i.id}`)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Generate Invoice Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Generate Local Cycle Invoice" subtitle="Enforces one active invoice per subscription + billing period. Includes transparent proration preview." size="lg">
        <form onSubmit={handleCreate} className="space-y-3.5">
          {formError && (
            <div className="rounded-lg border border-rose-500/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger)]">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Subscription" required>
              <select value={subscriptionId} onChange={(e) => setSubscriptionId(e.target.value)} className={inputClass}>
                {liveSubs.map((s) => {
                  const c = db.customers.find((x) => x.id === s.customerId);
                  return <option key={s.id} value={s.id}>{c?.alias} — {s.subscriptionId} ({s.planNameSnapshot})</option>;
                })}
              </select>
            </Field>
            <Field label="Billing Period (YYYY-MM)" required>
              <input value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} placeholder="2027-01" className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Cycle Start" required>
              <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Cycle End" required>
              <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Due Date" required>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Proration Rule" required>
              <select value={prorationRule} onChange={(e) => setProrationRule(e.target.value as Invoice['prorationRule'])} className={inputClass}>
                <option value="none">None (Full 100% Cycle)</option>
                <option value="daily_30">Daily (30-day standard basis)</option>
                <option value="daily_actual">Daily (Actual calendar days)</option>
                <option value="half_cycle">Flat Half-Cycle (50%)</option>
              </select>
            </Field>
            <Field label={`Manual Discount (${db.settings.currency})`} hint="Leave 0 to apply subscription discount % if set.">
              <input type="number" min={0} step="0.01" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className={inputClass} />
            </Field>
          </div>

          {preview && (
            <div className="rounded-xl border border-cyan-500/30 bg-[var(--brand-aqua-soft)] p-3.5 text-xs space-y-1.5">
              <div className="font-bold text-[var(--brand-aqua)]">Live Proration &amp; Invoice Preview (Local Arithmetic)</div>
              <div className="text-[var(--text-secondary)]">{preview.prorationNote}</div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-cyan-500/20 sm:grid-cols-4">
                <div><span className="text-[var(--text-muted)]">Plan Rate:</span> <strong className="block">{formatCurrency(preview.planRate, db.settings.currency, db.settings.locale)}</strong></div>
                <div><span className="text-[var(--text-muted)]">Subtotal:</span> <strong className="block">{formatCurrency(preview.subtotal, db.settings.currency, db.settings.locale)}</strong></div>
                <div><span className="text-[var(--text-muted)]">Discount:</span> <strong className="block">- {formatCurrency(preview.discountAmount, db.settings.currency, db.settings.locale)}</strong></div>
                <div><span className="text-[var(--text-muted)]">Net Invoice:</span> <strong className="block text-[var(--text-primary)]">{formatCurrency(preview.totalAmount, db.settings.currency, db.settings.locale)}</strong></div>
              </div>
            </div>
          )}

          <Field label="Notes">
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={asDraft} onChange={(e) => setAsDraft(e.target.checked)} className="rounded" />
            Save as Draft first (requires Issue action)
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Generate Local Invoice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
