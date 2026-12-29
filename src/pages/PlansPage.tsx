import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Layers,
  LayoutGrid,
  Table as TableIcon,
  Copy,
  Archive,
  CheckCircle2,
  Download,
  Eye,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { planFormSchema } from '../lib/validation';
import { formatCurrency, formatDate, labelInterval } from '../lib/format';
import { exportToCsv } from '../lib/exports';
import { Plan, PlanEntitlement } from '../types/domain';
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

export const PlansPage: React.FC = () => {
  const { db, createPlan, approvePlan, archivePlan, duplicatePlan, addToast } = useAppStore();
  const navigate = useNavigate();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.plans;

  const [viewMode, setViewMode] = useState<'table' | 'matrix'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [intervalFilter, setIntervalFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [productService, setProductService] = useState('Subscribe360 Core Workspace');
  const [type, setType] = useState<'plan' | 'addon'>('plan');
  const [billingInterval, setBillingInterval] = useState<Plan['billingInterval']>('monthly');
  const [price, setPrice] = useState('4999');
  const [trialDays, setTrialDays] = useState(String(db.settings.defaultTrialDays));
  const [active, setActive] = useState(false);
  const [includedSummary, setIncludedSummary] = useState('');
  const [description, setDescription] = useState('');
  const [changeNote, setChangeNote] = useState('Initial version');
  const [entitlements, setEntitlements] = useState<PlanEntitlement[]>([
    { key: 'seats', label: 'Team Seats', unit: 'seats', allocatedAmount: 10, resetPerCycle: false },
    { key: 'api_calls', label: 'API Requests', unit: 'calls', allocatedAmount: 10000, resetPerCycle: true },
  ]);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.plans.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (intervalFilter !== 'all' && p.billingInterval !== intervalFilter) return false;
      if (!q) return true;
      return (
        p.refId.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.productService.toLowerCase().includes(q)
      );
    });
  }, [db.plans, search, statusFilter, typeFilter, intervalFilter, showArchived]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = planFormSchema.safeParse({
      code,
      name,
      productService,
      type,
      billingInterval,
      price: Number(price),
      trialDays: Number(trialDays),
      active,
      includedSummary,
      description,
      changeNote,
      entitlements,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        errs[issue.path.join('.')] = issue.message;
      }
      setFormErrors(errs);
      return;
    }
    const res = createPlan(parsed.data);
    if (!res.ok) {
      setFormErrors({ code: res.error ?? 'Unable to create plan.' });
      return;
    }
    setFormErrors({});
    setModalOpen(false);
    setCode('');
    setName('');
    setIncludedSummary('');
    setDescription('');
  };

  const handleExport = () => {
    exportToCsv(
      'leo-subscribe360-plans',
      ['Ref ID', 'Code', 'Name', 'Product/Service', 'Type', 'Interval', 'Price', 'Trial Days', 'Version', 'Status'],
      filtered.map((p) => [
        p.refId,
        p.code,
        p.name,
        p.productService,
        p.type,
        p.billingInterval,
        p.price,
        p.trialDays,
        `v${p.version}`,
        p.status,
      ])
    );
    addToast('Exported CSV', `${filtered.length} plan(s) exported.`);
  };

  return (
    <div>
      <PageHeader
        title="Plans & Add-ons Catalog"
        subtitle="Version plan pricing, define included credits/entitlements and optional add-ons. No external provisioning occurs."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {perms.write && (
              <Button variant="aqua" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Plan / Add-on
              </Button>
            )}
          </>
        }
      />

      {/* Filter bar */}
      <Card className="mb-4 p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plan code, name, or product..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Types</option>
            <option value="plan">Base Plans</option>
            <option value="addon">Add-ons</option>
          </select>
          <select value={intervalFilter} onChange={(e) => setIntervalFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Intervals</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="deprecated">Deprecated</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded"
            />
            Show archived
          </label>
          <div className="ml-auto flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-surface-alt)]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                viewMode === 'matrix' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Matrix
            </button>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="No matching plans"
            description="Adjust your filters or create a new versioned subscription plan or add-on."
          />
        </Card>
      ) : viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref / Code</th>
                  <th className="px-4 py-3 font-semibold">Plan &amp; Product/Service</th>
                  <th className="px-4 py-3 font-semibold">Interval</th>
                  <th className="px-4 py-3 font-semibold">Price</th>
                  <th className="px-4 py-3 font-semibold">Included Credits / Features</th>
                  <th className="px-4 py-3 font-semibold">Trial</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-surface-alt)]/60">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-bold text-[var(--brand-purple)] dark:text-purple-300">{p.code}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{p.refId} • v{p.version}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/plans/${p.id}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--brand-aqua)]">
                        {p.name}
                      </Link>
                      <div className="text-[11px] text-[var(--text-muted)]">{p.productService} • <span className="capitalize">{p.type}</span></div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{labelInterval(p.billingInterval)}</td>
                    <td className="px-4 py-3 font-bold whitespace-nowrap text-[var(--text-primary)]">
                      {formatCurrency(p.price, p.currency, db.settings.locale)}
                    </td>
                    <td className="px-4 py-3 max-w-[260px] truncate text-[var(--text-secondary)]" title={p.includedSummary}>
                      {p.includedSummary}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{p.trialDays} days</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={p.archived ? 'archived' : p.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--text-muted)]">
                      {formatDate(p.updatedAt, db.settings.dateFormat)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/plans/${p.id}`)} title="View details">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {perms.approve && p.status === 'draft' && (
                          <Button variant="ghost" size="sm" onClick={() => approvePlan(p.id)} title="Approve & activate">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          </Button>
                        )}
                        {perms.write && (
                          <Button variant="ghost" size="sm" onClick={() => duplicatePlan(p.id)} title="Duplicate">
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {perms.archive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => archivePlan(p.id, !p.archived)}
                            title={p.archived ? 'Restore' : 'Archive'}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const linkedCount = db.subscriptions.filter((s) => !s.archived && s.planId === p.id).length;
            return (
              <Card key={p.id} className="flex flex-col p-5 hover:border-cyan-500/45 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[var(--brand-purple-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand-purple)]">
                        {p.code}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">v{p.version}</span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">{p.name}</h3>
                    <p className="text-xs text-[var(--text-muted)]">{p.productService}</p>
                  </div>
                  <StatusBadge status={p.archived ? 'archived' : p.status} />
                </div>
                <div className="my-4 flex items-baseline gap-1">
                  <span className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                    {formatCurrency(p.price, p.currency, db.settings.locale)}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">/ {p.billingInterval}</span>
                </div>
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs flex-1">
                  {p.entitlements.map((e) => (
                    <div key={e.key} className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">{e.label}</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {e.allocatedAmount.toLocaleString('en-IN')} {e.unit}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                  <span>{linkedCount} linked subscription(s)</span>
                  <Link to={`/plans/${p.id}`} className="font-semibold text-[var(--brand-aqua)] hover:underline">
                    View &amp; Revisions →
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Plan or Add-on"
        subtitle="Define pricing, billing interval, trial length, and included entitlements."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Plan Code" required error={formErrors.code}>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. PRO-M" className={inputClass} />
            </Field>
            <Field label="Type" required>
              <select value={type} onChange={(e) => setType(e.target.value as 'plan' | 'addon')} className={inputClass}>
                <option value="plan">Base Plan</option>
                <option value="addon">Optional Add-on</option>
              </select>
            </Field>
            <Field label="Billing Interval" required>
              <select value={billingInterval} onChange={(e) => setBillingInterval(e.target.value as Plan['billingInterval'])} className={inputClass}>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Plan Name" required error={formErrors.name}>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pro Monthly" className={inputClass} />
            </Field>
            <Field label="Product / Service" required error={formErrors.productService}>
              <input value={productService} onChange={(e) => setProductService(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={`Price (${db.settings.currency})`} required error={formErrors.price}>
              <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Trial Length (days)" required error={formErrors.trialDays}>
              <input type="number" min={0} max={365} value={trialDays} onChange={(e) => setTrialDays(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Status">
              <label className="mt-2 flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="rounded" />
                Mark Active immediately
              </label>
            </Field>
          </div>
          <Field label="Included Credits / Features Summary" required error={formErrors.includedSummary}>
            <input value={includedSummary} onChange={(e) => setIncludedSummary(e.target.value)} placeholder="e.g. 20 seats, 40,000 API calls" className={inputClass} />
          </Field>
          <Field label="Description">
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </Field>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)]">Entitlements</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setEntitlements((prev) => [
                    ...prev,
                    { key: `benefit_${prev.length + 1}`, label: 'New Benefit', unit: 'units', allocatedAmount: 100, resetPerCycle: true },
                  ])
                }
              >
                <Plus className="h-3 w-3" /> Add Row
              </Button>
            </div>
            <div className="space-y-2">
              {entitlements.map((ent, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className={`${inputClass} col-span-4 py-1.5 text-xs`}
                    value={ent.label}
                    onChange={(e) =>
                      setEntitlements((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    placeholder="Label"
                  />
                  <input
                    type="number"
                    min={0}
                    className={`${inputClass} col-span-3 py-1.5 text-xs`}
                    value={ent.allocatedAmount}
                    onChange={(e) =>
                      setEntitlements((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, allocatedAmount: Number(e.target.value) } : x))
                      )
                    }
                  />
                  <input
                    className={`${inputClass} col-span-2 py-1.5 text-xs`}
                    value={ent.unit}
                    onChange={(e) =>
                      setEntitlements((prev) => prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))
                    }
                    placeholder="Unit"
                  />
                  <label className="col-span-2 flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={ent.resetPerCycle}
                      onChange={(e) =>
                        setEntitlements((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, resetPerCycle: e.target.checked } : x))
                        )
                      }
                    />
                    Reset
                  </label>
                  <button
                    type="button"
                    className="col-span-1 text-rose-500 hover:text-rose-700 flex justify-center"
                    onClick={() => entitlements.length > 1 && setEntitlements((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove entitlement"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <Field label="Revision Change Note">
            <input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} className={inputClass} />
          </Field>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Save Plan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
