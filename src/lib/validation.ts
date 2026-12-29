import { z } from 'zod';
import { AppDatabase, SCHEMA_VERSION } from '../types/domain';

export const entitlementSchema = z.object({
  key: z.string().min(1, 'Key is required').max(40),
  label: z.string().min(2, 'Label is required').max(80),
  unit: z.string().min(1, 'Unit is required').max(30),
  allocatedAmount: z.number().finite().min(0, 'Must be non-negative'),
  resetPerCycle: z.boolean(),
});

export const planFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Plan code is required')
    .max(24, 'Max 24 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, dashes, and underscores'),
  name: z.string().trim().min(2, 'Plan name is required').max(80),
  productService: z.string().trim().min(2, 'Product/service is required').max(80),
  type: z.enum(['plan', 'addon']),
  billingInterval: z.enum(['monthly', 'quarterly', 'annual']),
  price: z.number().finite().min(0, 'Price must be non-negative').max(10_000_000),
  trialDays: z.number().int().min(0, 'Trial days cannot be negative').max(365),
  active: z.boolean(),
  includedSummary: z.string().trim().min(2, 'Provide a short included features summary').max(200),
  description: z.string().trim().max(500).default(''),
  changeNote: z.string().trim().max(200).default('Initial version'),
  entitlements: z.array(entitlementSchema).min(1, 'Add at least one entitlement'),
});

export const customerFormSchema = z.object({
  alias: z.string().trim().min(2, 'Customer alias is required').max(60),
  legalName: z.string().trim().min(2, 'Legal / fictional business name is required').max(120),
  city: z.string().trim().min(2, 'City is required').max(60),
  state: z.string().trim().min(2, 'State is required').max(60),
  contactName: z.string().trim().min(2, 'Contact name is required').max(80),
  contactPhone: z.string().trim().min(7, 'Enter a valid demo phone format').max(20),
  contactEmail: z.string().trim().email('Enter a valid demo email format'),
  segment: z.enum(['SME', 'Mid-Market', 'Enterprise', 'Startup']),
  notes: z.string().trim().max(400).default(''),
});

export const subscriptionFormSchema = z
  .object({
    customerId: z.string().min(1, 'Select a customer'),
    planId: z.string().min(1, 'Select a plan'),
    startDate: z.string().min(10, 'Start date is required'),
    endDate: z.string().min(10, 'End date is required'),
    renewalDate: z.string().min(10, 'Renewal date is required'),
    trialStatus: z.enum(['none', 'in_trial', 'converted', 'expired']),
    autoRenew: z.boolean(),
    status: z.enum(['trial', 'active', 'paused', 'past_due', 'cancelled', 'expired']),
    discountPercent: z.number().finite().min(0).max(100),
    owner: z.string().trim().min(2, 'Owner is required').max(60),
    branch: z.string().trim().min(2, 'Branch is required').max(60),
    notes: z.string().trim().max(500).default(''),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const usageEntryFormSchema = z.object({
  subscriptionId: z.string().min(1, 'Select a subscription'),
  benefitKey: z.string().min(1, 'Select a benefit/credit'),
  entryType: z.enum(['allocation', 'consumption', 'adjustment', 'reset']),
  allocatedAmount: z.number().finite().min(0).max(10_000_000),
  usedDelta: z.number().finite().min(-10_000_000).max(10_000_000),
  adjustmentAmount: z.number().finite().min(-10_000_000).max(10_000_000),
  periodKey: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM'),
  actionDate: z.string().min(10, 'Action date is required'),
  notes: z.string().trim().max(400).default(''),
});

export const invoiceCreateSchema = z.object({
  subscriptionId: z.string().min(1, 'Select a subscription'),
  periodKey: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM'),
  periodStart: z.string().min(10, 'Start date required'),
  periodEnd: z.string().min(10, 'End date required'),
  prorationRule: z.enum(['none', 'daily_actual', 'daily_30', 'half_cycle']),
  discountAmount: z.number().finite().min(0, 'Discount must be non-negative'),
  dueDate: z.string().min(10, 'Due date required'),
  notes: z.string().trim().max(500).default(''),
});

export const paymentSchema = z.object({
  amount: z.number().finite().positive('Amount must be greater than zero'),
  method: z.enum(['demo_upi', 'demo_neft', 'demo_card', 'demo_cheque', 'demo_credit_note']),
  paymentDate: z.string().min(10, 'Payment date is required'),
  referenceNote: z.string().trim().min(2, 'Provide a demo reference note').max(120),
});

export const lifecycleRequestSchema = z.object({
  subscriptionId: z.string().min(1, 'Select a subscription'),
  action: z.enum(['upgrade', 'downgrade', 'pause', 'resume', 'cancel', 'renew', 'price_override']),
  effectiveDate: z.string().min(10, 'Effective date required'),
  targetPlanId: z.string().optional(),
  cancelReason: z.string().trim().max(240).optional(),
  pauseResumeNote: z.string().trim().max(240).optional(),
  reviewNotes: z.string().trim().max(400).optional(),
});

export function validateBackupDatabase(raw: unknown): {
  ok: boolean;
  data?: AppDatabase;
  errors: string[];
  summary?: {
    plans: number;
    customers: number;
    subscriptions: number;
    usageEntries: number;
    invoices: number;
    lifecycleChanges: number;
    reportSnapshots: number;
  };
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: ['Backup file must be a valid JSON object.'] };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: expected ${SCHEMA_VERSION}, received ${String(obj.schemaVersion)}.`);
  }

  const requiredArrays = [
    'plans',
    'customers',
    'subscriptions',
    'usageEntries',
    'invoices',
    'lifecycleChanges',
    'reportSnapshots',
    'activityLogs',
    'comments',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      errors.push(`Missing or invalid collection array: "${key}".`);
    }
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    errors.push('Missing or invalid "settings" object.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const db = raw as AppDatabase;

  // Referential integrity checks
  const planIds = new Set(db.plans.map((p) => p.id));
  const customerIds = new Set(db.customers.map((c) => c.id));
  const subIds = new Set(db.subscriptions.map((s) => s.id));

  for (const sub of db.subscriptions) {
    if (!customerIds.has(sub.customerId)) {
      errors.push(`Subscription ${sub.subscriptionId} references missing customer ID ${sub.customerId}.`);
    }
    if (!planIds.has(sub.planId)) {
      errors.push(`Subscription ${sub.subscriptionId} references missing plan ID ${sub.planId}.`);
    }
  }
  for (const entry of db.usageEntries) {
    if (!subIds.has(entry.subscriptionId)) {
      errors.push(`Usage entry ${entry.refId} references missing subscription ID ${entry.subscriptionId}.`);
    }
  }
  for (const inv of db.invoices) {
    if (!subIds.has(inv.subscriptionId)) {
      errors.push(`Invoice ${inv.invoiceNumber} references missing subscription ID ${inv.subscriptionId}.`);
    }
  }
  for (const lc of db.lifecycleChanges) {
    if (!subIds.has(lc.subscriptionId)) {
      errors.push(`Lifecycle record ${lc.refId} references missing subscription ID ${lc.subscriptionId}.`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 12) };
  }

  return {
    ok: true,
    data: db,
    errors: [],
    summary: {
      plans: db.plans.length,
      customers: db.customers.length,
      subscriptions: db.subscriptions.length,
      usageEntries: db.usageEntries.length,
      invoices: db.invoices.length,
      lifecycleChanges: db.lifecycleChanges.length,
      reportSnapshots: db.reportSnapshots.length,
    },
  };
}
