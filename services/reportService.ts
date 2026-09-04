import { Types } from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getTableOrThrow } from './externalDbService.js';
import { getServerTexts } from '../i18n/index.js';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';

const REPORT_EXTERNAL_DB_ID = '6a892d05836908e566a2227a';

export interface InvoiceReportQuery {
  startDate: string;
  endDate: string;
}

export interface InvoiceReportRow {
  customerName: string;
  subtotal: number;
  iva: number;
  total: number;
}

function parseDate(value: string, fieldName: string, lang?: string): Date {
  const t = getServerTexts(lang);
  assertOrThrow(/^\d{4}-\d{2}-\d{2}$/.test(value), 400, t.REPORT_DATE_FORMAT(fieldName));
  const date = new Date(`${value}T00:00:00.000Z`);
  assertOrThrow(!Number.isNaN(date.getTime()), 400, t.REPORT_DATE_INVALID(fieldName));
  return date;
}

export async function getInvoiceReport(
  query: InvoiceReportQuery,
  lang?: string
): Promise<{ data: InvoiceReportRow[]; filters: InvoiceReportQuery }> {
  const t = getServerTexts(lang);

  const startDate = parseDate(query.startDate, 'startDate', lang);
  const endDate = parseDate(query.endDate, 'endDate', lang);
  assertOrThrow(startDate <= endDate, 400, t.REPORT_DATE_RANGE_INVALID);

  const externalDb = (await ExternalDb.findOne({
    _id: new Types.ObjectId(REPORT_EXTERNAL_DB_ID),
  })
    .lean()
    .exec()) as IExternalDb | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);

  const table = getTableOrThrow(externalDb, 'Invoice');
  const company = await Company.findById(externalDb.companyId).select('dataDbName').lean().exec();
  assertOrThrow(company?.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  const tenantConn = getTenantConnection(company.dataDbName as string);
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    'Invoice',
    REPORT_EXTERNAL_DB_ID
  );
  const InvoiceModel = DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConn,
    collectionName,
    table.params
  );

  const endExclusive = new Date(endDate);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  const data = await InvoiceModel.aggregate<InvoiceReportRow>([
    {
      $match: {
        TxnDate: { $gte: startDate, $lt: endExclusive },
      },
    },
    {
      $group: {
        _id: '$CustomerName',
        subtotal: {
          $sum: {
            $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 },
          },
        },
        iva: {
          $sum: {
            $multiply: [
              { $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 } },
              {
                $divide: [
                  {
                    $convert: { input: '$SalesTaxPercentage', to: 'double', onError: 0, onNull: 0 },
                  },
                  100,
                ],
              },
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        customerName: { $ifNull: ['$_id', 'Sin cliente'] },
        subtotal: 1,
        iva: 1,
        total: { $add: ['$subtotal', '$iva'] },
      },
    },
    { $sort: { customerName: 1 } },
  ]).exec();

  return { data, filters: query };
}

export { REPORT_EXTERNAL_DB_ID };
