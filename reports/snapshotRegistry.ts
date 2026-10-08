import type { ReportArtifactFormat, SnapshotFormatStrategy } from './snapshotTypes.js';
import xlsxSnapshotStrategy from './strategies/xlsxSnapshotStrategy.js';
import pdfSnapshotStrategy from './strategies/pdfSnapshotStrategy.js';
import csvSnapshotStrategy from './strategies/csvSnapshotStrategy.js';
import printSnapshotStrategy from './strategies/printSnapshotStrategy.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

const strategies: Record<ReportArtifactFormat, SnapshotFormatStrategy> = {
  xlsx: xlsxSnapshotStrategy,
  pdf: pdfSnapshotStrategy,
  csv: csvSnapshotStrategy,
  print: printSnapshotStrategy,
};

export function getSnapshotFormatStrategy(format: string, lang?: string): SnapshotFormatStrategy {
  const strategy = strategies[format as ReportArtifactFormat];
  assertOrThrow(strategy, 400, getServerTexts(lang).REPORT_EXPORT_FORMAT_UNSUPPORTED);
  return strategy;
}
