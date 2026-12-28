import { Building2, Database, FileText, NotepadText, ScrollText, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AuthorizationAction, AuthorizationResource, LogCategory, LogChange, LogEntityReference, LogListItem, LogResourceContext } from '@ikxvxn/databi-sharedtypes';
import {
  CONSOLIDATED_CUSTOMER_PARAM,
  LOG_ACTION_CODES,
  LOG_CATEGORIES,
  AutomaticSyncModeEnum,
  DataSourceStatusEnum,
  SyncModeEnum,
  TypeOfOriginEnum,
  VirtualParameterStatusEnum,
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
  getTableAliasesForOrigin,
} from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from '@/config/visibleSchema';
import { currentLang, type getLocaleTexts } from '@/i18n';
import { getParameterPresentation } from '@/i18n/sourceAliases';

type ActivityLocale = ReturnType<typeof getLocaleTexts>;

const MUTATION_CATEGORIES = new Set<LogCategory>(['parameters', 'data_sources', 'companies', 'roles']);

function getActionCategory(actionCode: string): LogCategory | undefined {
  if (actionCode.startsWith('virtual_parameter.') || actionCode.startsWith('company_required_parameters.')) return 'parameters';
  if (actionCode.startsWith('data_source.')) return 'data_sources';
  if (actionCode.startsWith('company.') || actionCode.startsWith('company_business.') ||
    actionCode.startsWith('company_advanced_settings.')) return 'companies';
  if (actionCode.startsWith('managed_user.') || actionCode.startsWith('company_membership.') || actionCode.startsWith('auth.')) return 'users';
  if (actionCode.startsWith('authorization.policy.') || actionCode.startsWith('company_role.')) return 'roles';
  if (actionCode.startsWith('report.query.') || actionCode.startsWith('report.export.') ||
    actionCode === 'report_snapshot.previewed' || actionCode === 'report_snapshot.downloaded' ||
    actionCode === 'report_snapshot.emailed' || actionCode === 'data_record.detail_viewed') return 'advanced_activity';
  if (actionCode.startsWith('report.') || actionCode.startsWith('report_template.') || actionCode.startsWith('report_snapshot.')) return 'reports';
  if (actionCode.startsWith('data_record.')) return 'data';
  if (actionCode.startsWith('logs.retention.')) return 'activity_records';
  return undefined;
}

function getActionOperation(category: LogCategory, actionCode: string) {
  if (category === 'advanced_activity') {
    if (actionCode === 'report.query.executed') return 'query';
    if (actionCode === 'data_record.detail_viewed') return 'detail';
    if (actionCode.startsWith('report.export.')) return 'export';
    if (actionCode === 'report_snapshot.previewed') return 'preview';
    if (actionCode === 'report_snapshot.downloaded') return 'download';
  }
  if (category === 'reports') {
    if (actionCode.startsWith('report_template.created')) return 'create';
    if (actionCode.startsWith('report_template.updated')) return 'update';
    if (actionCode.startsWith('report_template.deleted') || actionCode.startsWith('report_snapshot.deleted')) return 'delete';
    if (actionCode.startsWith('report.export.')) return 'export';
    if (actionCode.startsWith('report_snapshot.created') || actionCode.startsWith('report_snapshot.completed')) return 'save';
    if (actionCode.startsWith('report_snapshot.downloaded')) return 'download';
  }
  if (category === 'data') {
    if (actionCode === 'data_record.read') return 'query';
    if (actionCode === 'data_record.updated') return 'update';
    if (actionCode === 'data_record.exported') return 'export';
    if (actionCode === 'data_record.imported') return 'load';
  }
  if (category === 'activity_records' && actionCode === 'logs.retention.updated') return 'update';
  if (category === 'roles' && actionCode === 'authorization.policy.updated') return 'update';
  if (category === 'data_sources' && actionCode.startsWith('data_source.sync.')) return 'update';
  if (MUTATION_CATEGORIES.has(category)) {
    if (actionCode.endsWith('.created')) return 'create';
    if (actionCode.endsWith('.updated') || actionCode.endsWith('.upserted') || actionCode.endsWith('.values_imported')) return 'update';
    if (actionCode.endsWith('.deleted')) return 'delete';
  }
  return undefined;
}

