export const reportNumberFormats = ['standard', 'whole', 'accounting', 'whole-accounting'] as const;
export type ReportNumberFormat = (typeof reportNumberFormats)[number];
export const reportAmountScales = ['units', 'thousands', 'millions'] as const;
export type ReportAmountScale = (typeof reportAmountScales)[number];

export function isWholeReportNumberFormat(format: ReportNumberFormat): boolean {
  return format === 'whole' || format === 'whole-accounting';
}

export function hasReportNegativeParentheses(format: ReportNumberFormat): boolean {
  return format === 'accounting' || format === 'whole-accounting';
}

export function reportNumberFormatFor(whole: boolean, parentheses: boolean): ReportNumberFormat {
  return whole ? (parentheses ? 'whole-accounting' : 'whole') : (parentheses ? 'accounting' : 'standard');
}

export type ReportAmountFormatter = Pick<Intl.NumberFormat, 'format'> & {
  negativeParentheses?: boolean;
  amountDivisor?: number;
};

export function createReportAmountFormatter(numberFormat: ReportNumberFormat, scale: ReportAmountScale = 'units'): ReportAmountFormatter {
  const digits = isWholeReportNumberFormat(numberFormat) ? 0 : 2;
  const formatter = new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return {
    format: formatter.format,
    negativeParentheses: hasReportNegativeParentheses(numberFormat),
    amountDivisor: scale === 'millions' ? 1_000_000 : scale === 'thousands' ? 1_000 : 1,
  };
}

export function formatReportAmount(
  value: number,
  formatter: ReportAmountFormatter,
  prefix = '',
  monetary = false
): string {
  const displayed = monetary ? value / (formatter.amountDivisor ?? 1) : value;
  if (formatter.negativeParentheses && displayed < 0) {
    return `(${prefix}${formatter.format(-displayed)})`;
  }
  return `${prefix}${formatter.format(displayed)}`;
}
