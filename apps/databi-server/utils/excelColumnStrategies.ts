import ExcelJS from 'exceljs';
import type { GeoDataCache } from './geoDataCache.js';
import { buildDropdownValuesForExcel, getAliasForColumnName } from './fileUtils.js';
import { getServerTexts } from '../i18n/index.js';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ColumnSpec {
  header: string;
  key: string;
  width: number;
}

/**
 * Contexto compartido por todas las estrategias dentro de una generación de workbook.
 * Permite que la hoja "Instrucciones" de geo se inicialice una sola vez,
 * sin importar cuántos parámetros de tipo geolocalización existan.
 */
export interface ExcelBuildContext {
  workbook: ExcelJS.Workbook;
  geoRegistered: boolean;
  nProv: number;
}

export function createBuildContext(workbook: ExcelJS.Workbook): ExcelBuildContext {
  return { workbook, geoRegistered: false, nProv: 0 };
}

// ── Interface ─────────────────────────────────────────────────────────────────

export interface IParamColumnStrategy {
  /**
   * Devuelve la columna que este parámetro aporta al sheet.
   * `header` es opcional: si no se indica, se usa `paramName` (el `key` siempre es `paramName`).
   */
  getColumns(paramName: string, header?: string): ColumnSpec[];

  /**
   * Prepara recursos compartidos en el workbook (ej. hoja _Listas + named ranges).
   * Es idempotente: si ya se inicializó (ctx.geoRegistered), no hace nada.
   * El geoCache ya debe estar cargado (ensureLoaded()) antes de llamar este método.
   */
  ensureSharedResources(ctx: ExcelBuildContext, geoCache: GeoDataCache): void;

  /**
   * Aplica validaciones de datos (dropdowns) a las celdas de las columnas de este param.
   * @param colStartIndex Índice 1-based de la primera columna del param en el sheet.
   */
  applyValidation(
    sheet: ExcelJS.Worksheet,
    colStartIndex: number,
    fromRow: number,
    toRow: number,
    ctx: ExcelBuildContext
  ): void;
}

// ── TextParamStrategy ─────────────────────────────────────────────────────────

export class TextParamStrategy implements IParamColumnStrategy {
  getColumns(paramName: string, header?: string): ColumnSpec[] {
    return [{ header: header ?? paramName, key: paramName, width: 24 }];
  }
  ensureSharedResources(): void {}
  applyValidation(): void {}
}

// ── CategoryParamStrategy ─────────────────────────────────────────────────────

export class CategoryParamStrategy implements IParamColumnStrategy {
  constructor(private readonly categories: string[], private readonly lang?: string) {}

  getColumns(paramName: string, header?: string): ColumnSpec[] {
    return [{ header: header ?? paramName, key: paramName, width: 24 }];
  }

  ensureSharedResources(): void {}

  applyValidation(
    sheet: ExcelJS.Worksheet,
    colStartIndex: number,
    fromRow: number,
    toRow: number
  ): void {
    if (this.categories.length === 0 || fromRow > toRow) return;
    const t = getServerTexts(this.lang);
    const validation: ExcelJS.DataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`"${this.categories.join(',')}"`],
      showErrorMessage: true,
      errorTitle: t.EXCEL_CATEGORY_INVALID_VALUE,
      error: t.EXCEL_CATEGORY_INVALID_ERROR,
    };
    for (let r = fromRow; r <= toRow; r++) {
      sheet.getRow(r).getCell(colStartIndex).dataValidation = validation;
    }
  }
}

// ── NumericDiscreteParamStrategy ──────────────────────────────────────────────

export class NumericDiscreteParamStrategy implements IParamColumnStrategy {
  private readonly values: string[];

  constructor(discreteCount: number, private readonly lang?: string) {
    this.values = Array.from({ length: discreteCount }, (_, i) => String(i + 1));
  }

  getColumns(paramName: string, header?: string): ColumnSpec[] {
    return [{ header: header ?? paramName, key: paramName, width: 24 }];
  }

  ensureSharedResources(): void {}

  applyValidation(
    sheet: ExcelJS.Worksheet,
    colStartIndex: number,
    fromRow: number,
    toRow: number
  ): void {
    if (this.values.length === 0 || fromRow > toRow) return;
    const t = getServerTexts(this.lang);
    const validation: ExcelJS.DataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`"${this.values.join(',')}"`],
      showErrorMessage: true,
      //HP: mover texto a i18n. 'Valor invalido', etc
      errorTitle: t.EXCEL_NUMERIC_DISCRETE_INVALID_VALUE,
      error: t.EXCEL_NUMERIC_DISCRETE_INVALID_ERROR,
    };
    for (let r = fromRow; r <= toRow; r++) {
      sheet.getRow(r).getCell(colStartIndex).dataValidation = validation;
    }
  }
}

// ── Geolocation Helper Functions ──────────────────────────────────────────────

/**
 * Construye y popula la hoja "Instrucciones" para parámetros de geolocalización.
 * Extrae la lógica de formato y validación a una función auxiliar.
 */
