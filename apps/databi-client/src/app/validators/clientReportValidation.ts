import { z } from '@/lib/zod';
import { getLocaleTexts } from '@/i18n';
import { isValidDisplayDateRange } from '@/components/reports/reportDatePresets';
import {
  getReportFilterOperators as getSharedFilterOperators,
  isReportOptionFilter,
  supportsReportFilterValues,
  isNumericParameterType,
  normalizeReportViewConfiguration as normalizeSharedConfiguration,
  type ReportFilterOperator as SharedFilterOperator,
  type ReportFilterState as SharedFilterState,
  type ReportRanking as SharedReportRanking,
  type ReportRowVisibility as SharedReportRowVisibility,
} from '@ikxvxn/databi-sharedtypes';

export type ReportFilterOperator = SharedFilterOperator;
export type ReportFilterState = SharedFilterState;
export type ReportRowVisibility = SharedReportRowVisibility;
export type ReportRanking = SharedReportRanking;
export const DEFAULT_REPORT_RANKING: ReportRanking = { mode: 'none', key: '', count: 10 };

export function isEmptyFilterOperator(operator: ReportFilterOperator): boolean {
  return operator === 'isEmpty' || operator === 'isNotEmpty';
}

export const getReportFilterOperators = (type: string): ReportFilterOperator[] => [
  ...getSharedFilterOperators(type),
];

export function buildReportFilterSchema(type?: string) {
  const texts = getLocaleTexts().pages.clientReports.filterValidation;
  const operators = getReportFilterOperators(type ?? 'number').concat(
    getReportFilterOperators('text')
  );
  return z
    .object({
      key: z.string().trim().min(1, texts.fieldRequired),
      operator: z.custom<ReportFilterOperator>(
        (value) => operators.includes(value as ReportFilterOperator),
        texts.operatorInvalid
      ),
      value: z.string(),
      values: z.array(z.string().refine(value => Boolean(value.trim()), texts.valueRequired)).optional(),
      secondValue: z.string().optional(),
    })
    .superRefine((filter, context) => {
      if (filter.values !== undefined) {
        if (!supportsReportFilterValues(filter.operator) || (type && !isReportOptionFilter(type))) {
          context.addIssue({ code: 'custom', path: ['operator'], message: texts.operatorInvalid });
        }
        if (type?.toLowerCase() === 'boolean' && filter.values.some(value => value !== 'true' && value !== 'false')) {
          context.addIssue({ code: 'custom', path: ['value'], message: texts.valueRequired });
        }
        return;
      }
      if (isEmptyFilterOperator(filter.operator)) return;
      if (type && !getReportFilterOperators(type).includes(filter.operator)) {
        context.addIssue({ code: 'custom', path: ['operator'], message: texts.operatorInvalid });
      }
      if (!filter.value.trim()) {
        context.addIssue({ code: 'custom', path: ['value'], message: texts.valueRequired });
        return;
      }
      const numeric = type
        ? isNumericParameterType(type)
        : ['greaterThan', 'greaterThanOrEqual', 'lessThan', 'lessThanOrEqual', 'between'].includes(
            filter.operator
          );
      if (numeric && !Number.isFinite(Number(filter.value))) {
        context.addIssue({ code: 'custom', path: ['value'], message: texts.numberInvalid });
      }
      if (type?.toLowerCase() === 'boolean' && !['true', 'false'].includes(filter.value)) {
        context.addIssue({ code: 'custom', path: ['value'], message: texts.valueRequired });
      }
      if (filter.operator === 'between') {
        if (!filter.secondValue?.trim() || !Number.isFinite(Number(filter.secondValue))) {
          context.addIssue({ code: 'custom', path: ['secondValue'], message: texts.numberInvalid });
        } else if (Number(filter.value) > Number(filter.secondValue)) {
          context.addIssue({ code: 'custom', path: ['secondValue'], message: texts.rangeInvalid });
        }
      }
    });
}

