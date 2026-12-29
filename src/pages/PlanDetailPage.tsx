import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Archive, Copy, Edit3, History } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { formatCurrency, formatDateTime, labelInterval } from '../lib/format';
import { Button, Card, EmptyState, Field, Modal, PageHeader, StatusBadge, inputClass } from '../components/ui';
import { CommentsPanel } from '../components/CommentsPanel';

export const PlanDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { db, approvePlan, deprecatePlan, archivePlan, duplicatePlan, updatePlan } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.plans;

  const plan = db.plans.find((p) => p.id === id);
  const [editOpen, setEditOpen] = useState(false);
  const [newPrice, setNewPrice] = useState(String(plan?.price ?? 0));
  const [newTrial, setNewTrial] = useState(String(plan?.trialDays ?? 0));
  const [newSummary, setNewSummary] = useState(plan?.includedSummary ?? '');
  const [changeNote, setChangeNote] = useState('Price & entitlement revision');

  if (!plan) {
    return (
      <Card>
        <EmptyState
          title="Plan not found"
          description="The requested plan record does not exist in local storage."
          action={<Button onClick={() => navigate('/plans')}>Back to Plans</Button>}
        />
      </Card>
    );
  }

  const linkedSubs = db.subscriptions.filter((s) => !s.archived && s.planId === plan.id);

  const saveRevision = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updatePlan(
      plan.id,
      {
        price: Math.max(0, Number(newPrice)),
        trialDays: Math.max(0, Math.round(Number(newTrial))),
        includedSummary: newSummary,
      },
      changeNote
    );
    if (res.ok) setEditOpen(false);
  };

  return (
    <div>
      <Link to="/plans" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Plans &amp; Add-ons
      </Link>

      <PageHeader
        title={`${plan.name} (${plan.code})`}
        subtitle={`${plan.refId} • ${plan.productService} • Version ${plan.version}`}
        badge={plan.status.toUpperCase()}
        actions={
          <>
            {perms.write && (
              <Button variant="secondary" size="sm" onClick={() => { setNewPrice(String(plan.price)); setNewTrial(String(plan.trialDays)); setNewSummary(plan.includedSummary); setEditOpen(true); }}>
                <Edit3 className="h-3.5 w-3.5" /> Revise Version
              </Button>
            )}
            {perms.approve && plan.status === 'draft' && (
              <Button variant="aqua" size="sm" onClick={() => approvePlan(plan.id)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Activate
              </Button>
            )}
            {perms.approve && plan.status === 'active' && (
              <Button variant="secondary" size="sm" onClick={() => deprecatePlan(plan.id)}>
                Deprecate
              </Button>
            )}
            {perms.write && (
              <Button variant="secondary" size="sm" onClick={() => duplicatePlan(plan.id)}>
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </Button>
            )}
            {perms.archive && (
              <Button variant="secondary" size="sm" onClick={() => archivePlan(plan.id, !plan.archived)}>
                <Archive className="h-3.5 w-3.5" /> {plan.archived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">Plan Specification</h2>
            <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[var(--text-muted)]">Price</dt>
                <dd className="mt-0.5 text-base font-extrabold text-[var(--text-primary)]">
                  {formatCurrency(plan.price, plan.currency, db.settings.locale)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Billing Interval</dt>
                <dd className="mt-0.5 font-semibold">{labelInterval(plan.billingInterval)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Trial Length</dt>
                <dd className="mt-0.5 font-semibold">{plan.trialDays} days</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Type</dt>
                <dd className="mt-0.5 font-semibold capitalize">{plan.type}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Approved By</dt>
                <dd className="mt-0.5 font-semibold">{plan.approvedBy ?? 'Pending review'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Status</dt>
                <dd className="mt-0.5"><StatusBadge status={plan.status} /></dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">Included Features Summary</div>
              <p className="mt-1 text-xs text-[var(--text-primary)]">{plan.includedSummary}</p>
              {plan.description && <p className="mt-1.5 text-xs text-[var(--text-muted)]">{plan.description}</p>}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">Configured Entitlements</h2>
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Benefit</th>
                  <th className="px-3 py-2 font-semibold">Allocation</th>
                  <th className="px-3 py-2 font-semibold">Cycle Reset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {plan.entitlements.map((e) => (
                  <tr key={e.key}>
                    <td className="px-3 py-2 font-medium">{e.label}</td>
                    <td className="px-3 py-2 font-bold">{e.allocatedAmount.toLocaleString('en-IN')} {e.unit}</td>
                    <td className="px-3 py-2">{e.resetPerCycle ? 'Resets per billing cycle' : 'Fixed / non-resetting'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-purple-500" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Revision History ({plan.revisions.length})
              </h2>
            </div>
            <div className="space-y-3">
              {[...plan.revisions].reverse().map((rev) => (
                <div key={rev.version} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--text-primary)]">Version {rev.version}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">{formatDateTime(rev.changedAt)}</span>
                  </div>
                  <div className="mt-1 text-[var(--text-secondary)]">
                    {formatCurrency(rev.price, plan.currency, db.settings.locale)} / {rev.billingInterval} • {rev.trialDays}d trial
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                    {rev.changeNote} — by {rev.changedBy}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-3">
              Linked Subscriptions ({linkedSubs.length})
            </h2>
            {linkedSubs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No subscriptions currently linked to this plan.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {linkedSubs.map((s) => {
                  const c = db.customers.find((x) => x.id === s.customerId);
                  return (
                    <Link
                      key={s.id}
                      to={`/subscriptions/${s.id}`}
                      className="flex items-center justify-between py-2.5 text-xs hover:bg-[var(--bg-surface-alt)] px-2 rounded-lg"
                    >
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">{c?.alias ?? s.subscriptionId}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{s.subscriptionId} • Snapshot v{s.planVersionSnapshot}</div>
                      </div>
                      <StatusBadge status={s.status} />
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>

          <CommentsPanel entityType="plan" entityId={plan.id} />
        </div>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Create Revision v${plan.version + 1}`} size="md">
        <form onSubmit={saveRevision} className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            Existing subscriptions keep their historical price snapshot until migrated through the Lifecycle Desk.
          </p>
          <Field label={`New Price (${plan.currency})`} required>
            <input type="number" min={0} step="0.01" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Trial Length (days)" required>
            <input type="number" min={0} max={365} value={newTrial} onChange={(e) => setNewTrial(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Included Summary" required>
            <input value={newSummary} onChange={(e) => setNewSummary(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Revision Change Note" required>
            <input value={changeNote} onChange={(e) => setChangeNote(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Publish v{plan.version + 1}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
