import React from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({
  status,
  className = '',
}) => {
  const normalized = status.toLowerCase();
  let tone = 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] border-[var(--border-subtle)]';

  if (['active', 'paid', 'approved', 'published', 'converted', 'applied'].includes(normalized)) {
    tone = 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-emerald-500/20';
  } else if (['trial', 'in_trial', 'issued', 'pending', 'partially_paid'].includes(normalized)) {
    tone = 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-cyan-500/25';
  } else if (['paused', 'draft', 'deprecated'].includes(normalized)) {
    tone = 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-amber-500/25';
  } else if (['overdue', 'past_due', 'cancelled', 'rejected', 'voided', 'reversed', 'expired'].includes(normalized)) {
    tone = 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-rose-500/25';
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize whitespace-nowrap ${tone} ${className}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, badge, actions }) => (
  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {title}
        </h1>
        {badge && (
          <span className="rounded-md border border-cyan-500/25 bg-[var(--brand-aqua-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-aqua)]">
            {badge}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-0.5 text-sm text-[var(--text-muted)]">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] ${className}`}
  >
    {children}
  </div>
);

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'aqua' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'primary', size = 'md', className = '', ...props }) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500/50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap';
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-sm',
  };
  const variants = {
    primary: 'bg-[#341c69] text-white hover:bg-[#46258c] dark:bg-purple-600 dark:hover:bg-purple-500',
    aqua: 'bg-[#0891b2] text-white hover:bg-[#0e7490]',
    secondary:
      'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)]',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
    ghost: 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]',
  };
  return <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
};

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, size = 'lg', children }) => {
  if (!open) return null;
  const maxW = size === 'md' ? 'max-w-lg' : size === 'xl' ? 'max-w-4xl' : 'max-w-2xl';
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`flex max-h-[92vh] w-full ${maxW} flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
    {icon && (
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-purple-soft)] text-[var(--brand-purple)]">
        {icon}
      </div>
    )}
    <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const Field: React.FC<{
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, required, error, hint, children }) => (
  <div className="space-y-1">
    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
      {label}
      {required && <span className="ml-0.5 text-rose-500">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-[11px] font-medium text-rose-500">{error}</p>
    ) : hint ? (
      <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>
    ) : null}
  </div>
);

export const inputClass =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2 no-print">
      {toasts.map((t) => {
        const icon =
          t.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
          ) : t.variant === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          ) : t.variant === 'info' ? (
            <Info className="h-4 w-4 text-cyan-500 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
          );
        return (
          <div
            key={t.id}
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-elevated)]"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[var(--text-primary)]">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{t.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
