import { RolePermission, UserRole } from '../types/domain';

export const ROLE_PERMISSIONS: Record<UserRole, RolePermission> = {
  owner: {
    role: 'owner',
    label: 'Subscription Business Owner',
    description: 'Full simulated demonstration control across plans, subscriptions, billing, approvals, and settings.',
    permissions: {
      plans: { read: true, write: true, approve: true, archive: true },
      subscriptions: { read: true, write: true, approve: true, archive: true },
      usage: { read: true, write: true, approve: true, archive: true },
      invoices: { read: true, write: true, approve: true, archive: true },
      lifecycle: { read: true, write: true, approve: true, archive: true },
      reports: { read: true, write: true, approve: true, export: true },
      settings: { read: true, write: true, backup: true, reset: true },
    },
  },
  customer_ops: {
    role: 'customer_ops',
    label: 'Customer Operations',
    description: 'Manages subscriber registry, trials, usage logs, and initiates lifecycle requests.',
    permissions: {
      plans: { read: true, write: false, approve: false, archive: false },
      subscriptions: { read: true, write: true, approve: false, archive: false },
      usage: { read: true, write: true, approve: false, archive: false },
      invoices: { read: true, write: false, approve: false, archive: false },
      lifecycle: { read: true, write: true, approve: false, archive: false },
      reports: { read: true, write: false, approve: false, export: true },
      settings: { read: true, write: false, backup: false, reset: false },
    },
  },
  billing_reviewer: {
    role: 'billing_reviewer',
    label: 'Billing Reviewer',
    description: 'Reviews and approves plan pricing, cycle invoices, simulated payments, and credit adjustments.',
    permissions: {
      plans: { read: true, write: true, approve: true, archive: false },
      subscriptions: { read: true, write: false, approve: false, archive: false },
      usage: { read: true, write: false, approve: true, archive: false },
      invoices: { read: true, write: true, approve: true, archive: true },
      lifecycle: { read: true, write: false, approve: true, archive: false },
      reports: { read: true, write: true, approve: true, export: true },
      settings: { read: true, write: false, backup: true, reset: false },
    },
  },
  support_staff: {
    role: 'support_staff',
    label: 'Support Staff',
    description: 'Read-heavy view with ability to log usage consumption, add comments, and request renewals/pauses.',
    permissions: {
      plans: { read: true, write: false, approve: false, archive: false },
      subscriptions: { read: true, write: false, approve: false, archive: false },
      usage: { read: true, write: true, approve: false, archive: false },
      invoices: { read: true, write: false, approve: false, archive: false },
      lifecycle: { read: true, write: true, approve: false, archive: false },
      reports: { read: true, write: false, approve: false, export: false },
      settings: { read: false, write: false, backup: false, reset: false },
    },
  },
};

export const ROLE_LIST: RolePermission[] = [
  ROLE_PERMISSIONS.owner,
  ROLE_PERMISSIONS.customer_ops,
  ROLE_PERMISSIONS.billing_reviewer,
  ROLE_PERMISSIONS.support_staff,
];
