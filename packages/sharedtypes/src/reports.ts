export const CLIENT_REPORT_SOURCE_TABLE = "Items";

/** Indica si un tipo puede usarse como dimension de agrupacion, no como medida. */
export function isPivotableParameterType(type: string): boolean {
  return ![
    "number",
    "numeric",
    "numeric_continuous",
    "numeric_discrete",
    "decimal",
    "integer",
    "boolean",
    "date",
  ].includes(type.toLowerCase());
}

/** Reconoce medidas numericas, incluidos los tipos numeric_discrete y numeric_continuous. */
export const isNumericParameterType = (type: string): boolean => {
  const normalized = type.toLowerCase();
  return normalized.includes("numeric") || ["number", "decimal", "integer"].includes(normalized);
};

/** Etiquetas localizadas de un reporte; las claves conservan los identificadores canonicos. */
export interface ReportAliasDefinition {
  name?: string;
  columns?: Record<string, string>;
  columnDescriptions?: Record<string, string>;
  formulaOperands?: Record<string, string>;
  aggregateColumns?: string[];
  parameters?: Record<string, string>;
}

export interface ReportColumnDefinition {
  key: string;
  label: string;
  /** Explicación localizada de la medida; no participa en el cálculo. */
  description?: string;
  type?: string;
  format?: "currency" | "number" | "percent";
  defaultVisible?: boolean;
  logicalExpression?: string;
  dependsOn?: string[];
  pivotable?: boolean;
}

/** Public report date format. Runtime validation must also verify calendar dates and ordering. */
export const REPORT_DATE_FORMAT = "DD-MM-YYYY";
/** Matches the public report date shape; it does not validate whether a date exists. */
export const REPORT_DATE_REGEX = /^\d{2}-\d{2}-\d{4}$/;

export interface ReportFilterDefinition {
  key: string;
  type: "date" | "text" | "number" | "boolean";
  required: boolean;
}

export interface ReportViewFeatures {
  totals?: boolean;
  pivot?: boolean;
  ranking?: boolean;
}

declare module "@ikxvxn/databi-sharedtypes-base" {
  interface ReportDefinition {
    viewFeatures?: ReportViewFeatures;
  }
}

export interface ReportParameterDefinition {
  key: string;
  name: string;
  type: string;
  tableName: string;
  pivotable?: boolean;
}

export enum ReportFilterOperatorEnum {
  isEmpty = "isEmpty",
  isNotEmpty = "isNotEmpty",
  equals = "equals",
  notEquals = "notEquals",
  greaterThan = "greaterThan",
  greaterThanOrEqual = "greaterThanOrEqual",
  lessThan = "lessThan",
  lessThanOrEqual = "lessThanOrEqual",
  between = "between",
  contains = "contains",
  notContains = "notContains",
  startsWith = "startsWith",
  endsWith = "endsWith",
  caseSensitiveEquals = "caseSensitiveEquals",
}

const reportFilterOperatorValues = Object.values(ReportFilterOperatorEnum);

export const reportNumericFilterOperators = [
  ReportFilterOperatorEnum.equals,
  ReportFilterOperatorEnum.notEquals,
  ReportFilterOperatorEnum.greaterThan,
  ReportFilterOperatorEnum.greaterThanOrEqual,
  ReportFilterOperatorEnum.lessThan,
  ReportFilterOperatorEnum.lessThanOrEqual,
  ReportFilterOperatorEnum.between,
] as const;

export const reportTextFilterOperators = [
  ReportFilterOperatorEnum.equals,
  ReportFilterOperatorEnum.notEquals,
  ReportFilterOperatorEnum.contains,
  ReportFilterOperatorEnum.notContains,
  ReportFilterOperatorEnum.startsWith,
  ReportFilterOperatorEnum.endsWith,
  ReportFilterOperatorEnum.caseSensitiveEquals,
] as const;

export type ReportFilterOperator = `${ReportFilterOperatorEnum}`;

export interface ReportFilterState {
  key: string;
  operator: ReportFilterOperator;
  value: string;
  values?: string[];
  secondValue?: string;
}

export const isReportOptionFilter = (type: string) =>
  ["category", "geolocation", "boolean"].includes(type.toLowerCase());

