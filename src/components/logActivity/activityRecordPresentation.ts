import { Building2, Database, FileText, NotepadText, ScrollText, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AuthorizationAction, AuthorizationResource, LogCategory, LogChange } from '@ikxvxn/databi-sharedtypes';
import {
  AutomaticSyncModeEnum,
  DataSourceStatusEnum,
  SyncModeEnum,
  VirtualParameterStatusEnum,
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import type { getLocaleTexts } from '@/i18n';

export type ActivityChangeOptionLabels = Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>
>;

export function localizeAuthorizationGrantChange(
  actionCode: string | undefined,
  change: LogChange,
  locale: ReturnType<typeof getLocaleTexts>
): { resourceKey: AuthorizationResource; resource: string; role: string; before?: string; after?: string } | undefined {
  if (actionCode !== 'authorization.policy.updated' || change.field !== 'grant' || change.outcome === 'rejected') return undefined;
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
  locale: ReturnType<typeof getLocaleTexts>
): ActivityChangeOptionLabels {
  const parameterModal = locale.pages.parameters.modal;
  const dataSourceModal = locale.pages.dataSources.modal;
  const syncRunMessages = dataSourceModal.saveMessages;

  return {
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
