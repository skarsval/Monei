import type { CurrencyCode } from '../types/monei';

export function getCurrencySymbol(code: CurrencyCode): string {
  switch (code) {
    case 'USD':
      return '$';
    case 'MXN':
      return '$';
    case 'EUR':
      return '€';
    case 'PEN':
    default:
      return 'S/';
  }
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  hidden = false,
): string {
  const symbol = getCurrencySymbol(currency);
  if (hidden) {
    return `${symbol} •••••`;
  }
  const formatted = new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol} ${formatted}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  });
}