export const supportsReportFilterValues = (operator: ReportFilterOperator) =>
  operator === "equals" || operator === "notEquals";

export const getReportConditionValues = (filter: ReportFilterState) =>
  filter.values ?? (filter.value.trim() ? [filter.value] : []);

export const normalizeReportOptionValue = (value: unknown): string =>
  String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-CR");

export function getReportRowValue(row: Record<string, unknown>, key: string): unknown {
  if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
  return key.split(".").reduce<unknown>((value, part) => {
    if (!value || typeof value !== "object" || !Object.prototype.hasOwnProperty.call(value, part)) {
      return undefined;
    }
    return (value as Record<string, unknown>)[part];
  }, row);
}

export const createReportOptionMatcher = (operator: "equals" | "notEquals", values: string[]) => {
  const selected = new Set(values.map(normalizeReportOptionValue));
  return (value: unknown) => !selected.size ||
    (selected.has(normalizeReportOptionValue(value)) === (operator === "equals"));
};

export interface ReportOptionFilter {
  key: string;
  operator: "equals" | "notEquals";
  values: string[];
}

export interface ReportSortState {
  key: string;
  direction: "asc" | "desc";
}

export enum ReportPivotAggregationEnum {
  sum = "sum",
  count = "count",
  exists = "exists",
  average = "average",
  min = "min",
  max = "max",
}

export type ReportPivotAggregation = `${ReportPivotAggregationEnum}`;

export interface ReportPivotFilterValue {
  key: string;
  aggregation: ReportPivotAggregation;
  rowMode: "detail" | "columnTotals";
}

export const getReportFilterOperators = (type: string): readonly ReportFilterOperator[] => {
  const operators = isNumericParameterType(type)
    ? reportNumericFilterOperators
    : type.toLowerCase() === "boolean"
      ? [ReportFilterOperatorEnum.equals, ReportFilterOperatorEnum.notEquals]
      : reportTextFilterOperators;
  return [...operators, ReportFilterOperatorEnum.isEmpty, ReportFilterOperatorEnum.isNotEmpty];
};

export const isValidReportFilter = (filter: ReportFilterState, type?: string): boolean => {
  if (!filter.key.trim()) return false;
  if (filter.values !== undefined) {
    return supportsReportFilterValues(filter.operator) &&
      (!type || isReportOptionFilter(type)) &&
      filter.values.every(value => typeof value === "string" && Boolean(value.trim()) &&
        (type?.toLowerCase() !== "boolean" || value === "true" || value === "false"));
  }
  if (
    filter.operator === ReportFilterOperatorEnum.isEmpty ||
    filter.operator === ReportFilterOperatorEnum.isNotEmpty
  )
    return true;
  if (!filter.value.trim()) return false;
  const operators: readonly ReportFilterOperator[] = type
    ? getReportFilterOperators(type)
    : reportFilterOperatorValues;
  if (!operators.includes(filter.operator)) return false;
  const numeric = type
    ? isNumericParameterType(type)
    : reportNumericFilterOperators
        .filter(
          (operator) =>
            operator !== ReportFilterOperatorEnum.equals &&
            operator !== ReportFilterOperatorEnum.notEquals
        )
        .some((operator) => operator === filter.operator);
  if (numeric && !Number.isFinite(Number(filter.value))) return false;
  if (type?.toLowerCase() === "boolean" && !["true", "false"].includes(filter.value)) return false;
  if (filter.operator !== ReportFilterOperatorEnum.between) return true;
  return (
    Boolean(filter.secondValue?.trim()) &&
    Number.isFinite(Number(filter.secondValue)) &&
    Number(filter.value) <= Number(filter.secondValue)
  );
};

export const getReportActiveGroups = (
  groups: ReportSortState[],
  pivot: ReportPivotFilterValue
): ReportSortState[] => {
  if (pivot.key && pivot.rowMode === "columnTotals") return [];
  return groups.filter((group) => group.key !== pivot.key);
};

export interface ReportRanking {
  mode: "none" | "top" | "bottom";
  key: string;
  count: number;
}

export type ReportRowVisibility = "all" | "totals" | "subtotals";

