import { quickBooksPublicPriceExpression, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { localizeLogicalExpression } from '@/lib/utils';

const percentageFormatter = new Intl.NumberFormat('es', {
  style: 'percent',
  maximumFractionDigits: 10,
});

export function isPricingPercentage(name: string) {
  return name === 'VATRate' || name === 'clientMargin';
}

export function formatPricingPercentage(value: unknown): string | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? percentageFormatter.format(value / 100)
    : undefined;
}

export function formatPublicPriceFormula(expression: string): string {
  if (expression === quickBooksPublicPriceExpression) return getLocaleTexts().common.publicPriceCalculation;
  return localizeLogicalExpression(expression, TypeOfOriginEnum.quickbooks_desktop, 'Items')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷');
}