function getFallbackActionLabel(code: string, text: ActivityLocale['pages']['activityRecords']) {
  if (code.endsWith('.created')) return text.actionLabels.create;
  if (code.endsWith('.updated') || code.endsWith('.upserted') || code.endsWith('.values_updated') || code.endsWith('_renamed')) return text.actionLabels.update;
  if (code.endsWith('.deleted') || code.endsWith('.revoked')) return text.actionLabels.delete;
  if (code.endsWith('.exported')) return text.actionLabels.export;
  if (code.endsWith('.imported') || code.endsWith('.values_imported')) return text.actionLabels.load;
  if (code.endsWith('.downloaded')) return text.actionLabels.download;
  if (code.endsWith('.previewed')) return text.actionLabels.preview;
  if (code.endsWith('.restored')) return text.actionLabels.restore;
  if (code.endsWith('.read') || code.endsWith('.executed')) return text.actionLabels.query;
  return text.unknown;
}

export function formatActivityAction(category: LogCategory, code: string, text: ActivityLocale['pages']['activityRecords']) {
  if (
    code.startsWith('company_required_parameters.') ||
    (category === 'companies' && (
      code.startsWith('company_business.') || code.startsWith('company_advanced_settings.')
    )) ||
    (category === 'roles' && code.startsWith('company_role.'))
  ) {
    return (text.actionCodes as Record<string, string>)[code] ?? getFallbackActionLabel(code, text);
  }
  const operation = getActionOperation(category, code);
  return operation
    ? text.actionLabels[operation]
    : (text.actionCodes as Record<string, string>)[code] ?? getFallbackActionLabel(code, text);
}

export function buildActivitySearchQuery(value: string, text: ActivityLocale['pages']['activityRecords']) {
  const term = value.trim();
  const normalize = (label: string) => label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-CR');
  const normalized = normalize(term);
  if (normalized.length < 3) return term;
  const aliases = new Set<string>();
  const addMatch = (key: string, label: string) => {
    if (normalize(label).includes(normalized)) aliases.add(key);
  };
  for (const category of LOG_CATEGORIES) addMatch(category, text.categories[category]);
  for (const code of LOG_ACTION_CODES) {
    const category = getActionCategory(code);
    if (!category) continue;
    const operation = getActionOperation(category, code);
    addMatch(operation ? code.split('.').at(-1) ?? code : code, formatActivityAction(category, code, text));
  }
  for (const [key, label] of [...Object.entries(text.results), ...Object.entries(text.fieldLabels)]) addMatch(key, label);
  const query = [term, ...aliases].join(' ');
  return query.length <= 200 ? query : term;
}

export function formatActivityActor(actor: LogListItem['actor'] | undefined, text: ActivityLocale['pages']['activityRecords']) {
  return actor?.type === 'system' ? text.system : actor?.name?.trim() || text.unknown;
}

export function getActivityResource(
  category: LogCategory,
  reference: LogEntityReference | undefined,
  context: LogResourceContext | undefined,
  sourceKey: string | number | undefined,
  locale: ActivityLocale
) {
  const text = locale.pages.activityRecords;
  const entityTypes: Record<string, string> = text.entityTypes;
  const isParameter = ['virtual_parameter', 'virtual_parameter_value'].includes(reference?.type ?? '');
  const name = reference?.label && !reference.isGenericLabel ? reference.label : undefined;
  const parameterName = name && isParameter && context?.table
    ? getParameterPresentation(sourceKey, context.table, name).name : name;
  const entityLabel = reference?.type
    ? entityTypes[reference.type] ?? locale.pages.authorizationAdmin.resources[reference.type as keyof typeof locale.pages.authorizationAdmin.resources] ?? text.unknown
    : text.unknown;
  const resolvedTable = context?.table
    ? getParameterPresentation(sourceKey, context.table, '').table
    : undefined;
  const isRedactedTable = !resolvedTable || resolvedTable.toLocaleLowerCase('es-CR').includes('no disponible');
  const isDataRecord = category === 'data' || reference?.type === 'data_record';
  const dataLabel = parameterName ?? (!isRedactedTable && resolvedTable ? text.dataRecordOfTable(resolvedTable) : entityLabel);
  const report = reference?.type === 'report_template' ? undefined : context?.report;
  return {
    label: isDataRecord ? dataLabel : parameterName ?? entityLabel,
    table: resolvedTable,
    dataSource: context?.dataSource?.label,
    report: report?.label && !report.isGenericLabel ? report.label : report ? entityTypes.report : undefined,
  };
}

