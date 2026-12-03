export const reportNumberFormats = ['standard', 'whole', 'accounting'] as const;
export type ReportNumberFormat = (typeof reportNumberFormats)[number];

export type ReportAmountFormatter = Pick<Intl.NumberFormat, 'format'> & {
  negativeParentheses?: boolean;
};

export function createReportAmountFormatter(numberFormat: ReportNumberFormat): ReportAmountFormatter {
  const digits = numberFormat === 'whole' ? 0 : 2;
  const formatter = new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return { format: formatter.format, negativeParentheses: numberFormat === 'accounting' };
}

export function formatReportAmount(
  value: number,
  formatter: ReportAmountFormatter,
  prefix = ''
): string {
  if (formatter.negativeParentheses && value < 0) {
    return `(${prefix}${formatter.format(-value)})`;
  }
  return `${prefix}${formatter.format(value)}`;
}
