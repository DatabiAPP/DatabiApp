import { type Response } from 'express';
import ExcelJS from 'exceljs';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from './modelUtils.js';

export interface TableSuggestionExt {
  table: string;
  columnMap: Record<string, string>;
  defaultParams?: Array<Partial<VirtualParam>>;
}

/** Sugerencia de tabla (columnMap + defaultParams) de sharedtypes para un origen y tabla dados. */
export const getTableSuggestion = (
  typeOfOrigin: string,
  tableName: string
): TableSuggestionExt | undefined => {
  const origin = resolveOriginKey(typeOfOrigin);
  if (origin === undefined) return undefined;
  const suggestions = (
    defaultTablesByExternalDb as unknown as Record<number, TableSuggestionExt[]>
  )[origin];
  return suggestions?.find(t => t.table === tableName);
};

/** Aplica estilos a una celda de encabezado del Excel. */
export const styleHeaderCell = (cell: ExcelJS.Cell, argb: string, fontColor = 'FFFFFFFF'): void => {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
  cell.font = { bold: true, color: { argb: fontColor } };
};

/**
 * Sanitiza un nombre de archivo removiendo caracteres inválidos.
 * Preserva solo caracteres alfanuméricos, guiones y underscores.
 */
export const sanitizeFileName = (fileName: string): string => {
  return fileName.replace(/[^a-z0-9_\-]/gi, '_');
};

/**
 * Establece los headers HTTP para descargar un archivo Excel.
 * @param fileName - Nombre del archivo (sin extensión, se agrega .xlsx automáticamente)
 */
export const setExcelDownloadHeaders = (res: Response, fileName: string): void => {
  const sanitized = sanitizeFileName(fileName);
  const fullFileName = `${sanitized}.xlsx`;

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fullFileName}"`);
};

/**
 * Concatena un array de Buffers en un único Buffer.
 * Útil para leer streams en middlewares.
 */
export const concatenateBuffers = (chunks: Buffer[]): Buffer => {
  return Buffer.concat(chunks);
};

/**
 * Carga un workbook de ExcelJS desde un buffer.
 */
export const loadWorkbookFromBuffer = async (
  excelBuffer: ExcelJS.Buffer
): Promise<ExcelJS.Workbook> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(excelBuffer);
  return workbook;
};

/**
 * Extrae el texto representativo de una celda de ExcelJS, manejando los distintos
 * formatos (string, richText, text, formula/result, objeto genérico).
 * Devuelve una cadena vacía cuando la celda no tiene contenido útil.
 */
export const getExcelCellText = (cellValue: unknown): string => {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'string') return cellValue.trim();
  if (typeof cellValue === 'number' || typeof cellValue === 'boolean') {
    return String(cellValue).trim();
  }
  if (typeof cellValue === 'object') {
    const obj = cellValue as Record<string, unknown>;
    if ('richText' in obj) {
      return (obj.richText as { text?: string }[])
        .map(part => part.text || '')
        .join('')
        .trim();
    }
    if ('text' in obj) return String(obj.text ?? '').trim();
    if ('result' in obj) return String(obj.result ?? '').trim();
    if ('hyperlink' in obj) return String(obj.hyperlink ?? '').trim();
    return '';
  }
  return String(cellValue).trim();
};

/**
 * Obtiene el índice (número de columna, 1-based) de una columna por su nombre.
 * Busca en la primera fila del worksheet. Devuelve undefined si no existe.
 */
export const getColumnIndexByName = (
  worksheet: ExcelJS.Worksheet,
  columnName: string
): number | undefined => {
  let columnIndex: number | undefined;

  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const cellText = getExcelCellText(cell.value);

    if (cellText.trim().toLowerCase() === columnName.trim().toLowerCase()) {
      columnIndex = colNumber;
    }
  });

  return columnIndex;
};

/** Devuelve el alias de una columna según su nombre; si no hay alias, cae al `fallback` (por defecto, el propio nombre). */
export const getAliasForColumnName = (
  map: Record<string, string> | undefined,
  name: string,
  fallback: string = name
): string => {
  return map?.[name] ?? fallback;
};

/** Búsqueda inversa: nombre de columna original a partir de su alias (comparación case-insensitive). */
export const getColumnNameForAlias = (
  map: Record<string, string> | undefined,
  alias: string
): string | undefined => {
  if (!map) return undefined;
  const normalized = alias.trim().toLowerCase();
  for (const [name, value] of Object.entries(map)) {
    if (value.trim().toLowerCase() === normalized) return name;
  }
  return undefined;
};

/**
 * Busca el índice de una columna primero por su alias (el header real generado en el Excel)
 */
export const getColumnIndexByAliasOrName = (
  worksheet: ExcelJS.Worksheet,
  name: string,
  aliasMap?: Record<string, string>
): number | undefined => {
  const alias = getAliasForColumnName(aliasMap, name);
  return getColumnIndexByName(worksheet, alias) ?? getColumnIndexByName(worksheet, name);
};

/**
 * Construye la lista de valores para columnas dropdown en Excel según el tipo de parámetro.
 * Soporta parámetros de categoría (enumerados) y numéricos discretos.
 */
export const buildDropdownValuesForExcel = (
  parameterType: string,
  categories?: string[],
  discreteCount?: number
): string[] => {
  if (parameterType === 'category' && categories && categories.length > 0) {
    return categories;
  }
  if (parameterType === 'numeric_discrete' && discreteCount && discreteCount >= 2) {
    return Array.from({ length: discreteCount }, (_, i) => String(i + 1));
  }
  return [];
};
