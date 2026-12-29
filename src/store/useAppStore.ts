import { create } from 'zustand';
import { createSeedDatabase } from '../data/seed';
import {
  computeCreditBalances,
  computePlanChangeProration,
  deriveInvoiceFinancials,
  previewCycleInvoice,
  roundCurrency,
} from '../lib/calculations';
import { generateId, nextRefId } from '../lib/format';
import {
  clearDatabaseStorage,
  loadDatabaseFromStorage,
  saveDatabaseToStorage,
} from '../lib/storage';
import {
  ActivityLog,
  AppDatabase,
  BusinessSettings,
  CustomerAccount,
  Invoice,
  InvoiceLineItem,
  LifecycleActionType,
  LifecycleChange,
  PaymentMethod,
  Plan,
  PlanEntitlement,
  RecordComment,
  ReportSnapshot,
  Subscription,
  UsageLedgerEntry,
  UserRole,
} from '../types/domain';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

interface AppState {
  db: AppDatabase;
  toasts: ToastMessage[];
  searchOpen: boolean;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;

  // UI helpers
  addToast: (title: string, description?: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
  setSearchOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;

  // Settings & System
  updateSettings: (partial: Partial<BusinessSettings>) => void;
  switchRole: (role: UserRole) => void;
  toggleTheme: () => void;
  restoreDatabase: (incoming: AppDatabase) => ActionResult;
  resetDemoData: () => void;

  // Comments
  addComment: (entityType: RecordComment['entityType'], entityId: string, text: string) => void;

  // Plans & Add-ons
  createPlan: (input: {
    code: string;
    name: string;
    productService: string;
    type: 'plan' | 'addon';
    billingInterval: Plan['billingInterval'];
    price: number;
    trialDays: number;
    active: boolean;
    includedSummary: string;
    description: string;
    changeNote: string;
    entitlements: PlanEntitlement[];
  }) => ActionResult;
  updatePlan: (id: string, input: Partial<Plan>, changeNote?: string) => ActionResult;
  approvePlan: (id: string) => ActionResult;
  deprecatePlan: (id: string) => ActionResult;
  archivePlan: (id: string, archived: boolean) => ActionResult;
  duplicatePlan: (id: string) => ActionResult;

  // Customers & Subscriptions
  createCustomer: (input: Omit<CustomerAccount, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateCustomer: (id: string, input: Partial<CustomerAccount>) => ActionResult;
  createSubscription: (input: {
    customerId: string;
    planId: string;
    startDate: string;
    endDate: string;
    renewalDate: string;
    trialStatus: Subscription['trialStatus'];
    autoRenew: boolean;
    status: Subscription['status'];
    discountPercent: number;
    owner: string;
    branch: string;
    notes: string;
    addons?: Subscription['addons'];
  }) => ActionResult;
  updateSubscription: (id: string, input: Partial<Subscription>) => ActionResult;
  archiveSubscription: (id: string, archived: boolean) => ActionResult;

  // Usage & Entitlement Ledger
  addUsageEntry: (input: {
    subscriptionId: string;
    benefitKey: string;
    entryType: UsageLedgerEntry['entryType'];
    allocatedAmount: number;
    usedDelta: number;
    adjustmentAmount: number;
    periodKey: string;
    actionDate: string;
    notes: string;
  }) => ActionResult;
  resetCycleEntitlements: (subscriptionId: string, periodKey: string) => ActionResult;
  reviewUsageAdjustment: (id: string, decision: 'approved' | 'rejected') => ActionResult;
  archiveUsageEntry: (id: string, archived: boolean) => ActionResult;

  // Billing Cycle & Invoices
  generateCycleInvoice: (input: {
    subscriptionId: string;
    periodKey: string;
    periodStart: string;
    periodEnd: string;
    prorationRule: Invoice['prorationRule'];
    discountAmount: number;
    dueDate: string;
    notes: string;
    asDraft?: boolean;
  }) => ActionResult;
  issueDraftInvoice: (id: string) => ActionResult;
  recordPayment: (
    invoiceId: string,
    input: { amount: number; method: PaymentMethod; paymentDate: string; referenceNote: string }
  ) => ActionResult;
  reversePayment: (invoiceId: string, paymentId: string, reason: string) => ActionResult;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult;

  // Lifecycle Desk
  createLifecycleRequest: (input: {
    subscriptionId: string;
    action: LifecycleActionType;
    effectiveDate: string;
    targetPlanId?: string;
    cancelReason?: string;
    pauseResumeNote?: string;
    reviewNotes?: string;
  }) => ActionResult;
  reviewLifecycleRequest: (id: string, decision: 'approved' | 'rejected', notes?: string) => ActionResult;
  applyLifecycleRequest: (id: string) => ActionResult;

  // Report Snapshots
  saveReportSnapshot: (input: Omit<ReportSnapshot, 'id' | 'refId' | 'createdAt' | 'updatedAt' | 'createdBy'>) => ActionResult;
  archiveReportSnapshot: (id: string, archived: boolean) => ActionResult;
}

function appendLog(
  db: AppDatabase,
  module: ActivityLog['module'],
  action: string,
  summary: string,
  entityRef?: string,
  entityId?: string
): ActivityLog[] {
  const entry: ActivityLog = {
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actor: db.settings.activeUserName,
    role: db.settings.activeRole,
    module,
    action,
    entityRef,
    entityId,
    summary,
  };
  return [entry, ...db.activityLogs].slice(0, 250);
}

function initDatabase(): AppDatabase {
  const existing = loadDatabaseFromStorage();
  if (existing) {
    return existing;
  }
  const seeded = createSeedDatabase();
  saveDatabaseToStorage(seeded);
  return seeded;
}

const initialDb = initDatabase();

export const useAppStore = create<AppState>((set, get) => {
  const commit = (updater: (db: AppDatabase) => AppDatabase) => {
    set((state) => {
      const next = {
        ...updater(state.db),
        lastUpdatedAt: new Date().toISOString(),
      };
      saveDatabaseToStorage(next);
      return { db: next };
    });
  };

  return {
    db: initialDb,
    toasts: [],
    searchOpen: false,
    sidebarCollapsed: false,
    mobileNavOpen: false,

    addToast: (title, description, variant = 'success') => {
      const id = generateId('tst');
      set((s) => ({ toasts: [...s.toasts, { id, title, description, variant }] }));
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    setSearchOpen: (open) => set({ searchOpen: open }),
    setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
    setMobileNavOpen: (open) => set({ mobileNavOpen: open }),

    updateSettings: (partial) => {
      commit((db) => ({
        ...db,
        settings: { ...db.settings, ...partial },
        activityLogs: appendLog(db, 'settings', 'update_settings', 'Updated application settings.'),
      }));
      get().addToast('Settings saved', 'Preferences updated locally.');
    },

    switchRole: (role) => {
      commit((db) => ({
        ...db,
        settings: { ...db.settings, activeRole: role },
        activityLogs: appendLog(db, 'settings', 'switch_role', `Switched simulated role to ${role}.`),
      }));
      get().addToast('Role switched', `Now viewing as ${role.replace('_', ' ')} (demo mode).`, 'info');
    },

    toggleTheme: () => {
      const nextTheme = get().db.settings.theme === 'dark' ? 'light' : 'dark';
      commit((db) => ({
        ...db,
        settings: { ...db.settings, theme: nextTheme },
      }));
    },

    restoreDatabase: (incoming) => {
      saveDatabaseToStorage(incoming);
      set({ db: incoming });
      get().addToast('Backup restored', 'Validated JSON snapshot loaded successfully.');
      return { ok: true };
    },

    resetDemoData: () => {
      clearDatabaseStorage();
      const fresh = createSeedDatabase();
      saveDatabaseToStorage(fresh);
      set({ db: fresh });
      get().addToast('Demo data reset', 'Restored initial synthetic dataset.', 'info');
    },

    addComment: (entityType, entityId, text) => {
      const clean = text.trim();
      if (!clean) return;
      commit((db) => ({
        ...db,
        comments: [
          {
            id: generateId('cmt'),
            entityType,
            entityId,
            author: db.settings.activeUserName,
            role: db.settings.activeRole,
            text: clean,
            createdAt: new Date().toISOString(),
          },
          ...db.comments,
        ],
      }));
      get().addToast('Comment added');
    },

    createPlan: (input) => {
      const state = get();
      const codeUpper = input.code.trim().toUpperCase();
      if (state.db.plans.some((p) => p.code.toUpperCase() === codeUpper)) {
        return { ok: false, error: `Plan code "${codeUpper}" already exists.` };
      }
      const id = generateId('plan');
      const refId = nextRefId(state.db.settings.prefixes.plan, state.db.plans.map((p) => p.refId));
      const now = new Date().toISOString();
      const plan: Plan = {
        id,
        refId,
        code: codeUpper,
        name: input.name.trim(),
        productService: input.productService.trim(),
        type: input.type,
        billingInterval: input.billingInterval,
        price: roundCurrency(input.price),
        currency: state.db.settings.currency,
        trialDays: input.trialDays,
        version: 1,
        active: input.active,
        status: input.active ? 'active' : 'draft',
        entitlements: input.entitlements,
        includedSummary: input.includedSummary.trim(),
        description: input.description.trim(),
        revisions: [
          {
            version: 1,
            price: roundCurrency(input.price),
            billingInterval: input.billingInterval,
            trialDays: input.trialDays,
            entitlements: input.entitlements,
            effectiveFrom: now.slice(0, 10),
            changeNote: input.changeNote || 'Initial version',
            changedBy: state.db.settings.activeUserName,
            changedAt: now,
          },
        ],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((db) => ({
        ...db,
        plans: [plan, ...db.plans],
        activityLogs: appendLog(db, 'plans', 'create_plan', `Created plan ${plan.name} (${plan.code}).`, plan.refId, plan.id),
      }));
      get().addToast('Plan created', `${plan.name} saved as ${plan.status}.`);
      return { ok: true, id };
    },

    updatePlan: (id, input, changeNote = 'Updated plan version') => {
      const existing = get().db.plans.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Plan not found.' };
      const now = new Date().toISOString();
      const nextVersion = existing.version + 1;
      const updated: Plan = {
        ...existing,
        ...input,
        price: input.price !== undefined ? roundCurrency(input.price) : existing.price,
        version: nextVersion,
        revisions: [
          ...existing.revisions,
          {
            version: nextVersion,
            price: input.price !== undefined ? roundCurrency(input.price) : existing.price,
            billingInterval: input.billingInterval ?? existing.billingInterval,
            trialDays: input.trialDays ?? existing.trialDays,
            entitlements: input.entitlements ?? existing.entitlements,
            effectiveFrom: now.slice(0, 10),
            changeNote,
            changedBy: get().db.settings.activeUserName,
            changedAt: now,
          },
        ],
        updatedAt: now,
      };
      commit((db) => ({
        ...db,
        plans: db.plans.map((p) => (p.id === id ? updated : p)),
        activityLogs: appendLog(db, 'plans', 'update_plan', `Revised plan ${updated.name} to v${nextVersion}.`, updated.refId, updated.id),
      }));
      get().addToast('Plan updated', `${updated.name} revised to version ${nextVersion}.`);
      return { ok: true, id };
    },

    approvePlan: (id) => {
      const existing = get().db.plans.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Plan not found.' };
      const now = new Date().toISOString();
      commit((db) => ({
        ...db,
        plans: db.plans.map((p) =>
          p.id === id
            ? { ...p, status: 'active', active: true, approvedBy: db.settings.activeUserName, approvedAt: now, updatedAt: now }
            : p
        ),
        activityLogs: appendLog(db, 'plans', 'approve_plan', `Approved plan ${existing.name} (${existing.code}).`, existing.refId, id),
      }));
      get().addToast('Plan approved', `${existing.name} is now active.`);
      return { ok: true, id };
    },

    deprecatePlan: (id) => {
      const existing = get().db.plans.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Plan not found.' };
      const now = new Date().toISOString();
      commit((db) => ({
        ...db,
        plans: db.plans.map((p) =>
          p.id === id ? { ...p, status: 'deprecated', active: false, updatedAt: now } : p
        ),
        activityLogs: appendLog(db, 'plans', 'deprecate_plan', `Deprecated plan ${existing.name}.`, existing.refId, id),
      }));
      get().addToast('Plan deprecated', 'Retained for historical subscriptions.', 'warning');
      return { ok: true, id };
    },

    archivePlan: (id, archived) => {
      const existing = get().db.plans.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Plan not found.' };
      commit((db) => ({
        ...db,
        plans: db.plans.map((p) =>
          p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p
        ),
        activityLogs: appendLog(db, 'plans', archived ? 'archive_plan' : 'restore_plan', `${archived ? 'Archived' : 'Restored'} plan ${existing.name}.`, existing.refId, id),
      }));
      get().addToast(archived ? 'Plan archived' : 'Plan restored');
      return { ok: true, id };
    },

    duplicatePlan: (id) => {
      const existing = get().db.plans.find((p) => p.id === id);
      if (!existing) return { ok: false, error: 'Plan not found.' };
      const suffix = Math.floor(10 + Math.random() * 89);
      return get().createPlan({
        code: `${existing.code}-C${suffix}`,
        name: `${existing.name} (Copy)`,
        productService: existing.productService,
        type: existing.type,
        billingInterval: existing.billingInterval,
        price: existing.price,
        trialDays: existing.trialDays,
        active: false,
        includedSummary: existing.includedSummary,
        description: existing.description,
        changeNote: `Duplicated from ${existing.refId} v${existing.version}`,
        entitlements: existing.entitlements.map((e) => ({ ...e })),
      });
    },

    createCustomer: (input) => {
      const state = get();
      const id = generateId('cus');
      const refId = nextRefId(state.db.settings.prefixes.customer, state.db.customers.map((c) => c.refId));
      const now = new Date().toISOString();
      const customer: CustomerAccount = {
        ...input,
        id,
        refId,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      commit((db) => ({
        ...db,
        customers: [customer, ...db.customers],
        activityLogs: appendLog(db, 'subscriptions', 'create_customer', `Added fictional customer ${customer.alias}.`, refId, id),
      }));
      get().addToast('Customer created', customer.alias);
      return { ok: true, id };
    },

    updateCustomer: (id, input) => {
      commit((db) => ({
        ...db,
        customers: db.customers.map((c) =>
          c.id === id ? { ...c, ...input, updatedAt: new Date().toISOString() } : c
        ),
      }));
      get().addToast('Customer updated');
      return { ok: true, id };
    },

    createSubscription: (input) => {
      const state = get();
      const plan = state.db.plans.find((p) => p.id === input.planId);
      const customer = state.db.customers.find((c) => c.id === input.customerId);
      if (!plan) return { ok: false, error: 'Selected plan not found.' };
      if (!customer) return { ok: false, error: 'Selected customer not found.' };
      if (
        !state.db.settings.allowMultipleSubscriptionsPerCustomer &&
        state.db.subscriptions.some((s) => s.customerId === input.customerId && !s.archived && s.status !== 'cancelled')
      ) {
        return { ok: false, error: 'Multiple active subscriptions per customer are disabled in Settings.' };
      }

      const id = generateId('sub');
      const refId = nextRefId(state.db.settings.prefixes.subscription, state.db.subscriptions.map((s) => s.refId));
      const subscriptionId = `SUB-${new Date().getFullYear()}-${refId.split('-')[1]}`;
      const now = new Date().toISOString();
      const periodKey = input.startDate.slice(0, 7);

      const sub: Subscription = {
        id,
        refId,
        subscriptionId,
        customerId: customer.id,
        planId: plan.id,
        planVersionSnapshot: plan.version,
        planCodeSnapshot: plan.code,
        planNameSnapshot: plan.name,
        planPriceSnapshot: plan.price,
        billingInterval: plan.billingInterval,
        addons: input.addons ?? [],
        startDate: input.startDate,
        endDate: input.endDate,
        renewalDate: input.renewalDate,
        currentPeriodStart: input.startDate,
        currentPeriodEnd: input.renewalDate,
        trialStatus: input.trialStatus,
        autoRenew: input.autoRenew,
        status: input.status,
        discountPercent: input.discountPercent,
        owner: input.owner,
        branch: input.branch,
        notes: input.notes,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      // Auto-allocate initial cycle entitlements for the new subscription
      const initialAllocations: UsageLedgerEntry[] = plan.entitlements
        .filter((ent) => ent.resetPerCycle)
        .map((ent, idx) => ({
          id: generateId('usg'),
          refId: nextRefId(state.db.settings.prefixes.usage, [
            ...state.db.usageEntries.map((u) => u.refId),
            `${state.db.settings.prefixes.usage}-${100 + idx}`,
          ]),
          subscriptionId: id,
          benefitKey: ent.key,
          benefitLabel: ent.label,
          unit: ent.unit,
          entryType: 'allocation' as const,
          allocatedAmount: ent.allocatedAmount,
          usedDelta: 0,
          adjustmentAmount: 0,
          periodKey,
          actionDate: input.startDate,
          resetToken: `${id}::${ent.key}::${periodKey}`,
          approvalStatus: 'approved' as const,
          notes: `Initial cycle entitlement allocation from ${plan.name} (v${plan.version}).`,
          createdBy: state.db.settings.activeUserName,
          archived: false,
          createdAt: now,
          updatedAt: now,
        }));

      commit((db) => ({
        ...db,
        subscriptions: [sub, ...db.subscriptions],
        usageEntries: [...initialAllocations, ...db.usageEntries],
        activityLogs: appendLog(
          db,
          'subscriptions',
          'create_subscription',
          `Enrolled ${customer.alias} on ${plan.name} (${subscriptionId}).`,
          subscriptionId,
          id
        ),
      }));
      get().addToast('Subscription created', `${subscriptionId} enrolled with initial entitlements.`);
      return { ok: true, id };
    },

    updateSubscription: (id, input) => {
      const existing = get().db.subscriptions.find((s) => s.id === id);
      if (!existing) return { ok: false, error: 'Subscription not found.' };
      commit((db) => ({
        ...db,
        subscriptions: db.subscriptions.map((s) =>
          s.id === id ? { ...s, ...input, updatedAt: new Date().toISOString() } : s
        ),
        activityLogs: appendLog(db, 'subscriptions', 'update_subscription', `Updated subscription ${existing.subscriptionId}.`, existing.subscriptionId, id),
      }));
      get().addToast('Subscription updated');
      return { ok: true, id };
    },

    archiveSubscription: (id, archived) => {
      const existing = get().db.subscriptions.find((s) => s.id === id);
      if (!existing) return { ok: false, error: 'Subscription not found.' };
      commit((db) => ({
        ...db,
        subscriptions: db.subscriptions.map((s) =>
          s.id === id ? { ...s, archived, updatedAt: new Date().toISOString() } : s
        ),
        activityLogs: appendLog(
          db,
          'subscriptions',
          archived ? 'archive_subscription' : 'restore_subscription',
          `${archived ? 'Archived' : 'Restored'} subscription ${existing.subscriptionId}.`,
          existing.subscriptionId,
          id
        ),
      }));
      get().addToast(archived ? 'Subscription archived' : 'Subscription restored');
      return { ok: true, id };
    },

    addUsageEntry: (input) => {
      const state = get();
      const sub = state.db.subscriptions.find((s) => s.id === input.subscriptionId);
      if (!sub) return { ok: false, error: 'Subscription not found.' };
      const plan = state.db.plans.find((p) => p.id === sub.planId);
      const ent = plan?.entitlements.find((e) => e.key === input.benefitKey);

      // Guard against overdrawing credits on consumption
      if (input.entryType === 'consumption' && input.usedDelta > 0) {
        const balances = computeCreditBalances(state.db.usageEntries, sub.id, input.periodKey);
        const bal = balances.find((b) => b.benefitKey === input.benefitKey);
        if (bal && bal.remaining - input.usedDelta < 0) {
          return {
            ok: false,
            error: `Consumption (${input.usedDelta}) exceeds remaining balance (${bal.remaining} ${bal.unit}). Submit an approved adjustment first.`,
          };
        }
      }

      const id = generateId('usg');
      const refId = nextRefId(state.db.settings.prefixes.usage, state.db.usageEntries.map((u) => u.refId));
      const now = new Date().toISOString();
      const needsApproval =
        input.entryType === 'adjustment' && state.db.settings.requireApprovalForUsageAdjustment;

      const entry: UsageLedgerEntry = {
        id,
        refId,
        subscriptionId: sub.id,
        benefitKey: input.benefitKey,
        benefitLabel: ent?.label ?? input.benefitKey,
        unit: ent?.unit ?? 'units',
        entryType: input.entryType,
        allocatedAmount: input.entryType === 'allocation' || input.entryType === 'reset' ? input.allocatedAmount : 0,
        usedDelta: input.entryType === 'consumption' ? input.usedDelta : 0,
        adjustmentAmount: input.entryType === 'adjustment' ? input.adjustmentAmount : 0,
        periodKey: input.periodKey,
        actionDate: input.actionDate,
        resetToken: input.entryType === 'reset' ? `${sub.id}::${input.benefitKey}::${input.periodKey}` : undefined,
        approvalStatus: needsApproval ? 'pending' : 'approved',
        notes: input.notes,
        createdBy: state.db.settings.activeUserName,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      // Prevent duplicate reset token for same period
      if (
        entry.resetToken &&
        state.db.usageEntries.some((u) => !u.archived && u.resetToken === entry.resetToken)
      ) {
        return { ok: false, error: `Cycle entitlement already allocated/reset for ${input.periodKey}.` };
      }

      commit((db) => ({
        ...db,
        usageEntries: [entry, ...db.usageEntries],
        activityLogs: appendLog(
          db,
          'usage',
          `usage_${entry.entryType}`,
          `Recorded ${entry.entryType} (${entry.benefitLabel}) for ${sub.subscriptionId}.`,
          refId,
          id
        ),
      }));
      get().addToast(
        needsApproval ? 'Adjustment submitted for review' : 'Usage entry recorded',
        needsApproval ? 'Awaiting Billing Reviewer approval.' : `${entry.benefitLabel} updated.`
      );
      return { ok: true, id };
    },

    resetCycleEntitlements: (subscriptionId, periodKey) => {
      const state = get();
      const sub = state.db.subscriptions.find((s) => s.id === subscriptionId);
      if (!sub) return { ok: false, error: 'Subscription not found.' };
      const plan = state.db.plans.find((p) => p.id === sub.planId);
      if (!plan) return { ok: false, error: 'Linked plan not found.' };

      const resettable = plan.entitlements.filter((e) => e.resetPerCycle);
      if (resettable.length === 0) {
        return { ok: false, error: 'No resettable entitlements configured on this plan.' };
      }

      const toCreate: UsageLedgerEntry[] = [];
      let baseRef = state.db.usageEntries.map((u) => u.refId);
      const now = new Date().toISOString();

      for (const ent of resettable) {
        const token = `${sub.id}::${ent.key}::${periodKey}`;
        if (state.db.usageEntries.some((u) => !u.archived && u.resetToken === token)) {
          continue; // Idempotent: skip already reset entitlement
        }
        const addonExtra = sub.addons.reduce((sum, a) => {
          const addonPlan = state.db.plans.find((p) => p.id === a.addonId);
          const match = addonPlan?.entitlements.find((ae) => ae.key === ent.key);
          return sum + (match ? match.allocatedAmount * a.quantity : 0);
        }, 0);
        const refId = nextRefId(state.db.settings.prefixes.usage, baseRef);
        baseRef = [...baseRef, refId];
        toCreate.push({
          id: generateId('usg'),
          refId,
          subscriptionId: sub.id,
          benefitKey: ent.key,
          benefitLabel: ent.label,
          unit: ent.unit,
          entryType: 'reset',
          allocatedAmount: ent.allocatedAmount + addonExtra,
          usedDelta: 0,
          adjustmentAmount: 0,
          periodKey,
          actionDate: now.slice(0, 10),
          resetToken: token,
          approvalStatus: 'approved',
          notes: `Idempotent cycle reset for ${periodKey} (Base ${ent.allocatedAmount} + Add-ons ${addonExtra}).`,
          createdBy: state.db.settings.activeUserName,
          archived: false,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (toCreate.length === 0) {
        return { ok: false, error: `All resettable entitlements for ${periodKey} have already been initialized.` };
      }

      commit((db) => ({
        ...db,
        usageEntries: [...toCreate, ...db.usageEntries],
        activityLogs: appendLog(
          db,
          'usage',
          'cycle_reset',
          `Reset ${toCreate.length} entitlements for ${sub.subscriptionId} (${periodKey}).`,
          sub.subscriptionId,
          sub.id
        ),
      }));
      get().addToast('Cycle reset complete', `Allocated ${toCreate.length} entitlements for ${periodKey}.`);
      return { ok: true };
    },

    reviewUsageAdjustment: (id, decision) => {
      const existing = get().db.usageEntries.find((u) => u.id === id);
      if (!existing) return { ok: false, error: 'Entry not found.' };
      commit((db) => ({
        ...db,
        usageEntries: db.usageEntries.map((u) =>
          u.id === id
            ? { ...u, approvalStatus: decision, approvedBy: db.settings.activeUserName, updatedAt: new Date().toISOString() }
            : u
        ),
        activityLogs: appendLog(
          db,
          'usage',
          `adjustment_${decision}`,
          `${decision === 'approved' ? 'Approved' : 'Rejected'} usage adjustment ${existing.refId}.`,
          existing.refId,
          id
        ),
      }));
      get().addToast(`Adjustment ${decision}`);
      return { ok: true, id };
    },

    archiveUsageEntry: (id, archived) => {
      commit((db) => ({
        ...db,
        usageEntries: db.usageEntries.map((u) =>
          u.id === id ? { ...u, archived, updatedAt: new Date().toISOString() } : u
        ),
      }));
      get().addToast(archived ? 'Entry archived' : 'Entry restored');
      return { ok: true, id };
    },

    generateCycleInvoice: (input) => {
      const state = get();
      const sub = state.db.subscriptions.find((s) => s.id === input.subscriptionId);
      if (!sub) return { ok: false, error: 'Subscription not found.' };

      // Strict duplicate invoice check per subscription + period (excluding voided/reversed)
      const duplicate = state.db.invoices.find(
        (inv) =>
          !inv.archived &&
          inv.subscriptionId === sub.id &&
          inv.periodKey === input.periodKey &&
          inv.status !== 'voided' &&
          inv.status !== 'reversed'
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Invoice ${duplicate.invoiceNumber} already exists for ${sub.subscriptionId} in period ${input.periodKey}. Void it first to re-issue.`,
        };
      }

      const preview = previewCycleInvoice(
        sub,
        input.periodStart,
        input.periodEnd,
        input.prorationRule,
        input.discountAmount
      );

      const id = generateId('inv');
      const refId = nextRefId(state.db.settings.prefixes.invoice, state.db.invoices.map((i) => i.refId));
      const invoiceNumber = `INV-${new Date().getFullYear()}-${refId.split('-')[1]}`;
      const now = new Date().toISOString();

      const lineItems: InvoiceLineItem[] = [
        {
          id: generateId('li'),
          label: `${sub.planNameSnapshot} (v${sub.planVersionSnapshot})${preview.prorationFactor < 1 ? ` — prorated ${(preview.prorationFactor * 100).toFixed(1)}%` : ''}`,
          kind: preview.prorationFactor < 1 ? 'proration' : 'plan',
          quantity: 1,
          unitPrice: preview.proratedPlanAmount,
          amount: preview.proratedPlanAmount,
        },
        ...sub.addons.map((a) => ({
          id: generateId('li'),
          label: `${a.name}${preview.prorationFactor < 1 ? ' (prorated)' : ''}`,
          kind: 'addon' as const,
          quantity: a.quantity,
          unitPrice: roundCurrency(a.unitPrice * preview.prorationFactor),
          amount: roundCurrency(a.unitPrice * a.quantity * preview.prorationFactor),
        })),
      ];
      if (preview.discountAmount > 0) {
        lineItems.push({
          id: generateId('li'),
          label: 'Discount',
          kind: 'discount',
          quantity: 1,
          unitPrice: -preview.discountAmount,
          amount: -preview.discountAmount,
        });
      }

      const invoice: Invoice = {
        id,
        refId,
        invoiceNumber,
        subscriptionId: sub.id,
        customerId: sub.customerId,
        periodKey: input.periodKey,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        planRate: preview.planRate,
        addonsTotal: preview.addonsTotal,
        prorationRule: input.prorationRule,
        prorationFactor: preview.prorationFactor,
        prorationNote: preview.prorationNote,
        discountAmount: preview.discountAmount,
        subtotal: preview.subtotal,
        totalAmount: preview.totalAmount,
        paidAmount: 0,
        balanceAmount: preview.totalAmount,
        currency: state.db.settings.currency,
        issueDate: now.slice(0, 10),
        dueDate: input.dueDate,
        status: input.asDraft ? 'draft' : 'issued',
        lineItems,
        payments: [],
        notes: input.notes,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      commit((db) => ({
        ...db,
        invoices: [invoice, ...db.invoices],
        activityLogs: appendLog(
          db,
          'invoices',
          'generate_invoice',
          `Generated ${invoice.status} invoice ${invoiceNumber} for ${sub.subscriptionId} (${input.periodKey}).`,
          invoiceNumber,
          id
        ),
      }));
      get().addToast('Invoice generated', `${invoiceNumber} (${input.asDraft ? 'Draft' : 'Issued'}) created locally.`);
      return { ok: true, id };
    },

    issueDraftInvoice: (id) => {
      const inv = get().db.invoices.find((i) => i.id === id);
      if (!inv || inv.status !== 'draft') return { ok: false, error: 'Only draft invoices can be issued.' };
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === id ? { ...i, status: 'issued', updatedAt: new Date().toISOString() } : i
        ),
        activityLogs: appendLog(db, 'invoices', 'issue_invoice', `Issued invoice ${inv.invoiceNumber}.`, inv.invoiceNumber, id),
      }));
      get().addToast('Invoice issued', inv.invoiceNumber);
      return { ok: true, id };
    },

    recordPayment: (invoiceId, input) => {
      const state = get();
      const inv = state.db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'voided' || inv.status === 'reversed') {
        return { ok: false, error: 'Cannot record payment against a voided or reversed invoice.' };
      }
      if (input.amount > inv.balanceAmount + 0.01) {
        return {
          ok: false,
          error: `Payment (${input.amount}) exceeds remaining balance (${inv.balanceAmount}).`,
        };
      }

      const existingPayRefs = state.db.invoices.flatMap((i) => i.payments.map((p) => p.refId));
      const payRef = nextRefId(state.db.settings.prefixes.payment, existingPayRefs);
      const updatedPayments = [
        ...inv.payments,
        {
          id: generateId('pay'),
          refId: payRef,
          amount: roundCurrency(input.amount),
          method: input.method,
          paymentDate: input.paymentDate,
          referenceNote: input.referenceNote,
          recordedBy: state.db.settings.activeUserName,
        },
      ];
      const nextFin = deriveInvoiceFinancials({ ...inv, status: inv.status === 'draft' ? 'issued' : inv.status, payments: updatedPayments });

      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                payments: updatedPayments,
                paidAmount: nextFin.paidAmount,
                balanceAmount: nextFin.balanceAmount,
                status: nextFin.status,
                updatedAt: new Date().toISOString(),
              }
            : i
        ),
        activityLogs: appendLog(
          db,
          'invoices',
          'record_payment',
          `Recorded simulated payment ${payRef} (${input.amount}) on ${inv.invoiceNumber}.`,
          inv.invoiceNumber,
          invoiceId
        ),
      }));
      get().addToast('Simulated payment recorded', `${payRef} applied locally.`);
      return { ok: true, id: invoiceId };
    },

    reversePayment: (invoiceId, paymentId, reason) => {
      const state = get();
      const inv = state.db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      const now = new Date().toISOString();
      const updatedPayments = inv.payments.map((p) =>
        p.id === paymentId ? { ...p, reversed: true, reversedAt: now, reversalReason: reason || 'Manual reversal' } : p
      );
      const nextFin = deriveInvoiceFinancials({ ...inv, payments: updatedPayments });
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                payments: updatedPayments,
                paidAmount: nextFin.paidAmount,
                balanceAmount: nextFin.balanceAmount,
                status: nextFin.status,
                updatedAt: now,
              }
            : i
        ),
        activityLogs: appendLog(db, 'invoices', 'reverse_payment', `Reversed payment on ${inv.invoiceNumber}: ${reason}`, inv.invoiceNumber, invoiceId),
      }));
      get().addToast('Payment reversed', 'Invoice balance recalculated.', 'warning');
      return { ok: true, id: invoiceId };
    },

    voidInvoice: (invoiceId, reason) => {
      const inv = get().db.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === invoiceId
            ? {
                ...i,
                status: 'voided',
                balanceAmount: 0,
                notes: `${i.notes ? `${i.notes} | ` : ''}VOIDED: ${reason || 'Manual void'}`,
                updatedAt: new Date().toISOString(),
              }
            : i
        ),
        activityLogs: appendLog(db, 'invoices', 'void_invoice', `Voided invoice ${inv.invoiceNumber}: ${reason}`, inv.invoiceNumber, invoiceId),
      }));
      get().addToast('Invoice voided', 'Historical record preserved.', 'warning');
      return { ok: true, id: invoiceId };
    },

    createLifecycleRequest: (input) => {
      const state = get();
      const sub = state.db.subscriptions.find((s) => s.id === input.subscriptionId);
      if (!sub) return { ok: false, error: 'Subscription not found.' };

      const targetPlan = input.targetPlanId ? state.db.plans.find((p) => p.id === input.targetPlanId) : undefined;
      let targetStatus: Subscription['status'] = sub.status;
      let delta = 0;
      let nextInvoiceEffect = 'No immediate invoice change.';
      let entitlementEffect = 'No immediate entitlement change.';

      if (input.action === 'upgrade' || input.action === 'downgrade') {
        if (!targetPlan) return { ok: false, error: 'Select a target plan for upgrade/downgrade.' };
        if (targetPlan.id === sub.planId) return { ok: false, error: 'Target plan must differ from current plan.' };
        const calc = computePlanChangeProration(sub, targetPlan, input.effectiveDate);
        delta = calc.delta;
        nextInvoiceEffect = calc.nextInvoiceEffect;
        entitlementEffect = calc.entitlementEffect;
        targetStatus = 'active';
      } else if (input.action === 'pause') {
        targetStatus = 'paused';
        nextInvoiceEffect = 'Recurring cycle invoicing paused while subscription is paused.';
        entitlementEffect = 'Monthly credit resets held during pause.';
      } else if (input.action === 'resume') {
        targetStatus = 'active';
        nextInvoiceEffect = 'Recurring billing resumes on next configured cycle date.';
        entitlementEffect = 'Entitlement allocations resume on next cycle.';
      } else if (input.action === 'cancel') {
        targetStatus = 'cancelled';
        nextInvoiceEffect = 'No further recurring invoices scheduled after cancellation date.';
        entitlementEffect = 'Entitlements closed; historical usage and invoices preserved.';
      } else if (input.action === 'renew') {
        targetStatus = 'active';
        nextInvoiceEffect = `Next cycle invoice prepared for ${sub.planNameSnapshot} rate (manual generation required).`;
        entitlementEffect = 'Entitlements eligible for cycle reset without double deduction.';
      }

      const id = generateId('lfc');
      const refId = nextRefId(state.db.settings.prefixes.lifecycle, state.db.lifecycleChanges.map((l) => l.refId));
      const now = new Date().toISOString();
      const needsApproval =
        state.db.settings.requireApprovalForUpgradeDowngrade &&
        (input.action === 'upgrade' || input.action === 'downgrade' || input.action === 'cancel');

      const record: LifecycleChange = {
        id,
        refId,
        subscriptionId: sub.id,
        customerId: sub.customerId,
        action: input.action,
        effectiveDate: input.effectiveDate,
        previousPlanId: sub.planId,
        previousPlanLabel: `${sub.planNameSnapshot} (v${sub.planVersionSnapshot})`,
        targetPlanId: targetPlan?.id,
        targetPlanLabel: targetPlan ? `${targetPlan.name} (v${targetPlan.version})` : undefined,
        previousStatus: sub.status,
        targetStatus,
        cancelReason: input.cancelReason,
        pauseResumeNote: input.pauseResumeNote,
        estimatedProrationDelta: delta,
        nextInvoiceEffect,
        entitlementEffect,
        approvalStatus: needsApproval ? 'pending' : 'approved',
        applied: false,
        requestedBy: state.db.settings.activeUserName,
        reviewNotes: input.reviewNotes,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      commit((db) => ({
        ...db,
        lifecycleChanges: [record, ...db.lifecycleChanges],
        activityLogs: appendLog(
          db,
          'lifecycle',
          `request_${input.action}`,
          `Created ${input.action} lifecycle request (${refId}) for ${sub.subscriptionId}.`,
          refId,
          id
        ),
      }));
      get().addToast(
        needsApproval ? 'Lifecycle request submitted' : 'Lifecycle request ready',
        needsApproval ? 'Requires review/approval before applying.' : 'Click Apply to execute transition.'
      );
      return { ok: true, id };
    },

    reviewLifecycleRequest: (id, decision, notes) => {
      const existing = get().db.lifecycleChanges.find((l) => l.id === id);
      if (!existing) return { ok: false, error: 'Lifecycle request not found.' };
      commit((db) => ({
        ...db,
        lifecycleChanges: db.lifecycleChanges.map((l) =>
          l.id === id
            ? {
                ...l,
                approvalStatus: decision,
                reviewedBy: db.settings.activeUserName,
                reviewNotes: notes ?? l.reviewNotes,
                updatedAt: new Date().toISOString(),
              }
            : l
        ),
        activityLogs: appendLog(
          db,
          'lifecycle',
          `review_${decision}`,
          `${decision === 'approved' ? 'Approved' : 'Rejected'} lifecycle request ${existing.refId}.`,
          existing.refId,
          id
        ),
      }));
      get().addToast(`Request ${decision}`);
      return { ok: true, id };
    },

    applyLifecycleRequest: (id) => {
      const state = get();
      const req = state.db.lifecycleChanges.find((l) => l.id === id);
      if (!req) return { ok: false, error: 'Lifecycle request not found.' };
      if (req.applied) return { ok: false, error: 'Already applied.' };
      if (req.approvalStatus !== 'approved') return { ok: false, error: 'Must be approved before applying.' };

      const sub = state.db.subscriptions.find((s) => s.id === req.subscriptionId);
      if (!sub) return { ok: false, error: 'Linked subscription not found.' };
      const targetPlan = req.targetPlanId ? state.db.plans.find((p) => p.id === req.targetPlanId) : undefined;
      const now = new Date().toISOString();

      commit((db) => ({
        ...db,
        lifecycleChanges: db.lifecycleChanges.map((l) =>
          l.id === id ? { ...l, applied: true, appliedAt: now, updatedAt: now } : l
        ),
        subscriptions: db.subscriptions.map((s) => {
          if (s.id !== sub.id) return s;
          return {
            ...s,
            status: req.targetStatus,
            planId: targetPlan ? targetPlan.id : s.planId,
            planVersionSnapshot: targetPlan ? targetPlan.version : s.planVersionSnapshot,
            planCodeSnapshot: targetPlan ? targetPlan.code : s.planCodeSnapshot,
            planNameSnapshot: targetPlan ? targetPlan.name : s.planNameSnapshot,
            planPriceSnapshot: targetPlan ? targetPlan.price : s.planPriceSnapshot,
            billingInterval: targetPlan ? targetPlan.billingInterval : s.billingInterval,
            trialStatus: req.targetStatus === 'active' && s.trialStatus === 'in_trial' ? 'converted' : s.trialStatus,
            updatedAt: now,
          };
        }),
        activityLogs: appendLog(
          db,
          'lifecycle',
          `apply_${req.action}`,
          `Applied ${req.action} (${req.refId}) to ${sub.subscriptionId}.`,
          req.refId,
          id
        ),
      }));
      get().addToast('Lifecycle transition applied', `${sub.subscriptionId} updated to ${req.targetStatus}.`);
      return { ok: true, id };
    },

    saveReportSnapshot: (input) => {
      const state = get();
      const id = generateId('rpt');
      const refId = nextRefId(state.db.settings.prefixes.report, state.db.reportSnapshots.map((r) => r.refId));
      const now = new Date().toISOString();
      const snapshot: ReportSnapshot = {
        ...input,
        id,
        refId,
        createdBy: state.db.settings.activeUserName,
        createdAt: now,
        updatedAt: now,
      };
      commit((db) => ({
        ...db,
        reportSnapshots: [snapshot, ...db.reportSnapshots],
        activityLogs: appendLog(db, 'reports', 'save_snapshot', `Saved report snapshot ${refId} (${snapshot.periodKey}).`, refId, id),
      }));
      get().addToast('Report snapshot saved', refId);
      return { ok: true, id };
    },

    archiveReportSnapshot: (id, archived) => {
      commit((db) => ({
        ...db,
        reportSnapshots: db.reportSnapshots.map((r) =>
          r.id === id ? { ...r, status: archived ? 'archived' : 'published', updatedAt: new Date().toISOString() } : r
        ),
      }));
      get().addToast(archived ? 'Snapshot archived' : 'Snapshot restored');
      return { ok: true, id };
    },
  };
});
