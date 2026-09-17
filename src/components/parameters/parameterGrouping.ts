import { getParameterPresentation } from '@/i18n/sourceAliases';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

export interface ParameterGroup {
  key: string;
  tableName: string;
  tableLabel: string;
  dataSourceName: string;
  dataSourceOrigin?: string | number;
  dataSourceCreatedAt?: Date | string;
  parameters: VirtualParam[];
}

export function groupParameters(
  items: VirtualParam[],
  dataSourceNames: Record<string, string>,
  dataSourceCreatedAt: Record<string, Date | string | undefined>,
  dataSourceOrigins: Record<string, string | number>
): ParameterGroup[] {
  const grouped = new Map<string, ParameterGroup>();

  for (const parameter of items) {
    const key = `${parameter.externalDbId}:${parameter.tableName}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.parameters.push(parameter);
      continue;
    }

    const presentation = getParameterPresentation(
      dataSourceOrigins[parameter.externalDbId],
      parameter.tableName,
      parameter.name
    );
    grouped.set(key, {
      key,
      tableName: parameter.tableName,
      tableLabel: presentation.table ?? parameter.tableName,
      dataSourceName: dataSourceNames[parameter.externalDbId] ?? parameter.externalDbId,
      dataSourceOrigin: dataSourceOrigins[parameter.externalDbId],
      dataSourceCreatedAt: dataSourceCreatedAt[parameter.externalDbId],
      parameters: [parameter],
    });
  }

  return Array.from(grouped.values()).sort((a, b) =>
    `${a.dataSourceName} ${a.tableLabel}`.localeCompare(`${b.dataSourceName} ${b.tableLabel}`)
  );
}
