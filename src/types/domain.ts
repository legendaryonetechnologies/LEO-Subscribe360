export type BillingInterval = 'monthly' | 'quarterly' | 'annual';
export type PlanStatus = 'draft' | 'active' | 'deprecated' | 'archived';
export type PlanType = 'plan' | 'addon';

export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'paused'
  | 'past_due'
  | 'cancelled'
  | 'expired';

export type TrialStatus = 'none' | 'in_trial' | 'converted' | 'expired';

export type UsageEntryType = 'allocation' | 'consumption' | 'adjustment' | 'reset';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'voided' | 'reversed';
export type PaymentMethod = 'demo_upi' | 'demo_neft' | 'demo_card' | 'demo_cheque' | 'demo_credit_note';

export type LifecycleActionType =
  | 'upgrade'
  | 'downgrade'
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'renew'
  | 'price_override';

export type UserRole =
  | 'owner'
  | 'customer_ops'
  | 'billing_reviewer'
  | 'support_staff';

export interface RolePermission {
  role: UserRole;
  label: string;
  description: string;
  permissions: {
    plans: { read: boolean; write: boolean; approve: boolean; archive: boolean };
    subscriptions: { read: boolean; write: boolean; approve: boolean; archive: boolean };
    usage: { read: boolean; write: boolean; approve: boolean; archive: boolean };
    invoices: { read: boolean; write: boolean; approve: boolean; archive: boolean };
    lifecycle: { read: boolean; write: boolean; approve: boolean; archive: boolean };
    reports: { read: boolean; write: boolean; approve: boolean; export: boolean };
    settings: { read: boolean; write: boolean; backup: boolean; reset: boolean };
  };
}

export interface PlanEntitlement {
  key: string;
  label: string;
  unit: string;
  allocatedAmount: number;
  resetPerCycle: boolean;
}

export interface PlanRevision {
  version: number;
  price: number;
  billingInterval: BillingInterval;
  trialDays: number;
  entitlements: PlanEntitlement[];
  effectiveFrom: string;
  changeNote: string;
  changedBy: string;
  changedAt: string;
}

