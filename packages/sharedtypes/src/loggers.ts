export const LOG_CATEGORIES = [
  'parameters',
  'data_sources',
  'companies',
  'users',
  'roles',
  'reports',
  'data',
  'advanced_activity',
  'activity_records',
] as const;

export type LogCategory = (typeof LOG_CATEGORIES)[number];
export const LOG_CATEGORY_PERMISSION = {
  parameters: 'read_parameters',
  data_sources: 'read_data_sources',
  companies: 'read_companies',
  users: 'read_users',
  roles: 'read_roles',
  reports: 'read_reports',
  data: 'read_data',
  advanced_activity: 'read_advanced_activity',
  activity_records: 'read_activity_records',
} as const satisfies Record<LogCategory, string>;

/** Canonical report filter/configuration keys that may appear in activity logs. */
export const AUDITABLE_REPORT_FILTER_KEYS = [
  'startDate',
  'endDate',
  'datePreset',
  'customPeriodActive',
  'currency',
  'search',
  'groupBy',
  'filterBy',
  'pivotBy',
  'pivotAggregation',
  'pivotRowMode',
  'comparison',
  'comparisonYears',
  'activeComparisonYear',
  'showAllComparisonYears',
  'enabled',
  'years',
  'offsetYears',
  'ranking',
  'mode',
  'key',
  'direction',
  'count',
  'hiddenColumnKeys',
  'visibleColumns',
  'rowVisibility',
  'sortBy',
  'sortDirection',
  'salesCustomerMode',
  'customerTreeDepth',
  'numberFormat',
  'amountScale',
] as const;

export type AuditableReportFilterKey = (typeof AUDITABLE_REPORT_FILTER_KEYS)[number];

/** Canonical action keys emitted by current activity producers. */
export const LOG_ACTION_CODES = [
  'auth.login.failed',
  'auth.login.succeeded',
  'auth.logout',
  'auth.password.changed',
  'auth.password.reset',
  'authorization.policy.updated',
  'company_role.created',
  'company_role.updated',
  'company_role.deleted',
  'company.created',
  'company.updated',
  'company.deleted',
  'company_business.created',
  'company_business.deleted',
  'company_required_parameters.updated',
  'company_advanced_settings.updated',
  'company_membership.assign',
  'company_membership.change',
  'company_membership.revoke',
  'company_membership.restored',
  'data_record.read',
  'data_record.detail_viewed',
  'data_record.updated',
  'data_record.exported',
  'data_record.imported',
  'data_source.created',
  'data_source.configuration.updated',
  'data_source.deleted',
  'data_source.tables.created',
  'data_source.tables.updated',
  'data_source.tables.deleted',
  'data_source.tables.upserted',
  'data_source.sync.completed',
  'data_source.sync.partially_completed',
  'data_source.sync.failed',
  'logs.retention.updated',
  'managed_user.created',
  'managed_user.updated',
  'managed_user.deleted',
  'managed_user.invited',
  'managed_user.invitation.accepted',
  'managed_user.invitation.revoked',
  'managed_user.email.verified',
  'report.export.completed',
  'report.export.failed',
  'report.query.executed',
  'report_template.created',
  'report_template.updated',
  'report_template.deleted',
  'report_snapshot.created',
  'report_snapshot.completed',
  'report_snapshot.failed',
  'report_snapshot.downloaded',
  'report_snapshot.previewed',
  'report_snapshot.emailed',
  'report_snapshot.deleted',
  'virtual_parameter.created',
  'virtual_parameter.updated',
  'virtual_parameter.category_renamed',
  'virtual_parameter.deleted',
] as const;

export type LogActionCode = (typeof LOG_ACTION_CODES)[number];

export type LogResult = 'success' | 'denied' | 'failure' | 'conflict';
export type LogActor = { type: 'user'; id?: string; name?: string } | { type: 'system' };

export interface LogEntityReference {
  type: string;
  id?: string;
  label?: string;
  isGenericLabel?: boolean;
}

export interface LogResourceContext {
  dataSource?: LogEntityReference;
  table?: string;
  report?: LogEntityReference;
}