export function displayActivityValue(value: unknown, unknownLabel: string) {
  if (value === null || value === undefined || value === '') return '-';
  if (Array.isArray(value)) {
    if (value.length === 0) return '-';
    if (value.every(item => item === null || typeof item !== 'object')) {
      return value.map(item => (item === null || item === '' ? '-' : String(item))).join(', ');
    }
  }
  return typeof value === 'string' ? value : JSON.stringify(value) ?? unknownLabel;
}

export interface ViewedFieldItem {
  label: string;
  value: string;
  items?: string[];
  sortDirection?: 'asc' | 'desc';
}

export function buildActivityFieldLabels(
  locale: ActivityLocale,
  sourceKey?: string | number,
  tableName?: string
): Record<string, string> {
  const merged: Record<string, string> = {};

  // 1. Lowest priority: all table/parameter aliases from the source origin (or registered origins when source is unavailable)
  const origin = resolveOriginKey(sourceKey);
  const candidateOrigins =
    origin !== undefined
      ? [origin]
      : sourceKey === undefined || sourceKey === null
        ? (Object.values(TypeOfOriginEnum).filter(
            (value): value is number => typeof value === 'number'
          ))
        : [];
  for (const candidateOrigin of candidateOrigins) {
    const tables = getTableAliasesForOrigin(candidateOrigin, currentLang);
    if (!tables) continue;
    for (const entry of Object.values(tables)) {
      if (entry.fields) Object.assign(merged, entry.fields);
      if (entry.paramAliases) Object.assign(merged, entry.paramAliases);
    }
    if (tableName) {
      const target =
        Object.entries(tables).find(
          ([key]) => normalizeLookupKey(key) === normalizeLookupKey(tableName)
        )?.[1] ??
        Object.values(tables).find(
          (entry) => normalizeLookupKey(entry.alias) === normalizeLookupKey(tableName)
        );
      if (target?.fields) Object.assign(merged, target.fields);
      if (target?.paramAliases) Object.assign(merged, target.paramAliases);
    }
  }

  // 2. Report aliases (columns, parameters, filters) across all reports
  const reportAliases = locale.pages.clientReports.reportAliases;
  if (reportAliases && typeof reportAliases === 'object') {
    for (const def of Object.values(reportAliases)) {
      if (def.columns) Object.assign(merged, def.columns);
      if (def.parameters) Object.assign(merged, def.parameters);
    }
  }

  // 3. Highest priority: explicit activityRecords.fieldLabels (with clientReports.salesCustomerMode canonical)
  Object.assign(merged, locale.pages.activityRecords.fieldLabels);
  merged[CONSOLIDATED_CUSTOMER_PARAM] =
    locale.pages.dataViewer.editParams.consolidatedCustomerLabel;
  merged.salesCustomerMode = locale.pages.clientReports.salesCustomerMode;
  return merged;
}

export function resolveActivityFieldLabel(labels: Record<string, string>, key: string): string {
  if (Object.hasOwn(labels, key) && labels[key]) return labels[key];
  const normalized = normalizeLookupKey(key);
  return (
    Object.entries(labels).find(([candidate]) => normalizeLookupKey(candidate) === normalized)?.[1] ??
    key
  );
}

const resolveLabel = resolveActivityFieldLabel;