export interface ReportViewConfiguration {
  groupBy: ReportSortState[];
  filterBy: ReportFilterState[];
  pivotBy: string;
  pivotAggregation: `${ReportPivotAggregationEnum.sum}`;
  pivotRowMode: ReportPivotFilterValue["rowMode"];
  comparisonYears: number[];
  ranking: ReportRanking;
  hiddenColumnKeys: string[];
  rowVisibility: ReportRowVisibility;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const normalizeReportViewConfiguration = (
  filters: Record<string, unknown>
): ReportViewConfiguration => {
  const pivotBy = typeof filters.pivotBy === "string" ? filters.pivotBy : "";
  const pivotRowMode = filters.pivotRowMode === "columnTotals" ? "columnTotals" : "detail";
  const groupBy: ReportSortState[] = [];
  const groupKeys = new Set<string>();
  if (Array.isArray(filters.groupBy)) {
    for (const group of filters.groupBy) {
      if (
        !isRecord(group) ||
        typeof group.key !== "string" ||
        !group.key.trim() ||
        (group.direction !== "asc" && group.direction !== "desc") ||
        groupKeys.has(group.key)
      )
        continue;
      groupBy.push({ key: group.key, direction: group.direction });
      groupKeys.add(group.key);
    }
  }
  const filterBy: ReportFilterState[] = [];
  if (Array.isArray(filters.filterBy)) {
    for (const filter of filters.filterBy) {
      if (
        !isRecord(filter) ||
        typeof filter.key !== "string" ||
        typeof filter.operator !== "string" ||
        (typeof filter.value !== "string" && filter.values === undefined) ||
        (filter.secondValue !== undefined && typeof filter.secondValue !== "string")
      )
        continue;
      const operator = reportFilterOperatorValues.find(
        (candidate) => candidate === filter.operator
      );
      if (!operator) continue;
      const values = filter.values;
      if (values !== undefined && (!Array.isArray(values) ||
        !values.every((value): value is string => typeof value === "string" && Boolean(value.trim())))) continue;
      const condition: ReportFilterState = {
        key: filter.key,
        operator,
        value: typeof filter.value === "string" ? filter.value : "",
        ...(values !== undefined ? { values: [...new Set(values)] } : {}),
        ...(typeof filter.secondValue === "string" ? { secondValue: filter.secondValue } : {}),
      };
      if (isValidReportFilter(condition)) filterBy.push(condition);
    }
  }
  const years =
    isRecord(filters.comparison) && Array.isArray(filters.comparison.years)
      ? filters.comparison.years
      : [];
  const comparisonYears = [
    ...new Set(
      years.filter(
        (year): year is number =>
          typeof year === "number" && Number.isInteger(year) && year >= 1900 && year <= 2200
      )
    ),
  ];
  const rankingValue = filters.ranking;
  const ranking: ReportRanking =
    isRecord(rankingValue) &&
    (rankingValue.mode === "top" || rankingValue.mode === "bottom") &&
    typeof rankingValue.key === "string" &&
    Boolean(rankingValue.key.trim()) &&
    typeof rankingValue.count === "number" &&
    Number.isInteger(rankingValue.count) &&
    rankingValue.count > 0
      ? { mode: rankingValue.mode, key: rankingValue.key, count: rankingValue.count }
      : { mode: "none", key: "", count: 10 };
  const hiddenColumnKeys = Array.isArray(filters.hiddenColumnKeys)
    ? [
        ...new Set(
          filters.hiddenColumnKeys.filter(
            (key): key is string => typeof key === "string" && Boolean(key.trim())
          )
        ),
      ]
    : [];
  const rowVisibility =
    filters.rowVisibility === "totals" || filters.rowVisibility === "subtotals"
      ? filters.rowVisibility
      : "all";
  return {
    ranking,
    hiddenColumnKeys,
    rowVisibility,
    groupBy: comparisonYears.length
      ? []
      : getReportActiveGroups(groupBy, {
          key: pivotBy,
          aggregation: ReportPivotAggregationEnum.sum,
          rowMode: pivotRowMode,
        }),
    filterBy,
    pivotBy: comparisonYears.length ? "" : pivotBy,
    pivotAggregation: ReportPivotAggregationEnum.sum,
    pivotRowMode,
    comparisonYears,
  };
};

export interface ReportDefinition {
  key: string;
  name: string;
  endpoint: string;
  requiredSourceTable?: string;
  requiredSourceTables?: string[];
  filters: ReportFilterDefinition[];
  parameterTables?: string[];
  parameters?: ReportParameterDefinition[];
  columns?: ReportColumnDefinition[];
  viewFeatures?: ReportViewFeatures;
}

export interface ClientReportsResponse {
  reports: ReportDefinition[];
}

/** Report dates must always use DD-MM-YYYY, for example 12-03-2026. */
export interface ReportFilters {
  startDate: string;
  endDate: string;
}

/** @deprecated Use ReportFilters instead. */
export type InvoiceReportQuery = ReportFilters;

export interface InvoiceReportRequest {
  externalDbId: string;
  filters: ReportFilters;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
}

export interface InvoiceReportRow {
  customerName: string;
  group?: string;
  subtotal: number;
  iva: number;
  total: number;
}

export interface InvoiceReportResponse {
  report: "invoices";
  data: InvoiceReportRow[];
  filters: ReportFilters;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
}

export type ReportErrorCode =
  | "REPORT_INVALID_REQUEST"
  | "REPORT_UNAUTHORIZED"
  | "REPORT_FORBIDDEN"
  | "REPORT_NOT_FOUND"
  | "REPORT_EXECUTION_ERROR";

export interface ReportErrorResponse {
  error: string;
  code: ReportErrorCode;
}

/** Claves estables de columnas; las etiquetas visibles pertenecen a los locales. */
export const reportColumnKeys = {
  date: "date",
  number: "number",
  customer: "customer",
  customerName: "customerName",
  subtotal: "subtotal",
  tax: "iva",
  total: "total",
  currency: "currency",
  netSales: "netSales",
} as const;

export const billingReportKeys = {
  invoices: "invoices",
  billing: "total-billing",
  sales: "sales",
} as const;

export type DatedReportFilters = ReportFilters & Record<string, unknown>;

export type SalesCustomerMode = "customerCurrency" | "consolidated";

export interface SalesReportFilters extends DatedReportFilters {
  salesCustomerMode?: SalesCustomerMode;
}

export interface SalesReportRow {
  customerName: string;
  netSales: number | null;
  currency: string;
}

export interface TotalBillingReportRow {
  date: Date;
  number: string;
  customer: string;
  subtotal: number;
  iva: number;
  total: number;
  currency: string;
}

export interface ReportComparisonRequest {
  enabled: boolean;
  offsetYears?: number;
  years?: number[];
}

export interface ReportComparisonPeriod {
  key: string;
  startDate: string;
  endDate: string;
}

export interface ReportComparisonResult {
  periods: { current: ReportComparisonPeriod; previous: ReportComparisonPeriod };
  data: Record<string, unknown>[];
}

export type ReportComparisonResponse = ReportComparisonResult;

export interface ReportSummary {
  label: string;
  values: Record<string, number>;
  valuesByCurrency?: Record<string, Record<string, number>>;
  homeCurrency?: ReportHomeCurrencyValues;
}

export type ReportHomeCurrencyReason = "missing-data" | "invalid-data" | "unsupported";

/** Importes ya valorados por el proveedor; los decimales se transportan como texto canónico. */
export interface ReportHomeCurrencyValues {
  currency: string;
  /** null: ningun importe recuperable; "0": suma conocida, aunque pueda ser parcial. */
  values: Record<string, string | null>;
  /** Con valor no nulo, indica una suma parcial que excluye importes no recuperables. */
  reasons?: Record<string, ReportHomeCurrencyReason>;
}

export interface ReportHomeCurrencyRow {
  rowType?: string;
  _homeCurrency?: ReportHomeCurrencyValues;
}

const canonicalDecimalPattern = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?$/;
const maxDecimalLength = 128;
const maxDecimalScale = 30;
const syntheticHomeCurrencyRowTypes = new Set(["subtotal", "summary", "comparison-total"]);
const homeCurrencyReasonPriority: Record<ReportHomeCurrencyReason, number> = {
  "missing-data": 1,
  unsupported: 2,
  "invalid-data": 3,
};

function parseCanonicalDecimal(value: string) {
  if (value.length > maxDecimalLength) return null;
  const match = canonicalDecimalPattern.exec(value);
  if (!match || match[0] !== value) return null;
  const fraction = match[3] ?? "";
  if (fraction.length > maxDecimalScale) return null;
  const coefficient = BigInt(`${match[1]}${match[2]}${fraction}`);
  return { coefficient, scale: fraction.length };
}

function canonicalizeDecimal(coefficient: bigint, scale: number) {
  if (coefficient === 0n) return "0";
  const negative = coefficient < 0n;
  let digits = (negative ? -coefficient : coefficient).toString();
  if (scale > 0) {
    digits = digits.padStart(scale + 1, "0");
    const point = digits.length - scale;
    digits = `${digits.slice(0, point)}.${digits.slice(point)}`
      .replace(/0+$/, "")
      .replace(/\.$/, "");
  }
  const value = negative ? `-${digits}` : digits;
  return value.length > maxDecimalLength ? null : value;
}

/**
 * Suma cada medida de `_homeCurrency` con importes ya expresados en la misma moneda;
 * no convierte monedas ni estima los datos ausentes. Usa BigInt y una escala decimal
 * compartida para evitar errores de precisión al sumar.
 *
 * Conserva los importes válidos aunque otras filas tengan datos faltantes o inválidos.
 * Por ejemplo, "10" y null producen "10" con el motivo "missing-data": es una suma
 * parcial, no un total completo. Los motivos se conservan al reagrupar estos resultados.
 * Un cero conocido se devuelve como "0"; sin importes válidos, el valor es null.
 * También devuelve null si el total supera el límite de representación admitido.
 *
 * Omite subtotales y otras filas sintéticas para no contar los importes dos veces.
 * Devuelve undefined si no quedan metadatos monetarios que procesar.
 */
export function sumReportHomeCurrencyRows(
  rows: readonly ReportHomeCurrencyRow[]
): ReportHomeCurrencyValues | undefined {
  const metadataRows = rows
    .filter((row) => !syntheticHomeCurrencyRowTypes.has(row.rowType ?? ""))
    .map((row) => row._homeCurrency)
    .filter((metadata): metadata is ReportHomeCurrencyValues => Boolean(metadata));
  if (metadataRows.length === 0) return undefined;

  const currency = metadataRows[0].currency;
  const currenciesMatch =
    typeof currency === "string" &&
    currency.trim().length > 0 &&
    metadataRows.every((metadata) => metadata.currency === currency);
  const keys = new Set(
    metadataRows.flatMap((metadata) =>
      isRecord(metadata.values) ? Object.keys(metadata.values) : []
    )
  );
  const values = new Map<string, string | null>();
  const reasons = new Map<string, ReportHomeCurrencyReason>();

  for (const key of keys) {
    // Sin una moneda común válida no se pueden sumar los importes de esta medida.
    if (!currenciesMatch) {
      values.set(key, null);
      reasons.set(key, "unsupported");
      continue;
    }

    let scale = 0;
    let total = 0n;
    let failureReason: ReportHomeCurrencyReason | undefined;
    // Distingue una suma conocida de cero de la ausencia de importes recuperables.
    let hasValue = false;
    /**
     * Registra una incidencia sin lanzar errores ni detener la suma de esta medida.
     * Conserva el motivo de mayor prioridad: invalid-data > unsupported > missing-data.
     * Los motivos desconocidos se consideran invalid-data para no ocultar datos inválidos.
     */
    const fail = (reason: unknown) => {
      const validReason =
        reason === "missing-data" || reason === "unsupported" || reason === "invalid-data"
          ? reason
          : "invalid-data";
      if (
        !failureReason ||
        homeCurrencyReasonPriority[validReason] > homeCurrencyReasonPriority[failureReason]
      ) {
        failureReason = validReason;
      }
    };

    for (const metadata of metadataRows) {
      if (!isRecord(metadata.values)) {
        // Descarta este mapa mal formado, pero permite recuperar las demás filas.
        fail("invalid-data");
        continue;
      }
      // Una clave ausente no aporta datos; una clave con null declara un importe no disponible.
      if (!Object.hasOwn(metadata.values, key)) continue;
      const value = metadata.values[key];
      const hasReason = metadata.reasons && Object.hasOwn(metadata.reasons, key);
      const reason = hasReason ? metadata.reasons?.[key] : undefined;
      // Un importe válido puede venir de una suma parcial previa: conserva su advertencia.
      if (hasReason) fail(reason);
      if (value === null) {
        if (reason === undefined) fail("missing-data");
        continue;
      }
      const parsed = typeof value === "string" ? parseCanonicalDecimal(value) : null;
      if (!parsed) {
        fail("invalid-data");
        continue;
      }
      hasValue = true;
      // Iguala los decimales antes de sumar: "1.2" y "0.03" se suman como 120 y 3, a escala 2.
      if (parsed.scale > scale) {
        total *= 10n ** BigInt(parsed.scale - scale);
        scale = parsed.scale;
      }
      total += parsed.coefficient * 10n ** BigInt(scale - parsed.scale);
    }

    // Conserva la suma recuperable aunque haya incidencias; no sustituye los datos ausentes por cero.
    const value = hasValue ? canonicalizeDecimal(total, scale) : null;
    values.set(key, value);
    // Un total fuera del límite es inválido; una suma parcial válida mantiene su motivo original.
    if (hasValue && value === null) reasons.set(key, "invalid-data");
    else if (failureReason || value === null) reasons.set(key, failureReason ?? "missing-data");
  }

  return {
    currency: typeof currency === "string" ? currency : "",
    values: Object.fromEntries(values),
    ...(reasons.size ? { reasons: Object.fromEntries(reasons) } : {}),
  };
}

export interface ReportPagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

/** Resultado independiente del transporte; conserva monedas y comparaciones por periodo. */
export interface ReportExecutionResult<TRow = unknown, TSummary = unknown> {
  report: string;
  filters: Record<string, unknown>;
  data: TRow[];
  summary?: TSummary;
  pagination?: ReportPagination;
  comparison?: ReportComparisonResult;
  comparisons?: Array<{ year: number; result: ReportComparisonResult }>;
  comparisonOptions?: { currentYear: number; availableYears: number[] };
}

export interface ReportExecutionResponse extends Omit<
  ReportExecutionResult<Record<string, unknown>, ReportSummary>,
  "report" | "filters"
> {
  [key: string]: unknown;
}

/** Consulta publica compartida por el visor, ejecucion y exportacion. */
export interface ReportRequest {
  externalDbId: string;
  filters: Record<string, unknown> & { optionFilters?: ReportOptionFilter[] };
  currency?: string;
  comparison?: ReportComparisonRequest;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
  search?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface CreateReportTemplatePayload {
  name: string;
  module: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
}

export interface ReportTemplate extends CreateReportTemplatePayload {
  id: string;
  companyId: string;
  createdAt: string;
  updatedAt: string;
}

export type ReportSnapshotFormat = "xlsx" | "pdf";
export type ReportSnapshotStatus = "pending" | "completed" | "failed";
export interface ReportSnapshotExportSection {
  title: string;
  columns: Array<{ key: string; label: string; format?: "currency" | "number" | "percent" }>;
  rows: Record<string, unknown>[];
  kind?: "table" | "comparison";
}

/** Metadata serializada de un archivo generado, sin dependencias de almacenamiento. */
export interface ReportSnapshot {
  id: string;
  templateId?: string;
  companyId: string;
  requestedBy: string;
  reportKey: string;
  externalDbId: string;
  reportName: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
  format: ReportSnapshotFormat;
  status: ReportSnapshotStatus;
  fileName?: string;
  fileSize?: number;
  generatedAt?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReportSnapshotPayload {
  format: ReportSnapshotFormat;
  templateId?: string;
  reportKey?: string;
  externalDbId?: string;
  reportName?: string;
  filters?: Record<string, unknown>;
  visibleColumns?: string[];
  rows?: Record<string, unknown>[];
  columns?: ReportSnapshotExportSection["columns"];
  sections?: ReportSnapshotExportSection[];
}
