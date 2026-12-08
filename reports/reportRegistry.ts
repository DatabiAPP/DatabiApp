import type { ReportDefinition, TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getOriginHandlerEntries, getOriginReportProvider } from '../externalDbHelpers/originStrategyHandlers.js';
import type { ReportProvider } from './reportTypes.js';

export function getReportProvider(typeOfOrigin: string, lang?: string): ReportProvider {
  const provider = getOriginReportProvider(typeOfOrigin);
  assertOrThrow(provider, 404, getServerTexts(lang).REPORT_SOURCE_UNSUPPORTED);
  return provider;
}

/** Resuelve la Strategy solo dentro del proveedor explícito de la fuente autorizada. */
export function getReportStrategy(
  reportKey: string,
  typeOfOrigin: TypeOfOrigin | string,
  lang?: string
) {
  return getReportProvider(typeOfOrigin, lang).getReportStrategy(reportKey, lang);
}

/** El selector sin fuente muestra un catálogo normalizado de los proveedores disponibles. */
export function getReportCatalog(lang?: string): ReportDefinition[] {
  const reports = getOriginHandlerEntries().flatMap(
    ([, handler]) => handler.reports?.getReportCatalog(lang) ?? []
  );
  return [...new Map(reports.map(report => [report.key, report])).values()];
}

export function getReportCatalogForTables(
  typeOfOrigin: TypeOfOrigin | string,
  tableNames: Iterable<string>,
  lang?: string,
  selectedTableNames?: Iterable<string>
) {
  return getReportProvider(typeOfOrigin, lang).getReportCatalogForTables(
    tableNames, lang, selectedTableNames
  );
}