export interface LogListQuery {
  companyId: string;
  category?: LogCategory;
  actionCode?: string;
  /** Searches indexed, non-sensitive event summary metadata before pagination. */
  search?: string;
  page?: number;
  pageSize?: number;
  from?: string;
  to?: string;
}

export interface LogListItem {
  id: string;
  companyId: string;
  occurredAt: string;
  category: LogCategory;
  actionCode: string;
  result: LogResult;
  actor: LogActor;
  entity?: LogEntityReference;
  context?: LogResourceContext;
  relatedEventId?: string;
  changeCount?: number;
  /** True when a permitted detail view has additional data available to show. */
  hasDetails?: boolean;
  hasTraces?: boolean;
  summary?: string;
}

export interface LogListResponse {
  items: LogListItem[];
  /** Authorized details for the loaded page, keyed by event id. Bulk events include only their first change page. */
  details?: Record<string, LogDetailResponse>;
  page: number;
  pageSize: number;
  total: number;
  categories: LogCategory[];
}

export interface LogChange {
  id: string;
  entity?: LogEntityReference;
  field: string;
  /** Field outcome for imports; absence on legacy and ordinary changes means changed. */
  outcome?: 'changed' | 'rejected';
  /** Field or parameter label, localized generic when protected; `field` is the stable storage key. */
  label?: string;
  /** Omitted means unavailable; `null` is a recorded value. */
  before?: unknown;
  /** Omitted means unavailable; `null` is a recorded value. */
  after?: unknown;
}

export interface LogChangeRow {
  /** Opaque row key for rendering; it is not the business resource ID. */
  id: string;
  entity?: LogEntityReference;
  changes: LogChange[];
}

/** Current, authorized values reconstructed from a viewed-row reference, not a historical snapshot. */
export interface LogViewedRow {
  fields: Array<{ label: string; value: unknown }>;
}

export interface LogSummary {
  changeCount: number;
  fields: string[];
}

export type LogDetailStatus = 'available' | 'purged' | 'not_applicable';

export interface LogDetailResponse {
  item: LogListItem;
  detailStatus: LogDetailStatus;
  summary?: LogSummary;
  context?: LogResourceContext;
  changes?: LogChange[];
  changeRows?: LogChangeRow[];
  changeColumns?: string[];
  changesPage?: Pick<LogChangePage, 'page' | 'pageSize' | 'total'>;
  /** Row-grouped, paginated detail shape; Excel imports use it even when one row changed. */
  bulk?: boolean;
  traces?: string[];
  capabilities: {
    readChanges: boolean;
    readTraces: boolean;
    restore: boolean;
  };
}

export interface LogChangePage {
  items: LogChangeRow[];
  /** Projected field labels present across the event; protected labels use the localized generic. */
  columns: string[];
  page: number;
  pageSize: number;
  /** Number of affected rows, not individual field deltas. */
  total: number;
}

export interface LogRetentionSettings {
  companyId: string;
  detailDays: number;
  eventMonths: number;
  revision: number;
}

export interface LogRetentionUpdate {
  companyId: string;
  detailDays: number;
  eventMonths: number;
  expectedRevision: number;
}

export type LogRestoreMode = 'single' | 'allOrNothing' | 'partial';

export interface LogRestorePreview {
  previewId: string;
  eventId: string;
  companyId: string;
  expiresAt: string;
  modeOptions: LogRestoreMode[];
  eligibleCount: number;
  conflictCount: number;
  rows: Array<{
    changeId: string;
    entity?: LogEntityReference;
    field: string;
    status: 'eligible' | 'conflict' | 'not_restorable';
  }>;
}

export interface LogRestoreRequest {
  previewId: string;
  mode: LogRestoreMode;
}

export interface LogRestoreResult {
  eventId: string;
  newEventId?: string;
  mode: LogRestoreMode;
  appliedCount: number;
  skippedCount: number;
  rows: Array<{
    changeId: string;
    status: 'applied' | 'conflict' | 'not_restorable' | 'not_applied';
    code?: string;
  }>;
}
