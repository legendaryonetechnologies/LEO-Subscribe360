import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, FileText, CreditCard, Ban, RotateCcw, Send } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_PERMISSIONS } from '../lib/permissions';
import { formatCurrency, formatDate, labelPaymentMethod } from '../lib/format';
import { exportInvoicePdf } from '../lib/exports';
import { PaymentMethod } from '../types/domain';
import { Button, Card, EmptyState, Field, Modal, PageHeader, StatusBadge, inputClass } from '../components/ui';
import { CommentsPanel } from '../components/CommentsPanel';
import { BrandLogo } from '../components/BrandLogo';

export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { db, recordPayment, reversePayment, voidInvoice, issueDraftInvoice } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.invoices;

  const inv = db.invoices.find((i) => i.id === id);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(String(inv?.balanceAmount ?? 0));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('demo_upi');
  const [payDate, setPayDate] = useState('2026-12-28');
  const [payRef, setPayRef] = useState('DEMO-UPI-REF-001');
  const [payError, setPayError] = useState('');

  if (!inv) {
    return (
      <Card>
        <EmptyState
          title="Invoice not found"
          description="The requested invoice record does not exist."
          action={<Button onClick={() => navigate('/invoices')}>Back to Invoices</Button>}
        />
      </Card>
    );
  }

  const cust = db.customers.find((c) => c.id === inv.customerId);
  const sub = db.subscriptions.find((s) => s.id === inv.subscriptionId);

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordPayment(inv.id, {
      amount: Number(payAmount),
      method: payMethod,
      paymentDate: payDate,
      referenceNote: payRef,
    });
    if (!res.ok) {
      setPayError(res.error ?? 'Failed to record payment.');
      return;
    }
    setPayError('');
    setPayOpen(false);
  };

  const handleVoid = () => {
    if (window.confirm(`Void invoice ${inv.invoiceNumber}? Historical record will be retained.`)) {
      voidInvoice(inv.id, 'Voided by demo operator');
    }
  };

  return (
    <div>
      <Link to="/invoices" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-aqua)] hover:underline no-print">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing &amp; Invoices
      </Link>

      <div className="no-print">
        <PageHeader
          title={`Invoice ${inv.invoiceNumber}`}
          subtitle={`${cust?.alias ?? ''} • Period ${inv.periodKey} • ${sub?.subscriptionId ?? ''}`}
          badge={inv.status.replace('_', ' ').toUpperCase()}
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  exportInvoicePdf(
                    inv,
                    `${cust?.legalName ?? cust?.alias ?? 'Customer'}`,
                    `${cust?.city ?? ''}, ${cust?.state ?? ''}`,
                    sub?.subscriptionId ?? '',
                    db.settings
                  )
                }
              >
                <FileText className="h-3.5 w-3.5" /> Export PDF
              </Button>
              {perms.approve && inv.status === 'draft' && (
                <Button variant="aqua" size="sm" onClick={() => issueDraftInvoice(inv.id)}>
                  <Send className="h-3.5 w-3.5" /> Issue Invoice
                </Button>
              )}
              {perms.write && inv.balanceAmount > 0 && inv.status !== 'voided' && (
                <Button
                  variant="aqua"
                  size="sm"
                  onClick={() => {
                    setPayAmount(String(inv.balanceAmount));
                    setPayOpen(true);
                  }}
                >
                  <CreditCard className="h-3.5 w-3.5" /> Record Simulated Payment
                </Button>
              )}
              {perms.archive && inv.status !== 'voided' && inv.status !== 'paid' && (
                <Button variant="danger" size="sm" onClick={handleVoid}>
                  <Ban className="h-3.5 w-3.5" /> Void
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-5">
          {/* Printable Invoice Card */}
          <Card className="overflow-hidden print-card">
            <div className="flex flex-wrap items-start justify-between gap-4 bg-[#160b2e] px-6 py-5 text-white border-b-4 border-cyan-400">
              <div>
                <BrandLogo darkSurface />
                <div className="mt-2 text-xs text-purple-200">
                  {db.settings.address}, {db.settings.city}, {db.settings.state}
                  <br />
                  {db.settings.email} • {db.settings.phone} • {db.settings.gstDemoLabel}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                  Local Demo Invoice
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold">{inv.invoiceNumber}</div>
                <div className="mt-1"><StatusBadge status={inv.status} /></div>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Billed To (Synthetic)</div>
                  <div className="mt-1 font-bold text-sm text-[var(--text-primary)]">{cust?.legalName ?? cust?.alias}</div>
                  <div className="text-[var(--text-secondary)]">{cust?.city}, {cust?.state}</div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    Subscription: <Link to={`/subscriptions/${sub?.id}`} className="text-[var(--brand-aqua)] hover:underline">{sub?.subscriptionId}</Link>
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Cycle &amp; Dates</div>
                  <div className="mt-1 font-semibold">Period: {inv.periodKey}</div>
                  <div className="text-[var(--text-secondary)]">
                    {formatDate(inv.periodStart, db.settings.dateFormat)} – {formatDate(inv.periodEnd, db.settings.dateFormat)}
                  </div>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    Issued: {formatDate(inv.issueDate, db.settings.dateFormat)} • Due: <strong>{formatDate(inv.dueDate, db.settings.dateFormat)}</strong>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Description</th>
                      <th className="px-4 py-2.5 font-semibold">Type</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Qty</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Unit Rate</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {inv.lineItems.map((li) => (
                      <tr key={li.id}>
                        <td className="px-4 py-2.5 font-medium">{li.label}</td>
                        <td className="px-4 py-2.5 uppercase text-[10px] text-[var(--text-muted)]">{li.kind}</td>
                        <td className="px-4 py-2.5 text-right">{li.quantity}</td>
                        <td className="px-4 py-2.5 text-right">{formatCurrency(li.unitPrice, inv.currency, db.settings.locale)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold">{formatCurrency(li.amount, inv.currency, db.settings.locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-end">
                <div className="text-xs text-[var(--text-muted)] max-w-sm">
                  <div className="font-semibold text-[var(--text-secondary)]">Proration Rule: {inv.prorationRule}</div>
                  <div>{inv.prorationNote}</div>
                  {inv.notes && <div className="mt-1">Note: {inv.notes}</div>}
                </div>
                <div className="w-full sm:w-72 rounded-xl bg-[var(--bg-surface-alt)] p-4 text-xs space-y-1.5">
                  <div className="flex justify-between"><span className="text-[var(--text-muted)]">Subtotal</span><span>{formatCurrency(inv.subtotal, inv.currency, db.settings.locale)}</span></div>
                  <div className="flex justify-between"><span className="text-[var(--text-muted)]">Discount</span><span>- {formatCurrency(inv.discountAmount, inv.currency, db.settings.locale)}</span></div>
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5 font-bold text-sm"><span>Total</span><span>{formatCurrency(inv.totalAmount, inv.currency, db.settings.locale)}</span></div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400"><span>Simulated Paid</span><span>{formatCurrency(inv.paidAmount, inv.currency, db.settings.locale)}</span></div>
                  <div className="flex justify-between font-bold text-[var(--brand-aqua)]"><span>Balance Due</span><span>{formatCurrency(inv.balanceAmount, inv.currency, db.settings.locale)}</span></div>
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                {db.settings.invoiceFooterNote} Powered by Legendary One.
              </div>
            </div>
          </Card>

          {/* Payments table */}
          <Card className="p-5 no-print">
            <h2 className="font-display text-sm font-bold mb-3">Simulated Payment History ({inv.payments.length})</h2>
            {inv.payments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No simulated payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Ref</th>
                      <th className="px-3 py-2 font-semibold">Date</th>
                      <th className="px-3 py-2 font-semibold">Method (Simulated)</th>
                      <th className="px-3 py-2 font-semibold">Reference Note</th>
                      <th className="px-3 py-2 font-semibold text-right">Amount</th>
                      <th className="px-3 py-2 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {inv.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-bold">{p.refId}</td>
                        <td className="px-3 py-2">{formatDate(p.paymentDate, db.settings.dateFormat)}</td>
                        <td className="px-3 py-2">{labelPaymentMethod(p.method)}</td>
                        <td className="px-3 py-2 text-[var(--text-muted)]">{p.referenceNote}</td>
                        <td className="px-3 py-2 text-right font-bold">{formatCurrency(p.amount, inv.currency, db.settings.locale)}</td>
                        <td className="px-3 py-2 text-right">
                          {p.reversed ? (
                            <StatusBadge status="reversed" />
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <StatusBadge status="paid" />
                              {perms.approve && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title="Reverse payment"
                                  onClick={() => reversePayment(inv.id, p.id, 'Manual reversal')}
                                >
                                  <RotateCcw className="h-3.5 w-3.5 text-rose-500" />
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-5 no-print">
          <CommentsPanel entityType="invoice" entityId={inv.id} />
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Simulated Payment" subtitle="Demonstration entry only — no real bank transfer, card charge, or gateway call occurs." size="md">
        <form onSubmit={handlePay} className="space-y-3">
          {payError && (
            <div className="rounded-lg border border-rose-500/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger)]">
              {payError}
            </div>
          )}
          <Field label={`Amount (${inv.currency})`} required>
            <input type="number" min={0.01} max={inv.balanceAmount} step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Simulated Method" required>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className={inputClass}>
              <option value="demo_upi">Demo UPI</option>
              <option value="demo_neft">Demo NEFT/RTGS</option>
              <option value="demo_card">Demo Card</option>
              <option value="demo_cheque">Demo Cheque</option>
              <option value="demo_credit_note">Demo Credit Note</option>
            </select>
          </Field>
          <Field label="Payment Date" required>
            <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Reference Note" required>
            <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button type="submit" variant="aqua">Save Simulated Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
