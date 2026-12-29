import { differenceInCalendarDays, parseISO } from 'date-fns';
import {
  BillingInterval,
  Invoice,
  Plan,
  Subscription,
  UsageLedgerEntry,
} from '../types/domain';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Normalizes a plan price into an explicit Monthly Recurring Revenue (MRR) estimate.
 * Deterministic arithmetic only — no forecasting or external financial logic.
 */
export function normalizeToMrr(amount: number, interval: BillingInterval): number {
  if (interval === 'monthly') return roundCurrency(amount);
  if (interval === 'quarterly') return roundCurrency(amount / 3);
  return roundCurrency(amount / 12);
}

export function computeSubscriptionMrr(sub: Subscription): number {
  if (sub.archived || (sub.status !== 'active' && sub.status !== 'past_due')) return 0;
  const addonsTotal = sub.addons.reduce((acc, a) => acc + a.unitPrice * a.quantity, 0);
  const gross = sub.planPriceSnapshot + addonsTotal;
  const discounted = gross * (1 - (sub.discountPercent || 0) / 100);
  return normalizeToMrr(Math.max(0, discounted), sub.billingInterval);
}

export function computeProration(
  periodStart: string,
  periodEnd: string,
  rule: 'none' | 'daily_actual' | 'daily_30' | 'half_cycle'
): { factor: number; note: string; billableDays: number; cycleDays: number } {
  if (rule === 'none') {
    return { factor: 1, note: 'Full billing cycle (100% — no proration).', billableDays: 30, cycleDays: 30 };
  }
  if (rule === 'half_cycle') {
    return { factor: 0.5, note: 'Flat half-cycle rule (50% of cycle rate).', billableDays: 15, cycleDays: 30 };
  }
  let start: Date;
  let end: Date;
  try {
    start = parseISO(periodStart);
    end = parseISO(periodEnd);
  } catch {
    return { factor: 1, note: 'Invalid dates; defaulted to full cycle.', billableDays: 30, cycleDays: 30 };
  }
  const billableDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
  if (rule === 'daily_30') {
    const factor = Math.min(1, Math.max(0, billableDays / 30));
    return {
      factor: Math.round(factor * 10000) / 10000,
      note: `30-day standard basis: ${billableDays}/30 days (${(factor * 100).toFixed(1)}%).`,
      billableDays,
      cycleDays: 30,
    };
  }
  // daily_actual using calendar month length of periodStart
  const year = start.getFullYear();
  const month = start.getMonth();
  const actualDays = new Date(year, month + 1, 0).getDate();
  const factor = Math.min(1, Math.max(0, billableDays / actualDays));
  return {
    factor: Math.round(factor * 10000) / 10000,
    note: `Actual calendar basis: ${billableDays}/${actualDays} days (${(factor * 100).toFixed(1)}%).`,
    billableDays,
    cycleDays: actualDays,
  };
}

export interface InvoicePreview {
  planRate: number;
  addonsTotal: number;
  prorationFactor: number;
  prorationNote: string;
  proratedPlanAmount: number;
  proratedAddonsAmount: number;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
}