export function validateReportFilter(filter: ReportFilterState, type?: string) {
  const result = buildReportFilterSchema(type).safeParse(filter);
  const fieldErrors: Record<string, string> = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] === 'values' ? 'value' : String(issue.path[0]);
      fieldErrors[field] ??= issue.message;
    }
  }
  return { success: result.success, fieldErrors };
}

export function buildReportRankingSchema() {
  const texts = getLocaleTexts().pages.clientReports.filterValidation;
  return z
    .object({
      mode: z.enum(['none', 'top', 'bottom']),
      key: z.string(),
      count: z.number().catch(NaN),
    })
    .superRefine((ranking, context) => {
      if (ranking.mode === 'none') return;
      if (!ranking.key.trim()) {
        context.addIssue({ code: 'custom', path: ['key'], message: texts.fieldRequired });
      }
      if (!Number.isInteger(ranking.count) || ranking.count < 1) {
        context.addIssue({ code: 'custom', path: ['count'], message: texts.countInvalid });
      }
    })
    .transform((ranking) => (ranking.mode === 'none' ? { ...DEFAULT_REPORT_RANKING } : ranking));
}

export function validateReportVisibleColumns(hiddenKeys: string[], columns: { key: string }[]) {
  return z
    .array(z.string())
    .refine(
      (keys) => !columns.length || columns.some((column) => !keys.includes(column.key)),
      getLocaleTexts().pages.clientReports.filterValidation.columnsRequired
    )
    .safeParse(hiddenKeys);
}

export const normalizeReportViewConfiguration = (filters: Record<string, unknown>) => {
  const configuration = normalizeSharedConfiguration(filters);
  return {
    ...configuration,
    filterBy: configuration.filterBy.map((filter) => ({ ...filter, key: filter.key.trim() })),
  };
};

export type ClientReportValidationResult = {
  success: boolean;
  fieldErrors: Record<string, string | null>;
};

export function buildClientReportValidator() {
  const texts = getLocaleTexts().pages.clientReports.validation;
  const schema = z
    .object({
      sourceId: z.string().min(1, texts.sourceRequired),
      reportKey: z.string().min(1, texts.reportRequired),
      startDate: z.string().min(1, texts.startDateRequired),
      endDate: z.string().min(1, texts.endDateRequired),
    })
    .superRefine((value, context) => {
      if (value.startDate > value.endDate) {
        context.addIssue({
          code: 'custom',
          path: [],
          message: texts.dateRangeInvalid,
        });
      }
    });

  return {
    validate(values: {
      sourceId: string;
      reportKey: string;
      startDate: string;
      endDate: string;
    }): ClientReportValidationResult {
      const result = schema.safeParse(values);
      if (result.success) return { success: true, fieldErrors: {} };

      const fieldErrors: Record<string, string | null> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      return { success: false, fieldErrors };
    },
  };
}

export function validateReportDateRange(startDateInput: string, endDateInput: string) {
  const texts = getLocaleTexts().pages.clientReports;
  const date = z
    .string()
    .refine((value) => isValidDisplayDateRange(value, value), texts.filterValidation.dateInvalid);
  const result = z
    .object({ startDateInput: date, endDateInput: date })
    .superRefine((range, context) => {
      if (
        isValidDisplayDateRange(range.startDateInput, range.startDateInput) &&
        isValidDisplayDateRange(range.endDateInput, range.endDateInput) &&
        !isValidDisplayDateRange(range.startDateInput, range.endDateInput)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['endDateInput'],
          message: texts.validation.dateRangeInvalid,
        });
      }
    })
    .safeParse({ startDateInput, endDateInput });
  return {
    success: result.success,
    fieldErrors: result.success
      ? {}
      : Object.fromEntries(
          result.error.issues.map((issue) => [String(issue.path[0]), issue.message])
        ),
  };
}
