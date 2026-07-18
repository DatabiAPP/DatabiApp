import mongoose from 'mongoose';
import ExcelJS from 'exceljs';
import type { VirtualParam, ITable, IParam } from '@ikxvxn/databi-sharedtypes';
import VirtualParamModel from '../models/virtualParamModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getExternalDbOrThrow, getTableOrThrow } from './externalDbService.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { getServerTexts } from '../i18n/index.js';
import {
  loadWorkbookFromBuffer,
  getColumnIndexByName,
  getExcelCellText,
  buildDropdownValuesForExcel,
} from '../utils/fileUtils.js';
import { validateDefaultValue, isValidExcelCellValue } from '../utils/paramValidationUtils.js';

const TEMPLATE_ROW_LIMIT = 5000;

interface TenantModelContext {
  externalDb: Awaited<ReturnType<typeof getExternalDbOrThrow>>;
  table: ITable;
  tenantConn: mongoose.Connection;
  registry: DynamicModelRegistry;
  collectionName: string;
  dataModel: mongoose.Model<Record<string, unknown>>;
}

/**
 * Resuelve el modelo de datos dinámico en la BD del tenant dueño de la fuente
 * de datos. Centraliza el enrutamiento multi-tenant para todas las operaciones
 * que tocan la colección física de datos.
 */