export function previewCycleInvoice(
  sub: Subscription,
  periodStart: string,
  periodEnd: string,
  prorationRule: 'none' | 'daily_actual' | 'daily_30' | 'half_cycle',
  manualDiscount = 0
): InvoicePreview {
  const { factor, note } = computeProration(periodStart, periodEnd, prorationRule);
  const planRate = roundCurrency(sub.planPriceSnapshot);
  const addonsTotal = roundCurrency(
    sub.addons.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  const proratedPlanAmount = roundCurrency(planRate * factor);
  const proratedAddonsAmount = roundCurrency(addonsTotal * factor);
  const subtotal = roundCurrency(proratedPlanAmount + proratedAddonsAmount);
  const subDiscount = roundCurrency(subtotal * ((sub.discountPercent || 0) / 100));
  const discountAmount = roundCurrency(Math.min(subtotal, Math.max(0, manualDiscount || subDiscount)));
  const totalAmount = roundCurrency(Math.max(0, subtotal - discountAmount));
  return {
    planRate,
    addonsTotal,
    prorationFactor: factor,
    prorationNote: note,
    proratedPlanAmount,
    proratedAddonsAmount,
    subtotal,
    discountAmount,
    totalAmount,
  };
}

export function computePlanChangeProration(
  sub: Subscription,
  newPlan: Plan,
  effectiveDate: string
): {
  delta: number;
  nextInvoiceEffect: string;
  entitlementEffect: string;
} {
  const oldMrr = normalizeToMrr(sub.planPriceSnapshot, sub.billingInterval);
  const newMrr = normalizeToMrr(newPlan.price, newPlan.billingInterval);
  let daysRemaining = 15;
  try {
    const eff = parseISO(effectiveDate);
    const end = parseISO(sub.currentPeriodEnd);
    daysRemaining = Math.max(0, Math.min(30, differenceInCalendarDays(end, eff) + 1));
  } catch {
    daysRemaining = 15;
  }
  const factor = daysRemaining / 30;
  const delta = roundCurrency((newMrr - oldMrr) * factor);
  const direction = delta >= 0 ? 'additional charge estimate' : 'credit estimate';
  return {
    delta,
    nextInvoiceEffect:
      delta === 0
        ? 'No net proration delta for the remaining cycle.'
        : `Approx. ${Math.abs(delta).toFixed(2)} ${sub.billingInterval} ${direction} (${daysRemaining}/30 days remaining). No automatic payment is charged.`,
    entitlementEffect: `On apply, entitlements switch from "${sub.planNameSnapshot}" (v${sub.planVersionSnapshot}) to "${newPlan.name}" (v${newPlan.version}).`,
  };
}

export interface CreditBalanceSummary {
  subscriptionId: string;
  benefitKey: string;
  benefitLabel: string;
  unit: string;
  periodKey: string;
  allocated: number;
  used: number;
  adjusted: number;
  remaining: number;
  utilizationPercent: number;
}

/**
 * Computes remaining credits for a subscription + benefit + period strictly from approved/standard ledger rows.
 * Only approved adjustments alter balance; pending/rejected adjustments are excluded.
 */
export function computeCreditBalances(
  entries: UsageLedgerEntry[],
  subscriptionId?: string,
  periodKey?: string
): CreditBalanceSummary[] {
  const map = new Map<string, CreditBalanceSummary>();

  for (const e of entries) {
    if (e.archived) continue;
    if (subscriptionId && e.subscriptionId !== subscriptionId) continue;
    if (periodKey && e.periodKey !== periodKey) continue;
    if (e.entryType === 'adjustment' && e.approvalStatus !== 'approved') continue;

    const k = `${e.subscriptionId}::${e.benefitKey}::${e.periodKey}`;
    const existing = map.get(k) ?? {
      subscriptionId: e.subscriptionId,
      benefitKey: e.benefitKey,
      benefitLabel: e.benefitLabel,
      unit: e.unit,
      periodKey: e.periodKey,
      allocated: 0,
      used: 0,
      adjusted: 0,
      remaining: 0,
      utilizationPercent: 0,
    };

    if (e.entryType === 'allocation' || e.entryType === 'reset') {
      existing.allocated += e.allocatedAmount;
    } else if (e.entryType === 'consumption') {
      existing.used += e.usedDelta;
    } else if (e.entryType === 'adjustment') {
      existing.adjusted += e.adjustmentAmount;
    }

    const totalPool = existing.allocated + existing.adjusted;
    existing.remaining = roundCurrency(totalPool - existing.used);
    existing.utilizationPercent =
      totalPool > 0 ? Math.min(100, Math.round((existing.used / totalPool) * 100)) : 0;

    map.set(k, existing);
  }

  return Array.from(map.values());
}

export function deriveInvoiceFinancials(inv: Invoice): {
  paidAmount: number;
  balanceAmount: number;
  status: Invoice['status'];
} {
  if (inv.status === 'voided' || inv.status === 'reversed') {
    return { paidAmount: 0, balanceAmount: 0, status: inv.status };
  }
  const paid = roundCurrency(
    inv.payments.filter((p) => !p.reversed).reduce((sum, p) => sum + p.amount, 0)
  );
  const balance = roundCurrency(Math.max(0, inv.totalAmount - paid));
  let status: Invoice['status'] = inv.status;
  if (paid >= inv.totalAmount && inv.totalAmount > 0) {
    status = 'paid';
  } else if (paid > 0 && paid < inv.totalAmount) {
    status = 'partially_paid';
  } else if (inv.status !== 'draft') {
    const todayIso = new Date().toISOString().slice(0, 10);
    status = inv.dueDate < todayIso ? 'overdue' : 'issued';
  }
  return { paidAmount: paid, balanceAmount: balance, status };
}

export function computeAgeingBuckets(invoices: Invoice[], todayIso = '2026-12-28') {
  const buckets = {
    current: 0,
    days1_30: 0,
    days31_60: 0,
    days61Plus: 0,
    totalOutstanding: 0,
  };
  const today = parseISO(todayIso);

  for (const inv of invoices) {
    if (inv.archived || inv.status === 'voided' || inv.status === 'reversed' || inv.status === 'draft') {
      continue;
    }
    if (inv.balanceAmount <= 0) continue;
    buckets.totalOutstanding = roundCurrency(buckets.totalOutstanding + inv.balanceAmount);
    let overdueDays = 0;
    try {
      overdueDays = differenceInCalendarDays(today, parseISO(inv.dueDate));
    } catch {
      overdueDays = 0;
    }
    if (overdueDays <= 0) buckets.current = roundCurrency(buckets.current + inv.balanceAmount);
    else if (overdueDays <= 30) buckets.days1_30 = roundCurrency(buckets.days1_30 + inv.balanceAmount);
    else if (overdueDays <= 60) buckets.days31_60 = roundCurrency(buckets.days31_60 + inv.balanceAmount);
    else buckets.days61Plus = roundCurrency(buckets.days61Plus + inv.balanceAmount);
  }
  return buckets;
}

export function computeDashboardMetrics(
  subscriptions: Subscription[],
  invoices: Invoice[],
  usageEntries: UsageLedgerEntry[],
  todayIso = '2026-12-28'
) {
  const liveSubs = subscriptions.filter((s) => !s.archived);
  const activeSubs = liveSubs.filter((s) => s.status === 'active' || s.status === 'past_due');
  const trialSubs = liveSubs.filter((s) => s.status === 'trial');
  const pausedSubs = liveSubs.filter((s) => s.status === 'paused');
  const cancelledSubs = liveSubs.filter((s) => s.status === 'cancelled');

  const today = parseISO(todayIso);
  const renewalsDue30 = activeSubs.filter((s) => {
    try {
      const diff = differenceInCalendarDays(parseISO(s.renewalDate), today);
      return diff >= -7 && diff <= 30;
    } catch {
      return false;
    }
  });

  const mrrEstimate = roundCurrency(activeSubs.reduce((sum, s) => sum + computeSubscriptionMrr(s), 0));

  const denominator = activeSubs.length + cancelledSubs.length + pausedSubs.length;
  const churnRate =
    denominator > 0 ? Math.round(((cancelledSubs.length / denominator) * 100) * 10) / 10 : 0;

  const liveInvoices = invoices.filter(
    (i) => !i.archived && i.status !== 'voided' && i.status !== 'reversed' && i.status !== 'draft'
  );
  const outstandingBalance = roundCurrency(
    liveInvoices.reduce((sum, i) => sum + i.balanceAmount, 0)
  );
  const overdueInvoices = liveInvoices.filter(
    (i) => i.balanceAmount > 0 && i.dueDate < todayIso
  );

  const balances = computeCreditBalances(usageEntries);
  const avgUtilization =
    balances.length > 0
      ? Math.round(
          balances.reduce((sum, b) => sum + b.utilizationPercent, 0) / balances.length
        )
      : 0;
  const lowCreditAlerts = balances.filter((b) => b.allocated > 0 && b.utilizationPercent >= 80);

  return {
    activeCount: activeSubs.length,
    trialCount: trialSubs.length,
    pausedCount: pausedSubs.length,
    cancelledCount: cancelledSubs.length,
    totalSubscriptions: liveSubs.length,
    renewalsDueCount: renewalsDue30.length,
    renewalsDueList: renewalsDue30,
    mrrEstimate,
    churnRate,
    outstandingBalance,
    overdueCount: overdueInvoices.length,
    avgUtilization,
    lowCreditAlerts,
  };
}
