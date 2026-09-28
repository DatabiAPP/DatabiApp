import type { ClientReportDefinition } from '@/api/reportServices';

export interface ReportAliasDefinition {
  name?: string;
  columns?: Record<string, string>;
  parameters?: Record<string, string>;
}

export function mapReportAliases(
  report: ClientReportDefinition,
  aliases: ReportAliasDefinition | undefined
): ClientReportDefinition {
  return {
    ...report,
    name: aliases?.name ?? report.name,
    columns: report.columns?.map((column) => ({
      ...column,
      label: aliases?.columns?.[column.key] ?? column.label,
    })),
    parameters: report.parameters?.map((parameter) => ({
      ...parameter,
      name: aliases?.parameters?.[parameter.key] ?? parameter.name,
    })),
  };
}