function buildGeoInstructionsSheet(
  inst: ExcelJS.Worksheet,
  geoCache: GeoDataCache,
  lang?: string
): string {
  const t = getServerTexts(lang);
  const sortEs = (a: { nombre: string }, b: { nombre: string }) =>
    a.nombre.localeCompare(b.nombre, 'es');
  const provincias = [...geoCache.getProvincias()].sort(sortEs);

  // ── Encabezado ──────────────────────────────────────────────────────────
  const titleCell = inst.getCell(1, 1);
  titleCell.value = t.EXCEL_GEO_INSTRUCTIONS_TITLE;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF1F3864' } };
  inst.mergeCells('A1:E1');

  inst.getCell(3, 1).value = t.EXCEL_GEO_FORMAT_LABEL;
  inst.getCell(3, 1).font = { bold: true };
  inst.getCell(3, 2).value = t.EXCEL_GEO_FORMAT_INSTRUCTION;
  inst.mergeCells('B3:E3');

  inst.getCell(4, 1).value = t.EXCEL_GEO_EXAMPLE_LABEL;
  inst.getCell(4, 1).font = { bold: true };

  // ── Cabeceras de la tabla ────────────────────────────────────────────────
  const HEADER_ROW = 6;
  const headers = ['Cód. Distrito', 'Distrito', 'Cantón', 'Provincia'];
  const headerRow = inst.getRow(HEADER_ROW);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E75B6' } };
    cell.alignment = { horizontal: 'center' };
  });
  headerRow.height = 18;

  inst.getColumn(1).width = 14;
  inst.getColumn(2).width = 32;
  inst.getColumn(3).width = 26;
  inst.getColumn(4).width = 22;

  // ── Datos: provincias A→Z, cantones A→Z, distritos A→Z ──────────────────
  let dataRow = HEADER_ROW + 1;
  let firstExample = '';

  provincias.forEach(prov => {
    const cantones = [...geoCache.getCantones(prov.idProvincia)].sort(sortEs);
    cantones.forEach(canton => {
      const distritos = [...geoCache.getDistritos(canton.idCanton)].sort(sortEs);
      distritos.forEach(dist => {
        if (!firstExample) {
          firstExample = `${dist.idDistrito}  (${dist.nombre}, ${canton.nombre}, ${prov.nombre})`;
        }
        const row = inst.getRow(dataRow++);
        row.getCell(1).value = dist.idDistrito;
        row.getCell(2).value = dist.nombre;
        row.getCell(3).value = canton.nombre;
        row.getCell(4).value = prov.nombre;
      });
    });
  });

  if (firstExample) {
    inst.getCell(4, 2).value = firstExample;
    inst.mergeCells(`B4:F4`);
  }

  return firstExample;
}

// ── GeolocationParamStrategy ──────────────────────────────────────────────────

export class GeolocationParamStrategy implements IParamColumnStrategy {
  getColumns(paramName: string, header?: string): ColumnSpec[] {
    return [{ header: header ?? paramName, key: paramName, width: 28 }];
  }

  ensureSharedResources(ctx: ExcelBuildContext, geoCache: GeoDataCache): void {
    if (ctx.geoRegistered) return;

    const inst = ctx.workbook.addWorksheet('Instrucciones');
    buildGeoInstructionsSheet(inst, geoCache);

    ctx.geoRegistered = true;
    ctx.nProv = [...geoCache.getProvincias()].length;
  }

  /** Sin validación: la columna es texto libre; el usuario consulta la hoja Instrucciones. */
  applyValidation(): void {
    /* no-op */
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

export function getParamColumnStrategy(
  parameterType: string,
  options?: { categories?: string[]; discreteCount?: number; lang?: string }
): IParamColumnStrategy {
  const lang = options?.lang;
  switch (parameterType) {
    //HP: en vez del raw text 'geolocation' usa el objeto de geolocalización para validar, no el string del excel' Lo mismo con el resto de cases
    case 'geolocation':
      return new GeolocationParamStrategy();
    case 'category':
      return new CategoryParamStrategy(options?.categories ?? [], lang);
    case 'numeric_discrete':
      return new NumericDiscreteParamStrategy(options?.discreteCount ?? 0, lang);
    default:
      return new TextParamStrategy();
  }
}

// ── Batch helper ──────────────────────────────────────────────────────────────

/**
 * Aplica estrategias de columna para una lista de parámetros.
 * Devuelve las definiciones de columnas y un callback para aplicar validaciones
 * una vez que las filas de datos ya han sido añadidas al sheet.
 */
export function buildParamColumns(
  params: Array<{
    name: string;
    parameterType: string;
    categories?: string[];
    discreteCount?: number;
  }>,
  refColCount: number,
  ctx: ExcelBuildContext,
  geoCache: GeoDataCache,
  lang?: string,
  paramAliasMap?: Record<string, string>
): {
  allColumns: ColumnSpec[];
  applyAllValidations: (sheet: ExcelJS.Worksheet, fromRow: number, toRow: number) => void;
} {
  interface Entry {
    strategy: IParamColumnStrategy;
    cols: ColumnSpec[];
    colStartIndex: number;
  }

  const entries: Entry[] = [];
  let offset = refColCount;

  for (const p of params) {
    if (!p.name || !p.parameterType) continue;
    const strategy = getParamColumnStrategy(p.parameterType, {
      categories: p.categories,
      discreteCount: p.discreteCount,
      lang,
    });
    strategy.ensureSharedResources(ctx, geoCache);
    const cols = strategy.getColumns(p.name, getAliasForColumnName(paramAliasMap, p.name));
    entries.push({ strategy, cols, colStartIndex: offset + 1 });
    offset += cols.length;
  }

  const allColumns = entries.flatMap(e => e.cols);

  const applyAllValidations = (sheet: ExcelJS.Worksheet, fromRow: number, toRow: number): void => {
    for (const { strategy, colStartIndex } of entries) {
      strategy.applyValidation(sheet, colStartIndex, fromRow, toRow, ctx);
    }
  };

  return { allColumns, applyAllValidations };
}