async function resolveTenantModel(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<TenantModelContext> {
  const t = getServerTexts(lang);
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);

  const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
  assertOrThrow(company?.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  const tenantConn = getTenantConnection(company!.dataDbName as string);
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName(tableName, externalDbId);
  const dataModel = registry.getDynamicModel(tenantConn, collectionName, table.params);

  return { externalDb, table, tenantConn, registry, collectionName, dataModel };
}

/**
 * Invalida el cache del modelo dinámico en la BD del tenant (best-effort).
 * Se usa tras crear/actualizar/eliminar un VirtualParam para que el esquema
 * dinámico refleje la nueva columna.
 */
async function invalidateTenantCache(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<void> {
  try {
    const externalDb = await getExternalDbOrThrow(externalDbId, lang);
    const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
    if (!company?.dataDbName) return;

    const tenantConn = getTenantConnection(company.dataDbName as string);
    const registry = DynamicModelRegistry.getInstance();
    const collectionName = registry.getCollectionName(tableName, externalDbId);
    registry.removeModel(tenantConn, collectionName);
  } catch (err) {
    console.warn(
      '[virtualParam] No se pudo invalidar el cache del esquema dinámico:',
      (err as Error).message
    );
  }
}

/**
 * Crea un nuevo VirtualParam de forma transaccional en la BD central:
 * inserta el documento y añade su ID a virtualParamIds de la tabla.
 * Luego invalida el cache del esquema dinámico del tenant.
 * NOTA: las validaciones de payload se hacen en el controller.
 */
export const createVirtualParam = async (
  payload: Partial<VirtualParam>,
  lang?: string
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);

  // Si ya existe un parámetro con la misma identidad (externalDbId + tableName + name),
  // reutilizarlo cuando aún no se ha finalizado ('configuring'/'error'): esto permite
  // reintentar la configuración o volver a subir el Excel sin chocar con el índice único.
  const existing = await VirtualParamModel.findOne({
    externalDbId: payload.externalDbId,
    tableName: payload.tableName,
    name: payload.name,
  }).exec();

  if (existing) {
    const reusableStates: VirtualParam['status'][] = ['configuring', 'error'];
    assertOrThrow(reusableStates.includes(existing.status), 409, t.VIRTUALPARAM_DUPLICATE_NAME);

    const {
      externalDbId: _ignoredDb,
      tableName: _ignoredTable,
      name: _ignoredName,
      ...safeUpdates
    } = payload;

    const reusedParam = await VirtualParamModel.findByIdAndUpdate(
      existing._id,
      { ...safeUpdates, status: 'configuring', errorMessage: undefined },
      { new: true }
    ).exec();

    await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
    return reusedParam!;
  }

  const session = await mongoose.startSession();
  let createdParam: VirtualParam | undefined;

  try {
    await session.withTransaction(async () => {
      const [virtualParam] = await VirtualParamModel.create(
        [{ ...payload, status: 'configuring' }],
        { session }
      );
      createdParam = virtualParam;

      await ExternalDb.updateOne(
        { _id: payload.externalDbId, 'tables.name': payload.tableName },
        { $push: { 'tables.$.virtualParamIds': virtualParam._id } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
  return createdParam!;
};

/**
 * Obtiene un VirtualParam por ID.
 */
export const getVirtualParamById = async (id: string, lang?: string) => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  return virtualParam;
};

/**
 * Obtiene todos los VirtualParams de una tabla específica.
 */
export const getVirtualParamsByTable = async (externalDbId: string, tableName: string) => {
  return VirtualParamModel.find({ externalDbId, tableName }).exec();
};

/**
 * Obtiene todos los VirtualParams de una base de datos externa.
 */
export const getVirtualParamsByDb = async (externalDbId: string) => {
  return VirtualParamModel.find({ externalDbId }).exec();
};

/**
 * Actualiza un VirtualParam.
 * Reglas según estado:
 * - 'initializing' | 'running' | 'deleting': solo defaultValue, status y errorMessage.
 * - 'configuring' | 'error': cualquier campo excepto externalDbId, tableName y name.
 * Valida que el defaultValue cumpla las restricciones de tipo e invalida el cache.
 */
export const updateVirtualParam = async (
  id: string,
  updates: Partial<VirtualParam>,
  lang?: string
) => {
  const t = getServerTexts(lang);

  const currentParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(currentParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  // No permitir cambiar la identidad única.
  const { externalDbId: _ignoredDb, tableName: _ignoredTable, name: _ignoredName, ...safeUpdates } =
    updates;

  const restrictedStates = ['initializing', 'running', 'deleting'];

  if (restrictedStates.includes(currentParam!.status)) {
    const allowedFields = ['defaultValue', 'status', 'errorMessage'];
    const filteredUpdates: Partial<VirtualParam> = {};
    for (const key of Object.keys(safeUpdates)) {
      if (allowedFields.includes(key)) {
        (filteredUpdates as Record<string, unknown>)[key] = (
          safeUpdates as Record<string, unknown>
        )[key];
      }
    }

    if ('defaultValue' in filteredUpdates && filteredUpdates.defaultValue !== undefined) {
      validateDefaultValue(
        filteredUpdates.defaultValue,
        currentParam!.parameterType,
        currentParam!.categories,
        currentParam!.discreteCount,
        lang
      );
    }

    const updatedParam = await VirtualParamModel.findByIdAndUpdate(id, filteredUpdates, {
      new: true,
    }).exec();
    assertOrThrow(updatedParam, 404, t.VIRTUALPARAM_NOT_FOUND);
    return updatedParam;
  }

  // Estados 'configuring' y 'error': actualizaciones más amplias.
  if ('defaultValue' in safeUpdates && safeUpdates.defaultValue !== undefined) {
    validateDefaultValue(
      safeUpdates.defaultValue,
      (updates.parameterType || currentParam!.parameterType) as VirtualParam['parameterType'],
      updates.categories || currentParam!.categories,
      updates.discreteCount || currentParam!.discreteCount,
      lang
    );
  }

  const updatedParam = await VirtualParamModel.findByIdAndUpdate(id, safeUpdates, {
    new: true,
  }).exec();
  assertOrThrow(updatedParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  await invalidateTenantCache(
    String(updatedParam!.externalDbId),
    updatedParam!.tableName,
    lang
  );
  return updatedParam;
};

/**
 * Elimina un VirtualParam.
 * 1. Transacción en la BD central: deleteOne + $pull de virtualParamIds.
 * 2. $unset de la columna física en la colección del tenant (best-effort, otra conexión).
 * 3. Invalida el cache del esquema dinámico.
 */
export const deleteVirtualParam = async (id: string, lang?: string) => {
  const t = getServerTexts(lang);

  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await VirtualParamModel.deleteOne({ _id: virtualParam!._id }, { session });
      await ExternalDb.updateOne(
        { _id: virtualParam!.externalDbId, 'tables.name': virtualParam!.tableName },
        { $pull: { 'tables.$.virtualParamIds': virtualParam!._id } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  // Remover la columna física en la BD del tenant (conexión distinta, sin transacción cruzada).
  try {
    const { dataModel, tenantConn, registry, collectionName } = await resolveTenantModel(
      String(virtualParam!.externalDbId),
      virtualParam!.tableName,
      lang
    );
    await dataModel.updateMany(
      {},
      { $unset: { [virtualParam!.name]: '' } },
      { strict: false }
    );
    registry.removeModel(tenantConn, collectionName);
  } catch (err) {
    console.warn(
      '[virtualParam] No se pudo limpiar la columna física del parámetro:',
      (err as Error).message
    );
  }

  return virtualParam;
};

/**
 * Genera un Excel con los datos actuales de la tabla y una columna extra para
 * que el usuario rellene el parámetro. Si el tipo tiene valores discretos
 * (category / numeric_discrete), la columna incluye validación de lista (dropdown).
 */
export const generateParameterTemplate = async (
  externalDbId: string,
  tableName: string,
  parameterName: string,
  parameterType: string,
  categories?: string[],
  discreteCount?: number,
  lang?: string
): Promise<ExcelJS.Buffer> => {
  const { table, dataModel } = await resolveTenantModel(externalDbId, tableName, lang);

  const rows = (await dataModel
    .find({})
    .limit(TEMPLATE_ROW_LIMIT)
    .lean()
    .exec()) as Record<string, unknown>[];

  const dropdownValues = buildDropdownValuesForExcel(parameterType, categories, discreteCount);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(tableName);

  const tableColumns = (table.params ?? []).map((p: IParam) => ({
    header: p.alias ?? p.name,
    key: p.name,
    width: 20,
  }));

  const parameterColumn = {
    header: parameterName,
    key: '__parameter__',
    width: 24,
  };

  sheet.columns = [...tableColumns, parameterColumn];

  // Estilo de cabecera.
  sheet.getRow(1).eachCell(cell => {
    cell.font = { bold: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE8E8FF' },
    };
  });

  // Destacar la cabecera de la columna del parámetro.
  const paramColIndex = sheet.columns.length;
  const paramHeaderCell = sheet.getRow(1).getCell(paramColIndex);
  paramHeaderCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF6B6BFF' },
  };
  paramHeaderCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };

  // Filas de datos.
  for (const row of rows) {
    const rowData: Record<string, unknown> = {};
    for (const col of tableColumns) {
      rowData[col.key] = row[col.key] ?? '';
    }
    rowData['__parameter__'] = '';
    sheet.addRow(rowData);
  }

  // Validación de dropdown en la columna del parámetro (si hay valores).
  if (dropdownValues.length > 0) {
    const formulaList = dropdownValues.map(v => `"${v}"`).join(',');
    const dataValidation: ExcelJS.DataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`"${dropdownValues.join(',')}"`],
      showErrorMessage: true,
      errorTitle: 'Valor inválido',
      error: `Seleccione una opción: ${formulaList}`,
    };

    const lastDataRow = rows.length + 1; // +1 por la cabecera
    for (let r = 2; r <= lastDataRow; r++) {
      sheet.getRow(r).getCell(paramColIndex).dataValidation = dataValidation;
    }
  }

  return workbook.xlsx.writeBuffer();
};

/**
 * Inicia el procesamiento de un archivo Excel para poblar un VirtualParam.
 * Valida que exista y devuelve el VirtualParam con estado running/error.
 */
export const startExcelUpload = async (
  virtualParamId: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  return processExcelUpload(virtualParamId, excelBuffer, lang);
};

/**
 * Procesa el Excel y devuelve el VirtualParam actualizado con status running/error.
 * Hace bulkWrite sobre la colección de datos del tenant emparejando por la clave única.
 */
async function processExcelUpload(
  virtualParamId: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string
): Promise<VirtualParam> {
  const t = getServerTexts(lang);

  try {
    const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
    assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

    const { table, dataModel, tenantConn, registry, collectionName } = await resolveTenantModel(
      String(virtualParam!.externalDbId),
      virtualParam!.tableName,
      lang
    );

    // Buscar el campo clave única de la tabla.
    const uniqueKeyParam = table.params?.find(p => p.isKey === true);
    assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(virtualParam!.tableName));

    // Parsear el Excel.
    const workbook = await loadWorkbookFromBuffer(excelBuffer);
    const worksheet = workbook.worksheets[0];
    assertOrThrow(worksheet, 400, t.VIRTUALPARAM_EXCEL_NO_SHEETS);

    const columnIndex = getColumnIndexByName(worksheet, virtualParam!.name);
    assertOrThrow(
      columnIndex !== undefined,
      400,
      t.VIRTUALPARAM_EXCEL_COLUMN_NOT_FOUND(virtualParam!.name)
    );

    const uniqueKeyColumnIndex = getColumnIndexByName(worksheet, uniqueKeyParam!.name);
    assertOrThrow(
      uniqueKeyColumnIndex !== undefined,
      400,
      t.VIRTUALPARAM_EXCEL_KEY_COLUMN_NOT_FOUND(uniqueKeyParam!.name)
    );

    // Construir operaciones bulkWrite validando cada valor.
    const operations: Parameters<typeof dataModel.bulkWrite>[0] = [];
    const invalidRows: number[] = [];
    const emptyRows: number[] = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;

      const uniqueKeyValue = row.getCell(uniqueKeyColumnIndex!).value;
      const paramValue = row.getCell(columnIndex!).value;

      // Saltar filas sin clave única (filas en blanco reales).
      if (
        uniqueKeyValue === null ||
        uniqueKeyValue === undefined ||
        getExcelCellText(uniqueKeyValue) === ''
      ) {
        return;
      }

      // Un valor vacío en la columna del parámetro es inválido: la columna debe
      // estar completamente poblada para poder importarse.
      if (getExcelCellText(paramValue) === '') {
        emptyRows.push(rowNumber);
        return;
      }

      // Validar que el valor cumple las restricciones de tipo del parámetro.
      if (
        !isValidExcelCellValue(
          paramValue,
          virtualParam!.parameterType,
          virtualParam!.categories,
          virtualParam!.discreteCount
        )
      ) {
        invalidRows.push(rowNumber);
        return;
      }

      operations.push({
        updateOne: {
          filter: { [uniqueKeyParam!.name]: uniqueKeyValue },
          update: { $set: { [virtualParam!.name]: paramValue } },
          upsert: false,
        },
      });
    });

    // Filas con celdas vacías en la columna del parámetro: no se permite importar.
    if (emptyRows.length > 0) {
      const sample = emptyRows.slice(0, 5).join(', ');
      const more = emptyRows.length > 5 ? ` y ${emptyRows.length - 5} más` : '';
      throw { status: 400, message: t.VIRTUALPARAM_EXCEL_EMPTY_VALUES(sample + more) };
    }

    if (invalidRows.length > 0) {
      const sample = invalidRows.slice(0, 5).join(', ');
      const more = invalidRows.length > 5 ? ` y ${invalidRows.length - 5} más` : '';
      throw { status: 400, message: t.VIRTUALPARAM_EXCEL_INVALID_VALUES(sample + more) };
    }

    assertOrThrow(operations.length > 0, 400, t.VIRTUALPARAM_EXCEL_NO_VALID_VALUES);

    // strict:false para permitir escribir la columna del parámetro enriquecido, que aún
    // no forma parte de table.params y sería descartada por el esquema estricto (dejando
    // un $set vacío -> "Update document requires atomic operators").
    await dataModel.bulkWrite(operations, { strict: false });

    const finalParam = await VirtualParamModel.findByIdAndUpdate(
      virtualParamId,
      { status: 'running', errorMessage: undefined },
      { new: true }
    ).exec();

    registry.removeModel(tenantConn, collectionName);
    return finalParam!;
  } catch (err) {
    const errorMsg =
      (err as { message?: string })?.message || 'Error desconocido al procesar el Excel';
    const errorParam = await VirtualParamModel.findByIdAndUpdate(
      virtualParamId,
      { status: 'error', errorMessage: errorMsg },
      { new: true }
    ).exec();
    console.error(`[virtualParam] Error procesando Excel para ${virtualParamId}:`, errorMsg);
    assertOrThrow(errorParam, 404, t.VIRTUALPARAM_NOT_FOUND);
    return errorParam!;
  }
}
