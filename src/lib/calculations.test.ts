import { describe, expect, it } from 'vitest';
import {
  computeAgeingBuckets,
  computeCreditBalances,
  computeDashboardMetrics,
  computeProration,
  computeSubscriptionMrr,
  deriveInvoiceFinancials,
  normalizeToMrr,
  previewCycleInvoice,
} from './calculations';
import { validateBackupDatabase } from './validation';
import { createSeedDatabase } from '../data/seed';

describe('LEO Subscribe360 domain calculations', () => {
  it('normalizes monthly, quarterly, and annual billing intervals to MRR', () => {
    expect(normalizeToMrr(6000, 'monthly')).toBe(6000);
    expect(normalizeToMrr(18000, 'quarterly')).toBe(6000);
    expect(normalizeToMrr(120000, 'annual')).toBe(10000);
  });

  it('computes proration accurately for none, half_cycle, and daily_30', () => {
    expect(computeProration('2026-12-01', '2026-12-30', 'none').factor).toBe(1);
    expect(computeProration('2026-12-01', '2026-12-30', 'half_cycle').factor).toBe(0.5);
    const p15 = computeProration('2026-12-01', '2026-12-15', 'daily_30');
    expect(p15.billableDays).toBe(15);
    expect(p15.factor).toBe(0.5);
  });

  it('previews cycle invoices with proration, add-ons, and discount', () => {
    const db = createSeedDatabase();
    const sub = db.subscriptions.find((s) => s.id === 'sub_101')!;
    const preview = previewCycleInvoice(sub, '2026-12-01', '2026-12-15', 'daily_30', 0);
    expect(preview.prorationFactor).toBe(0.5);
    expect(preview.planRate).toBe(14999);
    expect(preview.addonsTotal).toBe(2400);
    expect(preview.subtotal).toBe(8699.5);
    expect(preview.discountAmount).toBe(434.98);
    expect(preview.totalAmount).toBe(8264.52);
  });

  it('excludes pending adjustments from remaining credit balances', () => {
    const db = createSeedDatabase();
    // sub_108 has allocation 75,000, used 68,200, and pending adjustment +10,000
    const balances = computeCreditBalances(db.usageEntries, 'sub_108', '2026-12');
    const api = balances.find((b) => b.benefitKey === 'api_calls')!;
    expect(api.allocated).toBe(75000);
    expect(api.used).toBe(68200);
    expect(api.adjusted).toBe(0); // pending excluded
    expect(api.remaining).toBe(6800);
  });

  it('derives invoice payment balances ignoring reversed payments', () => {
    const db = createSeedDatabase();
    const inv = db.invoices.find((i) => i.id === 'inv_104')!;
    const fin = deriveInvoiceFinancials(inv);
    expect(fin.paidAmount).toBe(3500);
    expect(fin.balanceAmount).toBe(3499);
    expect(fin.status).toBe('partially_paid');

    const withReversal = {
      ...inv,
      payments: inv.payments.map((p) => ({ ...p, reversed: true })),
    };
    const revFin = deriveInvoiceFinancials(withReversal);
    expect(revFin.paidAmount).toBe(0);
    expect(revFin.balanceAmount).toBe(inv.totalAmount);
  });

  it('computes MRR and ageing consistently from seed data', () => {
    const db = createSeedDatabase();
    const metrics = computeDashboardMetrics(db.subscriptions, db.invoices, db.usageEntries);
    const activeSum = db.subscriptions
      .filter((s) => !s.archived && (s.status === 'active' || s.status === 'past_due'))
      .reduce((s, x) => s + computeSubscriptionMrr(x), 0);
    expect(Math.round(metrics.mrrEstimate)).toBe(Math.round(activeSum));

    const ageing = computeAgeingBuckets(db.invoices, '2026-12-28');
    expect(ageing.totalOutstanding).toBeGreaterThan(0);
  });

  it('validates backup JSON and rejects broken foreign keys', () => {
    const db = createSeedDatabase();
    expect(validateBackupDatabase(db).ok).toBe(true);

    const broken = {
      ...db,
      subscriptions: [
        { ...db.subscriptions[0], customerId: 'non_existent_customer' },
      ],
    };
    const result = validateBackupDatabase(broken);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('missing customer'))).toBe(true);
  });
});
