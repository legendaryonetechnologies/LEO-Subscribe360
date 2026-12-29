import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Layers, Users, Receipt, GitCompareArrows, Activity, BarChart3, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './ui';

export const GlobalSearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen, db } = useAppStore();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { group: string; label: string; sublabel: string; to: string; icon: React.ReactNode }[] = [];

    const match = (...parts: (string | undefined)[]) =>
      !q || parts.some((p) => (p ?? '').toLowerCase().includes(q));

    for (const p of db.plans.filter((x) => !x.archived)) {
      if (match(p.refId, p.code, p.name, p.productService)) {
        out.push({
          group: 'Plans & Add-ons',
          label: `${p.name} (${p.code})`,
          sublabel: `${p.refId} • v${p.version} • ${p.status}`,
          to: `/plans/${p.id}`,
          icon: <Layers className="h-4 w-4 text-cyan-500" />,
        });
      }
    }
    for (const s of db.subscriptions.filter((x) => !x.archived)) {
      const cust = db.customers.find((c) => c.id === s.customerId);
      if (match(s.refId, s.subscriptionId, cust?.alias, cust?.legalName, s.planNameSnapshot)) {
        out.push({
          group: 'Subscriptions',
          label: `${cust?.alias ?? 'Customer'} — ${s.subscriptionId}`,
          sublabel: `${s.planNameSnapshot} • ${s.status}`,
          to: `/subscriptions/${s.id}`,
          icon: <Users className="h-4 w-4 text-purple-500" />,
        });
      }
    }
    for (const i of db.invoices.filter((x) => !x.archived)) {
      const cust = db.customers.find((c) => c.id === i.customerId);
      if (match(i.invoiceNumber, i.refId, i.periodKey, cust?.alias)) {
        out.push({
          group: 'Invoices',
          label: `${i.invoiceNumber} — ${cust?.alias ?? ''}`,
          sublabel: `Period ${i.periodKey} • ${i.status}`,
          to: `/invoices/${i.id}`,
          icon: <Receipt className="h-4 w-4 text-emerald-500" />,
        });
      }
    }
    for (const l of db.lifecycleChanges.filter((x) => !x.archived)) {
      const cust = db.customers.find((c) => c.id === l.customerId);
      if (match(l.refId, l.action, cust?.alias, l.targetPlanLabel)) {
        out.push({
          group: 'Lifecycle Desk',
          label: `${l.refId} — ${l.action} (${cust?.alias ?? ''})`,
          sublabel: `${l.approvalStatus} • Effective ${l.effectiveDate}`,
          to: `/lifecycle/${l.id}`,
          icon: <GitCompareArrows className="h-4 w-4 text-amber-500" />,
        });
      }
    }
    for (const u of db.usageEntries.filter((x) => !x.archived).slice(0, 20)) {
      if (match(u.refId, u.benefitLabel, u.periodKey)) {
        out.push({
          group: 'Usage Ledger',
          label: `${u.refId} — ${u.benefitLabel}`,
          sublabel: `${u.entryType} • ${u.periodKey}`,
          to: `/usage`,
          icon: <Activity className="h-4 w-4 text-cyan-600" />,
        });
      }
    }
    for (const r of db.reportSnapshots) {
      if (match(r.refId, r.title, r.periodKey)) {
        out.push({
          group: 'Reports',
          label: r.title,
          sublabel: `${r.refId} • ${r.status}`,
          to: `/reports`,
          icon: <BarChart3 className="h-4 w-4 text-indigo-500" />,
        });
      }
    }
    return out.slice(0, 20);
  }, [db, query]);

  const go = (to: string) => {
    setSearchOpen(false);
    setQuery('');
    navigate(to);
  };

  return (
    <Modal
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      title="Global Search"
      subtitle="Search across plans, subscribers, invoices, lifecycle requests, usage and reports."
      size="lg"
    >
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type plan code, customer alias, INV-2026-101, SUB-2026-101..."
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-alt)] py-2 pl-9 pr-8 text-sm focus:border-cyan-500 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <div className="py-10 text-center text-sm text-[var(--text-muted)]">
          No matching records found for “{query}”.
        </div>
      ) : (
        <div className="max-h-96 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
          {results.map((r, idx) => (
            <Link
              key={`${r.to}-${idx}`}
              to={r.to}
              onClick={() => go(r.to)}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[var(--bg-surface-alt)] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface-alt)]">
                  {r.icon}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {r.label}
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-muted)]">{r.sublabel}</div>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[var(--bg-surface-alt)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                {r.group}
              </span>
            </Link>
          ))}
        </div>
      )}
    </Modal>
  );
};
