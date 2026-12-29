import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Receipt, Activity, GitCompareArrows, RefreshCw, Archive } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { computeCreditBalances, computeSubscriptionMrr } from '../lib/calculations';
import { formatCurrency, formatDate } from '../lib/format';
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '../components/ui';
import { CommentsPanel } from '../components/CommentsPanel';

export const SubscriptionDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { db, resetCycleEntitlements, archiveSubscription } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.subscriptions;

  const sub = db.subscriptions.find((s) => s.id === id);
  if (!sub) {
    return (
      <Card>
        <EmptyState
          title="Subscription not found"
          description="The requested subscription record could not be located."
          action={<Button onClick={() => navigate('/subscriptions')}>Back to Registry</Button>}
        />
      </Card>
    );
  }

  const cust = db.customers.find((c) => c.id === sub.customerId);
  const invoices = db.invoices.filter((i) => !i.archived && i.subscriptionId === sub.id);
  const lifecycles = db.lifecycleChanges.filter((l) => !l.archived && l.subscriptionId === sub.id);
  const balances = computeCreditBalances(db.usageEntries, sub.id);
  const currentPeriod = new Date().toISOString().slice(0, 7);

  return (
    <div>
      <Link to="/subscriptions" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-aqua)] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customer &amp; Subscriptions
      </Link>

      <PageHeader
        title={`${cust?.alias ?? 'Customer'} — ${sub.subscriptionId}`}
        subtitle={`${cust?.legalName ?? ''} • ${sub.branch} • Owner: ${sub.owner}`}
        badge={sub.status.toUpperCase()}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => resetCycleEntitlements(sub.id, currentPeriod)}>
              <RefreshCw className="h-3.5 w-3.5" /> Reset {currentPeriod} Credits
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/invoices')}>
              <Receipt className="h-3.5 w-3.5" /> Billing &amp; Invoices
            </Button>
            <Button variant="aqua" size="sm" onClick={() => navigate('/lifecycle')}>
              <GitCompareArrows className="h-3.5 w-3.5" /> Lifecycle Change
            </Button>
            {perms.archive && (
              <Button variant="secondary" size="sm" onClick={() => archiveSubscription(sub.id, !sub.archived)}>
                <Archive className="h-3.5 w-3.5" /> {sub.archived ? 'Restore' : 'Archive'}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-sm font-bold mb-3">Subscription Contract Snapshot</h2>
            <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[var(--text-muted)]">Plan Snapshot</dt>
                <dd className="mt-0.5 font-semibold">
                  <Link to={`/plans/${sub.planId}`} className="text-[var(--brand-aqua)] hover:underline">
                    {sub.planNameSnapshot} (v{sub.planVersionSnapshot})
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Base Price Snapshot</dt>
                <dd className="mt-0.5 font-bold">{formatCurrency(sub.planPriceSnapshot, db.settings.currency, db.settings.locale)} / {sub.billingInterval}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">MRR Estimate</dt>
                <dd className="mt-0.5 text-base font-extrabold text-[var(--brand-aqua)]">
                  {formatCurrency(computeSubscriptionMrr(sub), db.settings.currency, db.settings.locale)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Term</dt>
                <dd className="mt-0.5 font-medium">{formatDate(sub.startDate, db.settings.dateFormat)} – {formatDate(sub.endDate, db.settings.dateFormat)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Next Renewal</dt>
                <dd className="mt-0.5 font-semibold">{formatDate(sub.renewalDate, db.settings.dateFormat)}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Trial / Auto-renew</dt>
                <dd className="mt-0.5 flex items-center gap-2">
                  <StatusBadge status={sub.trialStatus} />
                  <span className="text-[var(--text-muted)]">{sub.autoRenew ? 'Auto On' : 'Auto Off'}</span>
                </dd>
              </div>
            </dl>
            {sub.addons.length > 0 && (
              <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                <div className="text-xs font-semibold mb-1.5">Attached Add-ons</div>
                <div className="flex flex-wrap gap-2">
                  {sub.addons.map((a) => (
                    <span key={a.addonId} className="rounded-lg bg-[var(--brand-purple-soft)] px-2.5 py-1 text-xs font-medium text-[var(--brand-purple)]">
                      {a.name} × {a.quantity} ({formatCurrency(a.unitPrice, db.settings.currency, db.settings.locale)} each)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-cyan-500" />
                <h2 className="font-display text-sm font-bold">Entitlement Balances</h2>
              </div>
              <Link to="/usage" className="text-xs font-semibold text-[var(--brand-aqua)] hover:underline">Log Usage →</Link>
            </div>
            {balances.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No cycle entitlement records yet. Click “Reset Credits” above to allocate.</p>
            ) : (
              <div className="space-y-3">
                {balances.map((b) => (
                  <div key={`${b.benefitKey}-${b.periodKey}`} className="rounded-lg border border-[var(--border-subtle)] p-3 text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold">{b.benefitLabel} ({b.periodKey})</span>
                      <span className="font-bold text-[var(--brand-aqua)]">
                        {b.remaining.toLocaleString('en-IN')} {b.unit} remaining
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--bg-surface-alt)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${b.utilizationPercent >= 85 ? 'bg-rose-500' : 'bg-cyan-500'}`}
                        style={{ width: `${Math.min(100, b.utilizationPercent)}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Allocated: {b.allocated.toLocaleString('en-IN')} • Adj: {b.adjusted >= 0 ? `+${b.adjusted}` : b.adjusted}</span>
                      <span>Used: {b.used.toLocaleString('en-IN')} ({b.utilizationPercent}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-sm font-bold mb-3">Linked Invoices ({invoices.length})</h2>
            {invoices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No cycle invoices generated yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {invoices.map((inv) => (
                  <Link key={inv.id} to={`/invoices/${inv.id}`} className="flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-[var(--bg-surface-alt)] text-xs">
                    <div>
                      <div className="font-bold">{inv.invoiceNumber} <span className="font-normal text-[var(--text-muted)]">({inv.periodKey})</span></div>
                      <div className="text-[10px] text-[var(--text-muted)]">Due {formatDate(inv.dueDate, db.settings.dateFormat)}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold">{formatCurrency(inv.totalAmount, inv.currency, db.settings.locale)}</span>
                      <StatusBadge status={inv.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <Card className="p-5">
            <h2 className="font-display text-sm font-bold mb-3">Lifecycle Timeline ({lifecycles.length})</h2>
            {lifecycles.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No lifecycle transitions recorded yet.</p>
            ) : (
              <div className="relative space-y-4 pl-5 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-[var(--border-subtle)]">
                {lifecycles.map((lc) => (
                  <Link key={lc.id} to={`/lifecycle/${lc.id}`} className="relative block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)]/50 p-3 text-xs hover:border-cyan-500/40">
                    <span className="absolute -left-[19px] top-4 h-2.5 w-2.5 rounded-full bg-cyan-500 ring-4 ring-[var(--bg-surface)]" />
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-[var(--brand-purple)] dark:text-purple-300">{lc.action} • {lc.refId}</span>
                      <StatusBadge status={lc.applied ? 'applied' : lc.approvalStatus} />
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-secondary)]">{lc.nextInvoiceEffect}</div>
                    <div className="mt-1 text-[10px] text-[var(--text-muted)]">Effective {formatDate(lc.effectiveDate, db.settings.dateFormat)}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <CommentsPanel entityType="subscription" entityId={sub.id} />
        </div>
      </div>
    </div>
  );
};
