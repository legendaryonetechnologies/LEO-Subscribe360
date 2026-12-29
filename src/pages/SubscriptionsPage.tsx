import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Table as TableIcon,
  LayoutGrid,
  CalendarDays,
  Download,
  Eye,
  Archive,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { customerFormSchema, subscriptionFormSchema } from '../lib/validation';
import { computeSubscriptionMrr } from '../lib/calculations';
import { formatCurrency, formatDate } from '../lib/format';
import { exportToCsv } from '../lib/exports';
import { Subscription } from '../types/domain';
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

export const SubscriptionsPage: React.FC = () => {
  const { db, createSubscription, createCustomer, archiveSubscription, addToast } = useAppStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.subscriptions;

  const [viewMode, setViewMode] = useState<'table' | 'cohorts' | 'calendar'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  // Enroll Subscription modal
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [customerId, setCustomerId] = useState(db.customers[0]?.id ?? '');
  const activePlans = db.plans.filter((p) => !p.archived && p.type === 'plan' && p.status === 'active');
  const [planId, setPlanId] = useState(activePlans[0]?.id ?? '');
  const [startDate, setStartDate] = useState('2026-12-28');
  const [endDate, setEndDate] = useState('2027-12-27');
  const [renewalDate, setRenewalDate] = useState('2027-01-28');
  const [trialStatus, setTrialStatus] = useState<Subscription['trialStatus']>('none');
  const [autoRenew, setAutoRenew] = useState(true);
  const [status, setStatus] = useState<Subscription['status']>('active');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [owner, setOwner] = useState(db.settings.activeUserName.replace(' (Demo Admin)', ''));
  const [branch, setBranch] = useState(db.settings.branches[0] ?? 'Chennai HQ');
  const [notes, setNotes] = useState('');
  const [subErrors, setSubErrors] = useState<Record<string, string>>({});

  // Create Customer modal
  const [cusModalOpen, setCusModalOpen] = useState(false);
  const [cAlias, setCAlias] = useState('');
  const [cLegal, setCLegal] = useState('');
  const [cCity, setCCity] = useState('Chennai');
  const [cState, setCState] = useState('Tamil Nadu');
  const [cContact, setCContact] = useState('');
  const [cPhone, setCPhone] = useState('+91 98400 00199');
  const [cEmail, setCEmail] = useState('');
  const [cSegment, setCSegment] = useState<'SME' | 'Mid-Market' | 'Enterprise' | 'Startup'>('SME');
  const [cusErrors, setCusErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.subscriptions.filter((s) => {
      if (!showArchived && s.archived) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (branchFilter !== 'all' && s.branch !== branchFilter) return false;
      if (!q) return true;
      const cust = db.customers.find((c) => c.id === s.customerId);
      return (
        s.subscriptionId.toLowerCase().includes(q) ||
        s.refId.toLowerCase().includes(q) ||
        s.planNameSnapshot.toLowerCase().includes(q) ||
        (cust?.alias ?? '').toLowerCase().includes(q) ||
        (cust?.city ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.subscriptions, db.customers, search, statusFilter, branchFilter, showArchived]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, Subscription[]>();
    for (const s of [...filtered].sort((a, b) => a.renewalDate.localeCompare(b.renewalDate))) {
      const m = s.renewalDate.slice(0, 7);
      const list = map.get(m) ?? [];
      list.push(s);
      map.set(m, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = subscriptionFormSchema.safeParse({
      customerId,
      planId,
      startDate,
      endDate,
      renewalDate,
      trialStatus,
      autoRenew,
      status,
      discountPercent: Number(discountPercent),
      owner,
      branch,
      notes,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) errs[issue.path.join('.')] = issue.message;
      setSubErrors(errs);
      return;
    }
    const res = createSubscription(parsed.data);
    if (!res.ok) {
      setSubErrors({ customerId: res.error ?? 'Could not enroll subscription.' });
      return;
    }
    setSubErrors({});
    setSubModalOpen(false);
    setNotes('');
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerFormSchema.safeParse({
      alias: cAlias,
      legalName: cLegal,
      city: cCity,
      state: cState,
      contactName: cContact,
      contactPhone: cPhone,
      contactEmail: cEmail,
      segment: cSegment,
      notes: '',
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) errs[issue.path.join('.')] = issue.message;
      setCusErrors(errs);
      return;
    }
    const res = createCustomer(parsed.data);
    if (res.ok && res.id) {
      setCustomerId(res.id);
      setCusModalOpen(false);
      setCAlias('');
      setCLegal('');
      setCContact('');
      setCEmail('');
      setCusErrors({});
    }
  };

  const handleExport = () => {
    exportToCsv(
      'leo-subscribe360-subscriptions',
      ['Subscription ID', 'Customer Alias', 'Plan Version', 'Start', 'End', 'Renewal', 'Trial', 'Auto-Renew', 'Status', 'MRR Est.'],
      filtered.map((s) => {
        const cust = db.customers.find((c) => c.id === s.customerId);
        return [
          s.subscriptionId,
          cust?.alias ?? '—',
          `${s.planNameSnapshot} v${s.planVersionSnapshot}`,
          s.startDate,
          s.endDate,
          s.renewalDate,
          s.trialStatus,
          s.autoRenew ? 'Yes' : 'No',
          s.status,
          computeSubscriptionMrr(s),
        ];
      })
    );
    addToast('Exported CSV', `${filtered.length} subscription(s) exported.`);
  };

  return (
    <div>
      <PageHeader
        title="Customer & Subscription Registry"
        subtitle="Manage fictional customer aliases, multiple subscriptions, plan version snapshots, trials and renewal schedules."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {perms.write && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setCusModalOpen(true)}>
                  <UserPlus className="h-3.5 w-3.5" /> New Customer
                </Button>
                <Button variant="aqua" size="sm" onClick={() => setSubModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Enroll Subscription
                </Button>
              </>
            )}
          </>
        }
      />

      <Card className="mb-4 p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer alias, city, SUB ID, plan..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="trial">Trial</option>
            <option value="past_due">Past Due</option>
            <option value="paused">Paused</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Branches</option>
            {db.settings.branches.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="rounded" />
            Archived
          </label>
          <div className="ml-auto flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-surface-alt)]">
            {([
              ['table', TableIcon, 'Table'],
              ['cohorts', LayoutGrid, 'Cohorts'],
              ['calendar', CalendarDays, 'Renewals'],
            ] as const).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  viewMode === mode ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No subscriptions found"
            description="Change your filter criteria or enroll a fictional subscriber."
          />
        </Card>
      ) : viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Subscription ID</th>
                  <th className="px-4 py-3 font-semibold">Customer Alias</th>
                  <th className="px-4 py-3 font-semibold">Plan Version</th>
                  <th className="px-4 py-3 font-semibold">Start / End</th>
                  <th className="px-4 py-3 font-semibold">Trial Status</th>
                  <th className="px-4 py-3 font-semibold">Renewal Date</th>
                  <th className="px-4 py-3 font-semibold">MRR Est.</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((s) => {
                  const cust = db.customers.find((c) => c.id === s.customerId);
                  return (
                    <tr key={s.id} className="hover:bg-[var(--bg-surface-alt)]/60">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link to={`/subscriptions/${s.id}`} className="font-bold text-[var(--brand-purple)] dark:text-purple-300 hover:underline">
                          {s.subscriptionId}
                        </Link>
                        <div className="text-[10px] text-[var(--text-muted)]">{s.branch}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--text-primary)]">{cust?.alias ?? '—'}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{cust?.city}, {cust?.segment}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-[var(--text-primary)]">{s.planNameSnapshot}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">v{s.planVersionSnapshot} • {s.addons.length} add-on(s)</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                        {formatDate(s.startDate, db.settings.dateFormat)} – {formatDate(s.endDate, db.settings.dateFormat)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={s.trialStatus} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium">
                        {formatDate(s.renewalDate, db.settings.dateFormat)}
                        <div className="text-[10px] text-[var(--text-muted)]">
                          Auto-renew: {s.autoRenew ? 'On (demo)' : 'Off'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold text-[var(--brand-aqua)]">
                        {formatCurrency(computeSubscriptionMrr(s), db.settings.currency, db.settings.locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={s.archived ? 'archived' : s.status} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => navigate(`/subscriptions/${s.id}`)}>
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {perms.archive && (
                            <Button variant="ghost" size="sm" onClick={() => archiveSubscription(s.id, !s.archived)}>
                              <Archive className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : viewMode === 'cohorts' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => {
            const cust = db.customers.find((c) => c.id === s.customerId);
            const invCount = db.invoices.filter((i) => !i.archived && i.subscriptionId === s.id).length;
            const overdue = db.invoices.filter((i) => !i.archived && i.subscriptionId === s.id && i.status === 'overdue').length;
            return (
              <Card key={s.id} className="p-4 hover:border-cyan-500/45 transition-colors flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-[var(--brand-purple)] dark:text-purple-300">{s.subscriptionId}</div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{cust?.alias ?? '—'}</h3>
                    <div className="text-xs text-[var(--text-muted)]">{cust?.city} • {cust?.segment}</div>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <div className="mt-3 rounded-lg bg-[var(--bg-surface-alt)] px-3 py-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Plan Snapshot</span>
                    <span className="font-semibold">{s.planNameSnapshot} (v{s.planVersionSnapshot})</span>
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className="text-[var(--text-muted)]">MRR Estimate</span>
                    <span className="font-bold text-[var(--brand-aqua)]">{formatCurrency(computeSubscriptionMrr(s), db.settings.currency, db.settings.locale)}</span>
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className="text-[var(--text-muted)]">Renewal Date</span>
                    <span className="font-medium">{formatDate(s.renewalDate, db.settings.dateFormat)}</span>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
                  <span>{invCount} invoice(s){overdue > 0 ? ` • ${overdue} overdue` : ''}</span>
                  <Link to={`/subscriptions/${s.id}`} className="font-semibold text-[var(--brand-aqua)] hover:underline">
                    Manage →
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByMonth.map(([month, items]) => (
            <Card key={month} className="overflow-hidden">
              <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] px-4 py-2.5 flex items-center justify-between">
                <span className="font-display text-sm font-bold text-[var(--text-primary)]">Renewal Month: {month}</span>
                <span className="text-xs font-semibold text-[var(--brand-aqua)]">{items.length} subscription(s)</span>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {items.map((s) => {
                  const cust = db.customers.find((c) => c.id === s.customerId);
                  return (
                    <Link
                      key={s.id}
                      to={`/subscriptions/${s.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-[var(--bg-surface-alt)]/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="rounded-lg bg-[var(--brand-purple-soft)] px-2.5 py-1.5 text-center font-bold text-[var(--brand-purple)] shrink-0">
                          {formatDate(s.renewalDate, 'dd MMM yyyy')}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] truncate">{cust?.alias} — {s.subscriptionId}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{s.planNameSnapshot} • Auto-renew {s.autoRenew ? 'On' : 'Off'}</div>
                        </div>
                      </div>
                      <StatusBadge status={s.status} />
                    </Link>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Enroll Subscription Modal */}
      <Modal open={subModalOpen} onClose={() => setSubModalOpen(false)} title="Enroll New Subscription" subtitle="Automatically creates a plan price snapshot and initializes cycle entitlements." size="lg">
        <form onSubmit={handleEnroll} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Customer Alias" required error={subErrors.customerId}>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputClass}>
                {db.customers.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>{c.alias} ({c.city})</option>
                ))}
              </select>
            </Field>
            <Field label="Selected Active Plan" required error={subErrors.planId}>
              <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={inputClass}>
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (v{p.version}) — {formatCurrency(p.price, p.currency, db.settings.locale)}/{p.billingInterval}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Start Date" required>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="End Date" required error={subErrors.endDate}>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Next Renewal Date" required>
              <input type="date" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value as Subscription['status'])} className={inputClass}>
                <option value="active">Active</option>
                <option value="trial">Trial</option>
                <option value="paused">Paused</option>
              </select>
            </Field>
            <Field label="Trial Status">
              <select value={trialStatus} onChange={(e) => setTrialStatus(e.target.value as Subscription['trialStatus'])} className={inputClass}>
                <option value="none">None</option>
                <option value="in_trial">In Trial</option>
                <option value="converted">Converted</option>
              </select>
            </Field>
            <Field label="Discount %">
              <input type="number" min={0} max={100} value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Branch">
              <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inputClass}>
                {db.settings.branches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
            <Field label="Account Owner" required>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} className={inputClass} />
            </Field>
            <label className="mt-4 flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} className="rounded" />
              Auto-renew demo preference enabled
            </label>
          </div>
          <Field label="Notes">
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => setSubModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Enroll Subscription</Button>
          </div>
        </form>
      </Modal>

      {/* New Customer Modal */}
      <Modal open={cusModalOpen} onClose={() => setCusModalOpen(false)} title="Add Fictional Customer Account" subtitle="Synthetic demo data only — do not enter real personal information." size="md">
        <form onSubmit={handleAddCustomer} className="space-y-3">
          <Field label="Customer Alias" required error={cusErrors.alias}>
            <input value={cAlias} onChange={(e) => setCAlias(e.target.value)} placeholder="e.g. Madurai Textiles" className={inputClass} />
          </Field>
          <Field label="Business Name (Demo)" required error={cusErrors.legalName}>
            <input value={cLegal} onChange={(e) => setCLegal(e.target.value)} placeholder="e.g. Madurai Textiles LLP (Demo)" className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" required>
              <input value={cCity} onChange={(e) => setCCity(e.target.value)} className={inputClass} />
            </Field>
            <Field label="State" required>
              <input value={cState} onChange={(e) => setCState(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Segment">
            <select value={cSegment} onChange={(e) => setCSegment(e.target.value as typeof cSegment)} className={inputClass}>
              <option value="Startup">Startup</option>
              <option value="SME">SME</option>
              <option value="Mid-Market">Mid-Market</option>
              <option value="Enterprise">Enterprise</option>
            </select>
          </Field>
          <Field label="Contact Name (Demo)" required error={cusErrors.contactName}>
            <input value={cContact} onChange={(e) => setCContact(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Demo Phone" required error={cusErrors.contactPhone}>
              <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Demo Email" required error={cusErrors.contactEmail}>
              <input type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="ops@example.com" className={inputClass} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCusModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Create Customer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
