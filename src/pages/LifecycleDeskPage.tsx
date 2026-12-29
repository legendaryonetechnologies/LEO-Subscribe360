import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Table as TableIcon, Kanban, CheckCircle2, XCircle, Play, Eye } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { computePlanChangeProration } from '../lib/calculations';
import { formatDate } from '../lib/format';
import { LifecycleActionType } from '../types/domain';
import { Button, Card, EmptyState, Field, Modal, PageHeader, StatusBadge, inputClass } from '../components/ui';

export const LifecycleDeskPage: React.FC = () => {
  const { db, createLifecycleRequest, reviewLifecycleRequest, applyLifecycleRequest } = useAppStore();
  const navigate = useNavigate();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.lifecycle;

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const liveSubs = db.subscriptions.filter((s) => !s.archived);
  const activePlans = db.plans.filter((p) => !p.archived && p.type === 'plan' && p.status === 'active');

  const [subscriptionId, setSubscriptionId] = useState(liveSubs[0]?.id ?? '');
  const [action, setAction] = useState<LifecycleActionType>('upgrade');
  const [effectiveDate, setEffectiveDate] = useState('2026-12-30');
  const [targetPlanId, setTargetPlanId] = useState(activePlans[0]?.id ?? '');
  const [cancelReason, setCancelReason] = useState(db.settings.cancelReasons[0] ?? '');
  const [pauseResumeNote, setPauseResumeNote] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [formError, setFormError] = useState('');

  const selectedSub = liveSubs.find((s) => s.id === subscriptionId);
  const selectedPlan = activePlans.find((p) => p.id === targetPlanId);

  const livePreview = useMemo(() => {
    if (!selectedSub) return null;
    if ((action === 'upgrade' || action === 'downgrade') && selectedPlan && selectedPlan.id !== selectedSub.planId) {
      return computePlanChangeProration(selectedSub, selectedPlan, effectiveDate);
    }
    return null;
  }, [selectedSub, selectedPlan, action, effectiveDate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.lifecycleChanges.filter((l) => {
      if (l.archived) return false;
      if (!q) return true;
      const cust = db.customers.find((c) => c.id === l.customerId);
      return (
        l.refId.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (cust?.alias ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.lifecycleChanges, db.customers, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createLifecycleRequest({
      subscriptionId,
      action,
      effectiveDate,
      targetPlanId: action === 'upgrade' || action === 'downgrade' ? targetPlanId : undefined,
      cancelReason: action === 'cancel' ? cancelReason : undefined,
      pauseResumeNote: action === 'pause' || action === 'resume' ? pauseResumeNote : undefined,
      reviewNotes,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create request.');
      return;
    }
    setFormError('');
    setModalOpen(false);
    setReviewNotes('');
    setPauseResumeNote('');
  };

  const columns = [
    { key: 'pending', title: 'Pending Review', items: filtered.filter((l) => l.approvalStatus === 'pending' && !l.applied) },
    { key: 'approved', title: 'Approved — Ready to Apply', items: filtered.filter((l) => l.approvalStatus === 'approved' && !l.applied) },
    { key: 'applied', title: 'Applied & Audited', items: filtered.filter((l) => l.applied) },
    { key: 'rejected', title: 'Rejected', items: filtered.filter((l) => l.approvalStatus === 'rejected') },
  ];

  return (
    <div>
      <PageHeader
        title="Lifecycle Desk"
        subtitle="Manage upgrades, downgrades, pauses, resumes, cancellations and renewals with explicit invoice/entitlement impact previews."
        actions={
          <>
            <div className="flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-surface-alt)]">
              <button type="button" onClick={() => setViewMode('kanban')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'kanban' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'}`}>
                <Kanban className="h-3.5 w-3.5" /> Board
              </button>
              <button type="button" onClick={() => setViewMode('table')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-muted)]'}`}>
                <TableIcon className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            {perms.write && (
              <Button variant="aqua" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Transition Request
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-4 p-3.5">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search LFC ref, action, customer..." className={`${inputClass} pl-9`} />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState title="No lifecycle requests" description="Create a transition request to preview impacts and apply changes safely." /></Card>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {columns.map((col) => (
            <div key={col.key} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/60 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">{col.title}</h3>
                <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">{col.items.length}</span>
              </div>
              {col.items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border-subtle)] py-6 text-center text-[11px] text-[var(--text-muted)]">None</div>
              ) : (
                col.items.map((lc) => {
                  const cust = db.customers.find((c) => c.id === lc.customerId);
                  return (
                    <Card key={lc.id} className="p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <Link to={`/lifecycle/${lc.id}`} className="text-[11px] font-bold text-[var(--brand-purple)] dark:text-purple-300 hover:underline">
                          {lc.refId}
                        </Link>
                        <StatusBadge status={lc.action} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">{cust?.alias ?? '—'}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">Effective {formatDate(lc.effectiveDate, db.settings.dateFormat)}</div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{lc.nextInvoiceEffect}</p>
                      <div className="flex items-center gap-1 pt-1 border-t border-[var(--border-subtle)]">
                        {perms.approve && lc.approvalStatus === 'pending' && !lc.applied && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => reviewLifecycleRequest(lc.id, 'approved')} title="Approve">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => reviewLifecycleRequest(lc.id, 'rejected')} title="Reject">
                              <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </>
                        )}
                        {perms.approve && lc.approvalStatus === 'approved' && !lc.applied && (
                          <Button variant="aqua" size="sm" onClick={() => applyLifecycleRequest(lc.id)}>
                            <Play className="h-3 w-3" /> Apply
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => navigate(`/lifecycle/${lc.id}`)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref</th>
                  <th className="px-4 py-3 font-semibold">Subscription / Customer</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Effective</th>
                  <th className="px-4 py-3 font-semibold">Previous → Target</th>
                  <th className="px-4 py-3 font-semibold">Next Invoice Preview</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((lc) => {
                  const cust = db.customers.find((c) => c.id === lc.customerId);
                  const sub = db.subscriptions.find((s) => s.id === lc.subscriptionId);
                  return (
                    <tr key={lc.id} className="hover:bg-[var(--bg-surface-alt)]/60">
                      <td className="px-4 py-3 font-bold"><Link to={`/lifecycle/${lc.id}`} className="hover:underline text-[var(--brand-purple)] dark:text-purple-300">{lc.refId}</Link></td>
                      <td className="px-4 py-3"><div className="font-semibold">{cust?.alias}</div><div className="text-[10px] text-[var(--text-muted)]">{sub?.subscriptionId}</div></td>
                      <td className="px-4 py-3 uppercase font-semibold">{lc.action}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDate(lc.effectiveDate, db.settings.dateFormat)}</td>
                      <td className="px-4 py-3">{lc.targetPlanLabel ? `${lc.previousPlanLabel} → ${lc.targetPlanLabel}` : `${lc.previousStatus} → ${lc.targetStatus}`}</td>
                      <td className="px-4 py-3 max-w-[260px] truncate" title={lc.nextInvoiceEffect}>{lc.nextInvoiceEffect}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={lc.applied ? 'applied' : lc.approvalStatus} /></td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/lifecycle/${lc.id}`)}><Eye className="h-3.5 w-3.5" /></Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Lifecycle Transition Request" subtitle="Preview invoice and entitlement effects before approval or application." size="lg">
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {formError && <div className="rounded-lg border border-rose-500/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">{formError}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Subscription" required>
              <select value={subscriptionId} onChange={(e) => setSubscriptionId(e.target.value)} className={inputClass}>
                {liveSubs.map((s) => {
                  const c = db.customers.find((x) => x.id === s.customerId);
                  return <option key={s.id} value={s.id}>{c?.alias} — {s.subscriptionId} ({s.planNameSnapshot})</option>;
                })}
              </select>
            </Field>
            <Field label="Action" required>
              <select value={action} onChange={(e) => setAction(e.target.value as LifecycleActionType)} className={inputClass}>
                <option value="upgrade">Upgrade Plan</option>
                <option value="downgrade">Downgrade Plan</option>
                <option value="pause">Pause Subscription</option>
                <option value="resume">Resume Subscription</option>
                <option value="renew">Renew Cycle</option>
                <option value="cancel">Cancel Subscription</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Effective Date" required>
              <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className={inputClass} />
            </Field>
            {(action === 'upgrade' || action === 'downgrade') && (
              <Field label="Target Plan Version" required>
                <select value={targetPlanId} onChange={(e) => setTargetPlanId(e.target.value)} className={inputClass}>
                  {activePlans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (v{p.version}) — ₹{p.price}/{p.billingInterval}</option>
                  ))}
                </select>
              </Field>
            )}
            {action === 'cancel' && (
              <Field label="Cancel Reason" required>
                <select value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className={inputClass}>
                  {db.settings.cancelReasons.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </Field>
            )}
          </div>
          {(action === 'pause' || action === 'resume') && (
            <Field label="Pause / Resume Note">
              <input value={pauseResumeNote} onChange={(e) => setPauseResumeNote(e.target.value)} placeholder="Reason and expected resume date" className={inputClass} />
            </Field>
          )}
          {livePreview && (
            <div className="rounded-xl border border-cyan-500/30 bg-[var(--brand-aqua-soft)] p-3 text-xs space-y-1">
              <div className="font-bold text-[var(--brand-aqua)]">Adjustment Preview (Estimated)</div>
              <div>{livePreview.nextInvoiceEffect}</div>
              <div className="text-[var(--text-secondary)]">{livePreview.entitlementEffect}</div>
            </div>
          )}
          <Field label="Reviewer / Request Notes">
            <textarea rows={2} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
