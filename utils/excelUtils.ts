import ExcelJS from 'exceljs';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

export interface TableSuggestionExt {
  table: string;
  columnMap: Record<string, string>;
  defaultParams?: Array<Partial<VirtualParam>>;
}

/**
 * Obtiene la sugerencia de tabla para un origen y nombre de tabla dados.
 * typeOfOrigin es la clave string del enum (ej. "quickbooks_desktop");
 * defaultTablesByExternalDb está indexado por el valor numérico del enum.
 */
export function getTableSuggestion(
  typeOfOrigin: string,
  tableName: string
): TableSuggestionExt | undefined {
  const numericKey = (TypeOfOriginEnum as unknown as Record<string, number | undefined>)[
    typeOfOrigin
  ];
  if (numericKey === undefined) return undefined;
  const suggestions = (
    defaultTablesByExternalDb as unknown as Record<number, TableSuggestionExt[]>
  )[numericKey];
  if (!suggestions) return undefined;
  return suggestions.find(t => t.table === tableName);
}

/**
 * Aplica estilos a una celda de encabezado del Excel.
 */
export function styleHeaderCell(cell: ExcelJS.Cell, argb: string, fontColor = 'FFFFFFFF'): void {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
  cell.font = { bold: true, color: { argb: fontColor } };
}

/**
 * Carga un workbook desde un buffer de Excel.
 */
export async function loadWorkbookFromBuffer(buffer: ExcelJS.Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

/**
 * Crea un nuevo workbook vacío.
 */
export function createNewWorkbook(): ExcelJS.Workbook {
  return new ExcelJS.Workbook();
}

//HP: ya existía un archivo de fileutils. De ese archivo que debería ir acá? Si la respuesta es que la mayoria, entonces esto debería estar en el otro file.
