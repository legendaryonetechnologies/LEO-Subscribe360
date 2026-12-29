import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Play } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { formatDate, formatDateTime } from '../lib/format';
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '../components/ui';
import { CommentsPanel } from '../components/CommentsPanel';

export const LifecycleDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { db, reviewLifecycleRequest, applyLifecycleRequest } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.lifecycle;

  const lc = db.lifecycleChanges.find((l) => l.id === id);
  if (!lc) {
    return (
      <Card>
        <EmptyState title="Lifecycle record not found" description="Unable to find this transition request." action={<Button onClick={() => navigate('/lifecycle')}>Back to Lifecycle Desk</Button>} />
      </Card>
    );
  }

  const cust = db.customers.find((c) => c.id === lc.customerId);
  const sub = db.subscriptions.find((s) => s.id === lc.subscriptionId);

  return (
    <div>
      <Link to="/lifecycle" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Lifecycle Desk
      </Link>

      <PageHeader
        title={`${lc.refId} — ${lc.action.toUpperCase()} Transition`}
        subtitle={`${cust?.alias ?? ''} • ${sub?.subscriptionId ?? ''} • Effective ${formatDate(lc.effectiveDate, db.settings.dateFormat)}`}
        badge={lc.applied ? 'APPLIED' : lc.approvalStatus.toUpperCase()}
        actions={
          <>
            {perms.approve && lc.approvalStatus === 'pending' && !lc.applied && (
              <>
                <Button variant="secondary" size="sm" onClick={() => reviewLifecycleRequest(lc.id, 'rejected')}>
                  <XCircle className="h-3.5 w-3.5 text-rose-500" /> Reject
                </Button>
                <Button variant="aqua" size="sm" onClick={() => reviewLifecycleRequest(lc.id, 'approved')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
              </>
            )}
            {perms.approve && lc.approvalStatus === 'approved' && !lc.applied && (
              <Button variant="aqua" size="sm" onClick={() => applyLifecycleRequest(lc.id)}>
                <Play className="h-3.5 w-3.5" /> Apply Transition Now
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-sm font-bold mb-3">Transition Audit Summary</h2>
            <dl className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-[var(--text-muted)]">Subscription</dt>
                <dd className="mt-0.5 font-semibold">
                  <Link to={`/subscriptions/${sub?.id}`} className="text-[var(--brand-aqua)] hover:underline">
                    {sub?.subscriptionId} ({cust?.alias})
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Action</dt>
                <dd className="mt-0.5 font-bold uppercase">{lc.action}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Status Transition</dt>
                <dd className="mt-0.5 flex items-center gap-2"><StatusBadge status={lc.previousStatus} /> → <StatusBadge status={lc.targetStatus} /></dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Requested By</dt>
                <dd className="mt-0.5 font-medium">{lc.requestedBy}</dd>
              </div>
              {lc.targetPlanLabel && (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">Plan Snapshot Change</dt>
                  <dd className="mt-0.5 font-semibold">{lc.previousPlanLabel} → {lc.targetPlanLabel}</dd>
                </div>
              )}
              {lc.cancelReason && (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">Cancel Reason</dt>
                  <dd className="mt-0.5 font-medium text-rose-600">{lc.cancelReason}</dd>
                </div>
              )}
              <div>
                <dt className="text-[var(--text-muted)]">Reviewed By</dt>
                <dd className="mt-0.5 font-medium">{lc.reviewedBy ?? 'Pending review'}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Applied At</dt>
                <dd className="mt-0.5 font-medium">{lc.appliedAt ? formatDateTime(lc.appliedAt) : 'Not applied yet'}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5 space-y-3 text-xs">
            <h2 className="font-display text-sm font-bold">Explicit Downstream Effects</h2>
            <div className="rounded-lg border border-cyan-500/25 bg-[var(--brand-aqua-soft)] p-3">
              <div className="font-bold text-[var(--brand-aqua)]">Next Invoice Effect</div>
              <div className="mt-0.5 text-[var(--text-primary)]">{lc.nextInvoiceEffect}</div>
            </div>
            <div className="rounded-lg border border-purple-500/25 bg-[var(--brand-purple-soft)] p-3">
              <div className="font-bold text-[var(--brand-purple)] dark:text-purple-300">Entitlement Effect</div>
              <div className="mt-0.5 text-[var(--text-primary)]">{lc.entitlementEffect}</div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <CommentsPanel entityType="lifecycle" entityId={lc.id} />
        </div>
      </div>
    </div>
  );
};