function formatObjectArrayItem(
  item: Record<string, unknown>,
  index: number,
  localize: (value: unknown, field: string) => unknown
): string | null {
  if ('key' in item && 'direction' in item) {
    const keyLabel = displayActivityValue(localize(item.key, 'key'), '-');
    const dirArrow = item.direction === 'desc' ? '↓' : '↑';
    return `${index + 1}. ${keyLabel} (${dirArrow})`;
  }
  if ('from' in item && 'to' in item) {
    return `${String(item.from)} → ${String(item.to)}`;
  }
  if ('field' in item && 'operator' in item) {
    const f = displayActivityValue(localize(item.field, 'key'), '-');
    const op = displayActivityValue(localize(item.operator, 'operator'), '-');
    const val = item.value !== undefined && item.value !== null && item.value !== ''
      ? ` ${displayActivityValue(item.value, '-')}`
      : '';
    return `${f} ${op}${val}`;
  }
  return null;
}

export function getViewedFields(
  value: unknown,
  label: string,
  labels: Record<string, string>,
  localize: (value: unknown, field: string) => unknown,
  field = '',
  omitEmpty = false
): ViewedFieldItem[] {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return omitEmpty ? [] : [{ label, value: '-' }];
    }
    if (value.every(item => item === null || typeof item !== 'object')) {
      const items = value
        .map(item => displayActivityValue(localize(item, field), '-'))
        .filter(item => item !== '-');
      if (items.length === 0) return omitEmpty ? [] : [{ label, value: '-' }];
      return [{ label, value: items.join(', '), items }];
    }
    const formattedObjects = value.map((item, index) =>
      item && typeof item === 'object'
        ? formatObjectArrayItem(item as Record<string, unknown>, index, localize)
        : null
    );
    if (formattedObjects.every((entry): entry is string => entry !== null)) {
      return [{ label, value: formattedObjects.join(', '), items: formattedObjects }];
    }
    return value.flatMap((item, index) =>
      getViewedFields(item, `${label} · ${index + 1}`, labels, localize, field, omitEmpty)
    );
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (omitEmpty && field === 'ranking' && record.mode === 'none') {
      return [];
    }
    const entries = Object.entries(record);
    if (!entries.length) return omitEmpty ? [] : [{ label, value: '-' }];
    return entries.flatMap(([key, item]) => {
      const keyLabel = resolveLabel(labels, key);
      return getViewedFields(
        item,
        label ? `${label} · ${keyLabel}` : keyLabel,
        labels,
        localize,
        key,
        omitEmpty
      );
    });
  }
  const rendered = displayActivityValue(localize(value, field), '-');
  if (omitEmpty && rendered === '-') return [];
  const sortDirection =
    (field === 'sortDirection' || field === 'direction') &&
    (value === 'asc' || value === 'desc')
      ? value
      : undefined;
  return [{ label, value: rendered, ...(sortDirection ? { sortDirection } : {}) }];
}

export type ActivityChangeOptionLabels = Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>
>;

export function localizeAuthorizationGrantChange(
  actionCode: string | undefined,
  change: LogChange,
  locale: ReturnType<typeof getLocaleTexts>
): { resourceKey: AuthorizationResource; resource: string; role: string; before?: string; after?: string } | undefined {
  if ((actionCode !== 'authorization.policy.updated' && !actionCode?.startsWith('company_role.')) || change.field !== 'grant' || change.outcome === 'rejected') return undefined;
  const { resources, actions, roles } = locale.pages.authorizationAdmin;
  const parse = (value: unknown) => {
    if (typeof value !== 'string') return undefined;
    const parts = value.split(':');
    if (parts.length !== 3 || !parts[0] || !Object.hasOwn(resources, parts[1]) || !Object.hasOwn(actions, parts[2])) return undefined;
    return {
      role: parts[0],
      resource: parts[1] as AuthorizationResource,
      action: parts[2] as AuthorizationAction,
    };
  };
  const before = change.before === undefined ? undefined : parse(change.before);
  const after = change.after === undefined ? undefined : parse(change.after);
  if ((change.before !== undefined && !before) || (change.after !== undefined && !after)) return undefined;
  const grant = before ?? after;
  if (!grant || (before && after && (before.role !== after.role || before.resource !== after.resource))) return undefined;
  return {
    resourceKey: grant.resource,
    resource: resources[grant.resource],
    role: Object.hasOwn(roles, grant.role) ? roles[grant.role] : grant.role,
    before: before ? actions[before.action] : undefined,
    after: after ? actions[after.action] : undefined,
  };
}

