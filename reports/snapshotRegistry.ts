import type { ReportArtifactFormat, SnapshotFormatStrategy } from './snapshotTypes.js';
import csvSnapshotStrategy from './strategies/csvSnapshotStrategy.js';
import xlsxSnapshotStrategy from './strategies/xlsxSnapshotStrategy.js';
import pdfSnapshotStrategy from './strategies/pdfSnapshotStrategy.js';
import printSnapshotStrategy from './strategies/printSnapshotStrategy.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

const strategies: Record<ReportArtifactFormat, SnapshotFormatStrategy> = {
  csv: csvSnapshotStrategy,
  xlsx: xlsxSnapshotStrategy,
  pdf: pdfSnapshotStrategy,
  print: printSnapshotStrategy,
};

export function getSnapshotFormatStrategy(format: string, lang?: string): SnapshotFormatStrategy {
  const strategy = strategies[format as ReportArtifactFormat];
  assertOrThrow(strategy, 400, getServerTexts(lang).REPORT_EXPORT_FORMAT_UNSUPPORTED);
  return strategy;
}
