import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Download,
  Archive,
  Activity,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { computeCreditBalances } from '../lib/calculations';
import { usageEntryFormSchema } from '../lib/validation';
import { formatDate } from '../lib/format';
import { exportToCsv } from '../lib/exports';
import { UsageLedgerEntry } from '../types/domain';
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

export const UsageLedgerPage: React.FC = () => {
  const { db, addUsageEntry, resetCycleEntitlements, reviewUsageAdjustment, archiveUsageEntry, addToast } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.usage;

  const [tab, setTab] = useState<'balances' | 'ledger'>('balances');
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const liveSubs = db.subscriptions.filter((s) => !s.archived);
  const [subscriptionId, setSubscriptionId] = useState(liveSubs[0]?.id ?? '');
  const selectedSub = liveSubs.find((s) => s.id === subscriptionId);
  const selectedPlan = db.plans.find((p) => p.id === selectedSub?.planId);
  const [benefitKey, setBenefitKey] = useState(selectedPlan?.entitlements[0]?.key ?? 'api_calls');
  const [entryType, setEntryType] = useState<UsageLedgerEntry['entryType']>('consumption');
  const [allocatedAmount, setAllocatedAmount] = useState('0');
  const [usedDelta, setUsedDelta] = useState('500');
  const [adjustmentAmount, setAdjustmentAmount] = useState('0');
  const [periodKey, setPeriodKey] = useState('2026-12');
  const [actionDate, setActionDate] = useState('2026-12-28');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetSubId, setResetSubId] = useState(liveSubs[0]?.id ?? '');
  const [resetPeriod, setResetPeriod] = useState('2027-01');

  const periods = useMemo(() => {
    const set = new Set(db.usageEntries.map((u) => u.periodKey));
    return Array.from(set).sort().reverse();
  }, [db.usageEntries]);

  const balances = useMemo(() => {
    const all = computeCreditBalances(
      db.usageEntries,
      undefined,
      periodFilter === 'all' ? undefined : periodFilter
    );
    const q = search.trim().toLowerCase();
    return all.filter((b) => {
      if (!q) return true;
      const sub = db.subscriptions.find((s) => s.id === b.subscriptionId);
      const cust = db.customers.find((c) => c.id === sub?.customerId);
      return (
        b.benefitLabel.toLowerCase().includes(q) ||
        (sub?.subscriptionId ?? '').toLowerCase().includes(q) ||
        (cust?.alias ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.usageEntries, db.subscriptions, db.customers, periodFilter, search]);

  const ledger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.usageEntries.filter((u) => {
      if (u.archived) return false;
      if (periodFilter !== 'all' && u.periodKey !== periodFilter) return false;
      if (typeFilter !== 'all' && u.entryType !== typeFilter) return false;
      if (!q) return true;
      const sub = db.subscriptions.find((s) => s.id === u.subscriptionId);
      const cust = db.customers.find((c) => c.id === sub?.customerId);
      return (
        u.refId.toLowerCase().includes(q) ||
        u.benefitLabel.toLowerCase().includes(q) ||
        (sub?.subscriptionId ?? '').toLowerCase().includes(q) ||
        (cust?.alias ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.usageEntries, db.subscriptions, db.customers, periodFilter, typeFilter, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = usageEntryFormSchema.safeParse({
      subscriptionId,
      benefitKey,
      entryType,
      allocatedAmount: Number(allocatedAmount),
      usedDelta: Number(usedDelta),
      adjustmentAmount: Number(adjustmentAmount),
      periodKey,
      actionDate,
      notes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid values.');
      return;
    }
    const res = addUsageEntry(parsed.data);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to log usage.');
      return;
    }
    setFormError('');
    setModalOpen(false);
    setNotes('');
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    const res = resetCycleEntitlements(resetSubId, resetPeriod);
    if (res.ok) setResetModalOpen(false);
    else addToast('Reset skipped', res.error, 'warning');
  };

  const handleExport = () => {
    exportToCsv(
      'leo-subscribe360-usage-ledger',
      ['Ref ID', 'Subscription', 'Benefit', 'Type', 'Period', 'Allocated', 'Used', 'Adjustment', 'Action Date', 'Approval'],
      ledger.map((u) => {
        const sub = db.subscriptions.find((s) => s.id === u.subscriptionId);
        return [u.refId, sub?.subscriptionId ?? u.subscriptionId, u.benefitLabel, u.entryType, u.periodKey, u.allocatedAmount, u.usedDelta, u.adjustmentAmount, u.actionDate, u.approvalStatus];
      })
    );
    addToast('Exported CSV', `${ledger.length} ledger row(s) exported.`);
  };

  return (
    <div>
      <PageHeader
        title="Entitlement & Usage Ledger"
        subtitle="Record benefit consumption and signed adjustments. Cycle resets are idempotent per subscription + period to prevent double deduction."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {perms.write && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setResetModalOpen(true)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Reset Cycle
                </Button>
                <Button variant="aqua" size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Record Usage / Adjustment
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
              placeholder="Search subscription, customer, benefit..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Periods</option>
            {periods.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          {tab === 'ledger' && (
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              <option value="all">All Entry Types</option>
              <option value="allocation">Allocation</option>
              <option value="consumption">Consumption</option>
              <option value="adjustment">Adjustment</option>
              <option value="reset">Cycle Reset</option>
            </select>
          )}
          <div className="ml-auto flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-surface-alt)]">
            <button
              type="button"
              onClick={() => setTab('balances')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${
                tab === 'balances' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Balance Matrix
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${
                tab === 'ledger' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Ledger History ({ledger.length})
            </button>
          </div>
        </div>
      </Card>

      {tab === 'balances' ? (
        balances.length === 0 ? (
          <Card><EmptyState icon={<Activity className="h-6 w-6" />} title="No credit balances" description="Allocate cycle entitlements to begin tracking usage." /></Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {balances.map((b) => {
              const sub = db.subscriptions.find((s) => s.id === b.subscriptionId);
              const cust = db.customers.find((c) => c.id === sub?.customerId);
              const barColor = b.utilizationPercent >= 85 ? 'bg-rose-500' : b.utilizationPercent >= 65 ? 'bg-amber-500' : 'bg-cyan-500';
              return (
                <Card key={`${b.subscriptionId}-${b.benefitKey}-${b.periodKey}`} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[var(--brand-purple)] dark:text-purple-300">{sub?.subscriptionId} • {b.periodKey}</div>
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{cust?.alias ?? '—'}</h3>
                      <div className="text-xs text-[var(--text-muted)]">{b.benefitLabel}</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.utilizationPercent >= 85 ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger)]' : 'bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua)]'}`}>
                      {b.utilizationPercent}%
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-alt)]">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, b.utilizationPercent)}%` }} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="rounded-lg bg-[var(--bg-surface-alt)] py-1.5">
                      <div className="text-[var(--text-muted)]">Pool</div>
                      <div className="font-bold">{(b.allocated + b.adjusted).toLocaleString('en-IN')}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--bg-surface-alt)] py-1.5">
                      <div className="text-[var(--text-muted)]">Used</div>
                      <div className="font-bold">{b.used.toLocaleString('en-IN')}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--brand-aqua-soft)] py-1.5">
                      <div className="text-[var(--brand-aqua)]">Left</div>
                      <div className="font-bold text-[var(--text-primary)]">{b.remaining.toLocaleString('en-IN')}</div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref</th>
                  <th className="px-4 py-3 font-semibold">Subscription</th>
                  <th className="px-4 py-3 font-semibold">Benefit / Credit</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Allocated</th>
                  <th className="px-4 py-3 font-semibold">Used</th>
                  <th className="px-4 py-3 font-semibold">Adjustment</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Approval</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {ledger.map((u) => {
                  const sub = db.subscriptions.find((s) => s.id === u.subscriptionId);
                  const cust = db.customers.find((c) => c.id === sub?.customerId);
                  return (
                    <tr key={u.id} className="hover:bg-[var(--bg-surface-alt)]/60">
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{u.refId}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{cust?.alias ?? '—'}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{sub?.subscriptionId}</div>
                      </td>
                      <td className="px-4 py-3 font-medium">{u.benefitLabel}</td>
                      <td className="px-4 py-3 capitalize">{u.entryType}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.periodKey}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.allocatedAmount ? u.allocatedAmount.toLocaleString('en-IN') : '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-rose-600 font-semibold">{u.usedDelta ? `-${u.usedDelta.toLocaleString('en-IN')}` : '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-cyan-600">
                        {u.adjustmentAmount ? `${u.adjustmentAmount > 0 ? '+' : ''}${u.adjustmentAmount.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--text-muted)]">{formatDate(u.actionDate, db.settings.dateFormat)}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={u.approvalStatus} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex gap-1">
                          {perms.approve && u.entryType === 'adjustment' && u.approvalStatus === 'pending' && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => reviewUsageAdjustment(u.id, 'approved')} title="Approve">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => reviewUsageAdjustment(u.id, 'rejected')} title="Reject">
                                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                            </>
                          )}
                          {perms.archive && (
                            <Button variant="ghost" size="sm" onClick={() => archiveUsageEntry(u.id, true)} title="Archive">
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
      )}

      {/* Record Usage / Adjustment Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Usage or Credit Adjustment" subtitle="Overdrawing balances is blocked automatically. Signed adjustments require Billing Reviewer approval if configured." size="md">
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-500/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger)]">
              {formError}
            </div>
          )}
          <Field label="Subscription" required>
            <select
              value={subscriptionId}
              onChange={(e) => {
                const sid = e.target.value;
                setSubscriptionId(sid);
                const s = liveSubs.find((x) => x.id === sid);
                const pl = db.plans.find((p) => p.id === s?.planId);
                if (pl?.entitlements[0]) setBenefitKey(pl.entitlements[0].key);
              }}
              className={inputClass}
            >
              {liveSubs.map((s) => {
                const c = db.customers.find((x) => x.id === s.customerId);
                return <option key={s.id} value={s.id}>{c?.alias} — {s.subscriptionId}</option>;
              })}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Benefit / Credit" required>
              <select value={benefitKey} onChange={(e) => setBenefitKey(e.target.value)} className={inputClass}>
                {(selectedPlan?.entitlements ?? [{ key: 'api_calls', label: 'API Requests' }]).map((ent) => (
                  <option key={ent.key} value={ent.key}>{ent.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Entry Type" required>
              <select value={entryType} onChange={(e) => setEntryType(e.target.value as UsageLedgerEntry['entryType'])} className={inputClass}>
                <option value="consumption">Consumption</option>
                <option value="adjustment">Adjustment (Approval)</option>
                <option value="allocation">Allocation</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Period (YYYY-MM)" required>
              <input value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} placeholder="2026-12" className={inputClass} />
            </Field>
            <Field label="Action Date" required>
              <input type="date" value={actionDate} onChange={(e) => setActionDate(e.target.value)} className={inputClass} />
            </Field>
          </div>
          {entryType === 'consumption' && (
            <Field label="Used Amount" required>
              <input type="number" min={0} value={usedDelta} onChange={(e) => setUsedDelta(e.target.value)} className={inputClass} />
            </Field>
          )}
          {entryType === 'allocation' && (
            <Field label="Allocated Amount" required>
              <input type="number" min={0} value={allocatedAmount} onChange={(e) => setAllocatedAmount(e.target.value)} className={inputClass} />
            </Field>
          )}
          {entryType === 'adjustment' && (
            <Field label="Signed Adjustment Amount" hint="Use positive to grant courtesy credits or negative to deduct." required>
              <input type="number" value={adjustmentAmount} onChange={(e) => setAdjustmentAmount(e.target.value)} className={inputClass} />
            </Field>
          )}
          <Field label="Notes">
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Save Entry</Button>
          </div>
        </form>
      </Modal>

      {/* Reset Cycle Modal */}
      <Modal open={resetModalOpen} onClose={() => setResetModalOpen(false)} title="Idempotent Cycle Reset" subtitle="Initializes resettable entitlements for a new billing cycle without double allocation." size="md">
        <form onSubmit={handleReset} className="space-y-3">
          <Field label="Subscription" required>
            <select value={resetSubId} onChange={(e) => setResetSubId(e.target.value)} className={inputClass}>
              {liveSubs.map((s) => {
                const c = db.customers.find((x) => x.id === s.customerId);
                return <option key={s.id} value={s.id}>{c?.alias} — {s.subscriptionId}</option>;
              })}
            </select>
          </Field>
          <Field label="Target Billing Period (YYYY-MM)" required>
            <input value={resetPeriod} onChange={(e) => setResetPeriod(e.target.value)} placeholder="2027-01" className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setResetModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Run Safe Reset</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