function getEnumOptionLabels(
  enumValues: object,
  labels: object
): Record<string, string> {
  return Object.entries(labels as Record<string, unknown>).reduce<Record<string, string>>((options, [key, label]) => {
    if (typeof label !== 'string') return options;
    options[key] = label;
    const enumValue = (enumValues as Record<string, unknown>)[key];
    if (typeof enumValue === 'number') options[String(enumValue)] = label;
    return options;
  }, {});
}

export function createActivityChangeOptionLabels(
  locale: ReturnType<typeof getLocaleTexts>,
  extraFieldLabels?: Readonly<Record<string, string>>
): ActivityChangeOptionLabels {
  const parameterModal = locale.pages.parameters.modal;
  const dataSourceModal = locale.pages.dataSources.modal;
  const syncRunMessages = dataSourceModal.saveMessages;
  const companyManagement = locale.pages.companyManagement;
  const advancedSettings = companyManagement.advancedSettings;
  const reportAliases = locale.pages.clientReports.reportAliases ?? {};
  const reportKeyLabels: Record<string, string> = Object.fromEntries(
    Object.entries(reportAliases)
      .map(([key, definition]) => [key, definition?.name] as const)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0)
  );
  const reportModuleLabels = {
    clients: locale.pages.reports.availableReports.clients.title,
    articles: locale.pages.reports.availableReports.articles.title,
    providers: locale.pages.reports.availableReports.providers.title,
  };
  const fieldAliasLabels = extraFieldLabels
    ? { ...extraFieldLabels, ...locale.pages.activityRecords.fieldLabels }
    : locale.pages.activityRecords.fieldLabels;

  return {
    company_profile: {
      companyType: {
        fisica: companyManagement.physicalPerson,
        juridica: companyManagement.legalPerson,
        0: companyManagement.physicalPerson,
        1: companyManagement.legalPerson,
      },
    },
    company_advanced_settings: {
      dataSource: {
        desktop: advancedSettings.desktop,
        quickbooks_desktop: advancedSettings.desktop,
        online: advancedSettings.online,
        quickbooks_online: advancedSettings.online,
      },
      enabledItemTypes: {
        inventory: advancedSettings.inventory,
        inventory_assembly: advancedSettings.inventory_assembly,
        non_inventory: advancedSettings.non_inventory,
        service: advancedSettings.service,
        other_charge: advancedSettings.other_charge,
        group: advancedSettings.group,
      },
    },
    company_required_parameters: {
      parameterNames: fieldAliasLabels,
    },
    virtual_parameter: {
      type: getEnumOptionLabels(VirtualParameterTypeEnum, parameterModal.types),
      populationMethod: getEnumOptionLabels(VirtualPopulationMethodEnum, parameterModal.populationMethods),
      syncMethod: getEnumOptionLabels(VirtualSyncMethodEnum, parameterModal.syncMethods),
      status: getEnumOptionLabels(VirtualParameterStatusEnum, locale.pages.parameters.status),
    },
    data_source: {
      status: getEnumOptionLabels(DataSourceStatusEnum, locale.pages.dataSources.status),
      syncMode: getEnumOptionLabels(SyncModeEnum, dataSourceModal.syncModes),
      automaticSyncMode: getEnumOptionLabels(AutomaticSyncModeEnum, dataSourceModal.syncFrequencies),
    },
    sync_run: {
      status: {
        pending: syncRunMessages.syncRunStatusPending,
        syncing: syncRunMessages.syncRunStatusSyncing,
        completed: syncRunMessages.syncRunStatusCompleted,
        partially_completed: syncRunMessages.syncRunStatusPartiallyCompleted,
        failed: syncRunMessages.syncRunStatusFailed,
      },
    },
    report: {
      currency: { ALL: locale.pages.clientReports.allCurrencies },
      salesCustomerMode: locale.pages.clientReports.salesCustomerModes,
      datePreset: locale.pages.clientReports.datePresets,
      sortDirection: {
        asc: locale.common.ariaLabels.sortAscending,
        desc: locale.common.ariaLabels.sortDescending,
      },
      direction: {
        asc: locale.common.ariaLabels.sortAscending,
        desc: locale.common.ariaLabels.sortDescending,
      },
      operator: locale.pages.clientReports.filterOperators,
      pivotAggregation: locale.pages.clientReports.pivotAggregations,
      pivotRowMode: locale.pages.clientReports.pivotRowModes,
      mode: {
        none: locale.pages.clientReports.rankingNone,
        top: locale.pages.clientReports.rankingTop,
        bottom: locale.pages.clientReports.rankingBottom,
      },
      rowVisibility: {
        all: locale.pages.clientReports.rowVisibilityDetailed,
        subtotals: locale.pages.clientReports.rowVisibilitySummary,
      },
      key: fieldAliasLabels,
      sortBy: fieldAliasLabels,
      pivotBy: fieldAliasLabels,
      hiddenColumnKeys: fieldAliasLabels,
      visibleColumns: fieldAliasLabels,
      module: reportModuleLabels,
      reportKey: reportKeyLabels,
    },
    report_template: {
      module: reportModuleLabels,
      reportKey: reportKeyLabels,
    },
    report_snapshot: {
      module: reportModuleLabels,
      reportKey: reportKeyLabels,
    },
  };
}