export interface Plan {
  id: string;
  refId: string;
  code: string;
  name: string;
  productService: string;
  type: PlanType;
  billingInterval: BillingInterval;
  price: number;
  currency: string;
  trialDays: number;
  version: number;
  active: boolean;
  status: PlanStatus;
  entitlements: PlanEntitlement[];
  includedSummary: string;
  description: string;
  revisions: PlanRevision[];
  approvedBy?: string;
  approvedAt?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAccount {
  id: string;
  refId: string;
  alias: string;
  legalName: string;
  city: string;
  state: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  segment: 'SME' | 'Mid-Market' | 'Enterprise' | 'Startup';
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionAddonSnapshot {
  addonId: string;
  code: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Subscription {
  id: string;
  refId: string;
  subscriptionId: string;
  customerId: string;
  planId: string;
  planVersionSnapshot: number;
  planCodeSnapshot: string;
  planNameSnapshot: string;
  planPriceSnapshot: number;
  billingInterval: BillingInterval;
  addons: SubscriptionAddonSnapshot[];
  startDate: string;
  endDate: string;
  renewalDate: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialStatus: TrialStatus;
  trialEndDate?: string;
  autoRenew: boolean;
  status: SubscriptionStatus;
  discountPercent: number;
  owner: string;
  branch: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UsageLedgerEntry {
  id: string;
  refId: string;
  subscriptionId: string;
  benefitKey: string;
  benefitLabel: string;
  unit: string;
  entryType: UsageEntryType;
  allocatedAmount: number;
  usedDelta: number; // positive = consumption, negative = refund/credit back
  adjustmentAmount: number; // signed adjustment for adjustments
  periodKey: string; // e.g., 2026-12
  actionDate: string;
  resetToken?: string; // prevents double reset for same cycle
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  notes: string;
  createdBy: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  id: string;
  label: string;
  kind: 'plan' | 'addon' | 'proration' | 'discount' | 'adjustment';
  quantity: number;
  unitPrice: number;
  amount: number; // signed (negative for discounts/credits)
}

export interface SimulatedPayment {
  id: string;
  refId: string;
  amount: number;
  method: PaymentMethod;
  paymentDate: string;
  referenceNote: string;
  recordedBy: string;
  reversed?: boolean;
  reversedAt?: string;
  reversalReason?: string;
}

export interface Invoice {
  id: string;
  refId: string;
  invoiceNumber: string;
  subscriptionId: string;
  customerId: string;
  periodKey: string; // e.g., 2026-12 (unique per active subscription)
  periodStart: string;
  periodEnd: string;
  planRate: number;
  addonsTotal: number;
  prorationRule: 'none' | 'daily_actual' | 'daily_30' | 'half_cycle';
  prorationFactor: number;
  prorationNote: string;
  discountAmount: number;
  subtotal: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  lineItems: InvoiceLineItem[];
  payments: SimulatedPayment[];
  notes: string;
  reversalOf?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LifecycleChange {
  id: string;
  refId: string;
  subscriptionId: string;
  customerId: string;
  action: LifecycleActionType;
  effectiveDate: string;
  previousPlanId?: string;
  previousPlanLabel?: string;
  targetPlanId?: string;
  targetPlanLabel?: string;
  previousStatus: SubscriptionStatus;
  targetStatus: SubscriptionStatus;
  cancelReason?: string;
  pauseResumeNote?: string;
  estimatedProrationDelta: number;
  nextInvoiceEffect: string;
  entitlementEffect: string;
  approvalStatus: ApprovalStatus;
  applied: boolean;
  appliedAt?: string;
  requestedBy: string;
  reviewedBy?: string;
  reviewNotes?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportSnapshot {
  id: string;
  refId: string;
  title: string;
  periodKey: string; // e.g. 2026-12
  activeCount: number;
  newCount: number;
  renewedCount: number;
  cancelledCount: number;
  pausedCount: number;
  mrrEstimate: number;
  recordedRecurringInvoices: number;
  recordedPayments: number;
  outstandingAgeingTotal: number;
  retentionPercent: number;
  denominatorNote: string;
  notes: string;
  status: 'draft' | 'published' | 'archived';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  module: 'plans' | 'subscriptions' | 'usage' | 'invoices' | 'lifecycle' | 'reports' | 'settings' | 'system';
  action: string;
  entityRef?: string;
  entityId?: string;
  summary: string;
  details?: string;
}

export interface RecordComment {
  id: string;
  entityType: 'plan' | 'subscription' | 'usage' | 'invoice' | 'lifecycle' | 'report';
  entityId: string;
  author: string;
  role: UserRole;
  text: string;
  createdAt: string;
}

export interface BusinessSettings {
  companyName: string;
  brandSubtitle: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  gstDemoLabel: string;
  currency: string;
  locale: string;
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  defaultProrationRule: 'none' | 'daily_actual' | 'daily_30' | 'half_cycle';
  defaultTrialDays: number;
  defaultPaymentTermsDays: number;
  renewalReminderDays: number;
  requireApprovalForUpgradeDowngrade: boolean;
  requireApprovalForUsageAdjustment: boolean;
  allowMultipleSubscriptionsPerCustomer: boolean;
  prefixes: {
    plan: string;
    customer: string;
    subscription: string;
    usage: string;
    invoice: string;
    payment: string;
    lifecycle: string;
    report: string;
  };
  cancelReasons: string[];
  branches: string[];
  workingHours: string;
  invoiceFooterNote: string;
  printShowLogo: boolean;
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeUserName: string;
}

export interface AppDatabase {
  schemaVersion: number;
  lastUpdatedAt: string;
  settings: BusinessSettings;
  plans: Plan[];
  customers: CustomerAccount[];
  subscriptions: Subscription[];
  usageEntries: UsageLedgerEntry[];
  invoices: Invoice[];
  lifecycleChanges: LifecycleChange[];
  reportSnapshots: ReportSnapshot[];
  activityLogs: ActivityLog[];
  comments: RecordComment[];
}

export const SCHEMA_VERSION = 1;
