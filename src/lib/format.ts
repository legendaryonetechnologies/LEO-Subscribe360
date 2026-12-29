import { format, parseISO } from 'date-fns';

export function formatCurrency(
  amount: number,
  currency = 'INR',
  locale = 'en-IN'
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function formatDate(
  isoDate?: string,
  pattern: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy' = 'dd MMM yyyy'
): string {
  if (!isoDate) return '—';
  try {
    const parsed = parseISO(isoDate);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return format(parsed, pattern);
  } catch {
    return isoDate;
  }
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    const parsed = parseISO(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return format(parsed, 'dd MMM yyyy, HH:mm');
  } catch {
    return iso;
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nextRefId(prefix: string, existingRefs: string[]): string {
  let max = 100;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const ref of existingRefs) {
    const match = ref.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${max + 1}`;
}

export function labelInterval(interval: string): string {
  if (interval === 'monthly') return 'Monthly';
  if (interval === 'quarterly') return 'Quarterly';
  if (interval === 'annual') return 'Annual';
  return interval;
}

export function labelPaymentMethod(method: string): string {
  const map: Record<string, string> = {
    demo_upi: 'Demo UPI',
    demo_neft: 'Demo NEFT/RTGS',
    demo_card: 'Demo Card',
    demo_cheque: 'Demo Cheque',
    demo_credit_note: 'Demo Credit Note',
  };
  return map[method] ?? method;
}