function normalizeLookupKey(value: string) {
  return value.replace(/[\s_-]/g, '').toLocaleLowerCase('es-CR');
}

function getLocalizedOption(
  options: Readonly<Record<string, string>> | undefined,
  value: string | number
): string | undefined {
  if (!options) return undefined;
  const rawValue = String(value);
  if (options[rawValue]) return options[rawValue];
  const normalizedValue = normalizeLookupKey(rawValue);
  return Object.entries(options).find(([key]) => normalizeLookupKey(key) === normalizedValue)?.[1];
}

export function localizeActivityChangeValue(
  value: unknown,
  entityType: string | undefined,
  field: string,
  optionLabels: ActivityChangeOptionLabels,
  settings: {
    sourceValueAliases?: Record<string, string>;
    booleanLabels?: { true: string; false: string };
  } = {}
): unknown {
  const entityOptions = Object.entries(optionLabels).find(([key]) => normalizeLookupKey(key) === normalizeLookupKey(entityType ?? ''))?.[1];
  const fieldOptions = entityOptions
    ? Object.entries(entityOptions).find(([key]) => normalizeLookupKey(key) === normalizeLookupKey(field))?.[1]
    : undefined;

  const localizeScalar = (candidate: unknown): unknown => {
    if (typeof candidate === 'boolean' && settings.booleanLabels) {
      return candidate ? settings.booleanLabels.true : settings.booleanLabels.false;
    }
    if (typeof candidate !== 'string' && typeof candidate !== 'number') return candidate;

    const sourceAlias = typeof candidate === 'string' ? settings.sourceValueAliases?.[candidate] : undefined;
    return sourceAlias ?? getLocalizedOption(fieldOptions, candidate) ?? candidate;
  };

  return Array.isArray(value) ? value.map(localizeScalar) : localizeScalar(value);
}

const CATEGORY_ICONS: Record<LogCategory, LucideIcon> = {
  parameters: SlidersHorizontal,
  data_sources: Database,
  companies: Building2,
  users: UserRound,
  roles: ShieldCheck,
  reports: NotepadText,
  data: FileText,
  advanced_activity: ScrollText,
  activity_records: ScrollText,
};

export function getResourceIcon(category: LogCategory, entityType?: string): LucideIcon {
  if (entityType === 'report_template') return FileText;
  return CATEGORY_ICONS[category] ?? ScrollText;
}

export function getActivityCategoryLabel(
  category: LogCategory,
  entityType: string | undefined,
  actionCode: string | undefined,
  labels: Record<string, string>
) {
  return entityType === 'report_template' || actionCode?.startsWith('report_template.')
    ? labels.report_template
    : labels[category];
}
