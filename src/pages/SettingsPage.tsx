import React, { useState } from 'react';
import {
  Building2,
  Sliders,
  ShieldCheck,
  Database,
  History,
  Download,
  Upload,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { ROLE_LIST, ROLE_PERMISSIONS } from '../lib/permissions';
import { downloadJsonBackup } from '../lib/storage';
import { validateBackupDatabase } from '../lib/validation';
import { formatDateTime } from '../lib/format';
import { AppDatabase, BusinessSettings } from '../types/domain';
import { Button, Card, Field, PageHeader, inputClass } from '../components/ui';

type Tab = 'profile' | 'rules' | 'roles' | 'data' | 'audit';

export const SettingsPage: React.FC = () => {
  const { db, updateSettings, switchRole, restoreDatabase, resetDemoData, addToast } = useAppStore();
  const perms = ROLE_PERMISSIONS[db.settings.activeRole].permissions.settings;
  const [tab, setTab] = useState<Tab>('profile');

  // Local draft form state
  const [draft, setDraft] = useState<BusinessSettings>(db.settings);

  // Backup import state
  const [importPreview, setImportPreview] = useState<{
    data: AppDatabase;
    summary: Record<string, number>;
  } | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const saveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(draft);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErrors([]);
    setImportPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const check = validateBackupDatabase(parsed);
        if (!check.ok || !check.data || !check.summary) {
          setImportErrors(check.errors);
          return;
        }
        setImportPreview({ data: check.data, summary: check.summary });
      } catch {
        setImportErrors(['Invalid JSON file. Could not parse backup contents.']);
      }
    };
    reader.readAsText(file);
  };

  const confirmRestore = () => {
    if (!importPreview) return;
    restoreDatabase(importPreview.data);
    setDraft(importPreview.data.settings);
    setImportPreview(null);
  };

  const handleReset = () => {
    if (
      window.confirm(
        'Reset ALL demo data in local storage back to the initial seeded dataset? Any edits you made will be replaced.'
      )
    ) {
      resetDemoData();
      setDraft(useAppStore.getState().db.settings);
    }
  };

  if (!perms.read) {
    return (
      <Card className="p-8 text-center">
        <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-amber-500" />
        <h2 className="font-display text-base font-bold">Settings Access Restricted (Simulated Role)</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Your current simulated role ({ROLE_PERMISSIONS[db.settings.activeRole].label}) does not have access to Settings.
          Switch roles from the header bar to configure the demo workspace.
        </p>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Settings & Governance"
        subtitle="Configure business profile, billing/proration rules, simulated roles, local JSON backups and audit history."
        badge="Local Browser Storage"
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {([
          ['profile', Building2, 'Business Profile'],
          ['rules', Sliders, 'Billing & Rules'],
          ['roles', ShieldCheck, 'Roles & Permissions'],
          ['data', Database, 'Backup & Reset'],
          ['audit', History, 'Activity Audit'],
        ] as const).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tab === key
                ? 'border-cyan-500/40 bg-[#341c69] text-white'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={saveDraft} className="space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              Changes saved here immediately reflect across printable invoices, PDF exports and the app shell.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Company Name" required>
                <input value={draft.companyName} onChange={(e) => setDraft({ ...draft, companyName: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Tagline">
                <input value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Demo Email">
                <input value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Demo Phone">
                <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Street Address">
                <input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="City / State">
                <div className="grid grid-cols-2 gap-2">
                  <input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} className={inputClass} disabled={!perms.write} />
                  <input value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} className={inputClass} disabled={!perms.write} />
                </div>
              </Field>
              <Field label="Synthetic Registration / GST Demo Label">
                <input value={draft.gstDemoLabel} onChange={(e) => setDraft({ ...draft, gstDemoLabel: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Working Hours (Demo)">
                <input value={draft.workingHours} onChange={(e) => setDraft({ ...draft, workingHours: e.target.value })} className={inputClass} disabled={!perms.write} />
              </Field>
            </div>
            <Field label="Printable Invoice Footer Note">
              <textarea rows={2} value={draft.invoiceFooterNote} onChange={(e) => setDraft({ ...draft, invoiceFooterNote: e.target.value })} className={inputClass} disabled={!perms.write} />
            </Field>
            {perms.write && (
              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button type="button" variant="secondary" onClick={() => setDraft(db.settings)}>Revert</Button>
                <Button type="submit" variant="aqua">Save Profile</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-5">
          <form onSubmit={saveDraft} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Currency Code">
                <select value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} className={inputClass} disabled={!perms.write}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </Field>
              <Field label="Date Format">
                <select value={draft.dateFormat} onChange={(e) => setDraft({ ...draft, dateFormat: e.target.value as BusinessSettings['dateFormat'] })} className={inputClass} disabled={!perms.write}>
                  <option value="dd MMM yyyy">28 Dec 2026</option>
                  <option value="yyyy-MM-dd">2026-12-28</option>
                  <option value="dd/MM/yyyy">28/12/2026</option>
                </select>
              </Field>
              <Field label="Default Proration Rule">
                <select value={draft.defaultProrationRule} onChange={(e) => setDraft({ ...draft, defaultProrationRule: e.target.value as BusinessSettings['defaultProrationRule'] })} className={inputClass} disabled={!perms.write}>
                  <option value="daily_30">Daily (30-day standard)</option>
                  <option value="daily_actual">Daily (Actual calendar days)</option>
                  <option value="half_cycle">Flat half-cycle (50%)</option>
                  <option value="none">None (Full 100% cycle)</option>
                </select>
              </Field>
              <Field label="Default Trial Days">
                <input type="number" min={0} max={365} value={draft.defaultTrialDays} onChange={(e) => setDraft({ ...draft, defaultTrialDays: Number(e.target.value) })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Payment Terms (days)">
                <input type="number" min={1} max={180} value={draft.defaultPaymentTermsDays} onChange={(e) => setDraft({ ...draft, defaultPaymentTermsDays: Number(e.target.value) })} className={inputClass} disabled={!perms.write} />
              </Field>
              <Field label="Renewal Reminder Lead (days)">
                <input type="number" min={1} max={90} value={draft.renewalReminderDays} onChange={(e) => setDraft({ ...draft, renewalReminderDays: Number(e.target.value) })} className={inputClass} disabled={!perms.write} />
              </Field>
            </div>

            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={draft.requireApprovalForUpgradeDowngrade} onChange={(e) => setDraft({ ...draft, requireApprovalForUpgradeDowngrade: e.target.checked })} disabled={!perms.write} />
                Require human approval for upgrade, downgrade, and cancel lifecycle transitions
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={draft.requireApprovalForUsageAdjustment} onChange={(e) => setDraft({ ...draft, requireApprovalForUsageAdjustment: e.target.checked })} disabled={!perms.write} />
                Require Billing Reviewer approval for manual signed usage/credit adjustments
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={draft.allowMultipleSubscriptionsPerCustomer} onChange={(e) => setDraft({ ...draft, allowMultipleSubscriptionsPerCustomer: e.target.checked })} disabled={!perms.write} />
                Allow multiple active subscriptions per customer account
              </label>
            </div>

            {perms.write && (
              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button type="submit" variant="aqua">Save Rules</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-[var(--status-warn-bg)] p-3.5 text-xs flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <strong>Simulated Frontend Controls Only:</strong> Role switching is provided purely to demonstrate UI permissions and approval workflows. It is not production authentication or security.
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ROLE_LIST.map((r) => {
              const active = db.settings.activeRole === r.role;
              return (
                <Card key={r.role} className={`p-4 cursor-pointer transition-all ${active ? 'border-cyan-500 ring-2 ring-cyan-500/20' : ''}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold">{r.label}</h3>
                    {active && <CheckCircle2 className="h-4 w-4 text-cyan-500" />}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{r.description}</p>
                  <Button
                    variant={active ? 'aqua' : 'secondary'}
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => switchRole(r.role)}
                  >
                    {active ? 'Active Role' : 'Switch to Role'}
                  </Button>
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Module</th>
                    {ROLE_LIST.map((r) => (
                      <th key={r.role} className="px-4 py-2.5 font-semibold">{r.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(['plans', 'subscriptions', 'usage', 'invoices', 'lifecycle', 'reports', 'settings'] as const).map((mod) => (
                    <tr key={mod}>
                      <td className="px-4 py-2.5 font-semibold capitalize">{mod}</td>
                      {ROLE_LIST.map((r) => {
                        const p = r.permissions[mod] as Record<string, boolean>;
                        const flags = Object.entries(p).filter(([, v]) => v).map(([k]) => k).join(', ');
                        return <td key={r.role} className="px-4 py-2.5 text-[var(--text-secondary)]">{flags || 'None'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h3 className="font-display text-sm font-bold">Export JSON Backup</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Download the complete local database (plans, customers, subscriptions, usage ledger, invoices, lifecycle history, snapshots, and settings).
            </p>
            <Button variant="aqua" size="sm" onClick={() => { downloadJsonBackup(db); addToast('Backup downloaded'); }}>
              <Download className="h-3.5 w-3.5" /> Download JSON Backup
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-display text-sm font-bold">Validated Restore / Import</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Validates schema version and foreign-key relationships before overwriting your browser storage. Invalid files are rejected safely.
            </p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-surface-alt)]">
              <Upload className="h-3.5 w-3.5" /> Choose Backup JSON
              <input type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
            </label>
            {importErrors.length > 0 && (
              <div className="rounded-lg border border-rose-500/30 bg-[var(--status-danger-bg)] p-3 text-xs text-[var(--status-danger)] space-y-1">
                <div className="font-bold">Validation failed — existing data unchanged:</div>
                {importErrors.map((err, i) => <div key={i}>• {err}</div>)}
              </div>
            )}
            {importPreview && (
              <div className="rounded-lg border border-emerald-500/30 bg-[var(--status-success-bg)] p-3 text-xs space-y-2">
                <div className="font-bold text-[var(--status-success)]">Backup valid! Preview record counts:</div>
                <div className="grid grid-cols-2 gap-1 text-[var(--text-primary)]">
                  {Object.entries(importPreview.summary).map(([k, v]) => (
                    <div key={k} className="capitalize">{k}: <strong>{v}</strong></div>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="aqua" onClick={confirmRestore}>Confirm Restore</Button>
                  <Button size="sm" variant="secondary" onClick={() => setImportPreview(null)}>Cancel</Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 lg:col-span-2 border-rose-500/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-rose-600 dark:text-rose-400">Reset Demo Data</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Clears browser local storage and restores the initial synthetic dataset seeded for LEO Subscribe360.
                </p>
              </div>
              {perms.reset && (
                <Button variant="danger" size="sm" onClick={handleReset}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-sm font-bold">
            Local Activity History ({db.activityLogs.length} events)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-alt)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                  <th className="px-4 py-2.5 font-semibold">Actor / Role</th>
                  <th className="px-4 py-2.5 font-semibold">Module</th>
                  <th className="px-4 py-2.5 font-semibold">Ref</th>
                  <th className="px-4 py-2.5 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {db.activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[var(--text-muted)]">{formatDateTime(log.timestamp)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-medium">{log.actor} <span className="text-[10px] text-[var(--text-muted)]">({log.role})</span></td>
                    <td className="px-4 py-2.5 capitalize">{log.module}</td>
                    <td className="px-4 py-2.5 font-bold">{log.entityRef ?? '—'}</td>
                    <td className="px-4 py-2.5">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
