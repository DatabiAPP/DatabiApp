export function getCurrencyLabel(currency: unknown): string {
  const normalizedCurrency = String(currency ?? '').trim().toUpperCase();
  return normalizedCurrency === 'CRC' || normalizedCurrency === 'USD'
    ? normalizedCurrency
    : 'Moneda no encontrada';
}

export function getCurrencySymbol(currency: unknown): string {
  const normalizedCurrency = String(currency ?? '').trim().toUpperCase();
  if (normalizedCurrency === 'CRC') return '₡';
  if (normalizedCurrency === 'USD') return '$';
  return '';
}