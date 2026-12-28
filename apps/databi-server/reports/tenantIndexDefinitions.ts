import type { IParam } from '@ikxvxn/databi-sharedtypes';
import type { IndexDirection } from 'mongoose';
import { sanitizeName } from '../utils/sanitizeUtils.js';

export type TenantIndexSpec = Readonly<Record<string, IndexDirection>>;

const BILLING_DATE_INDEXES: readonly TenantIndexSpec[] = [
  { TxnDate: 1 },
  { TxnDate: -1, Id: -1 },
];

const RAW_TABLE_INDEX_DEFINITIONS: ReadonlyArray<readonly [string, readonly TenantIndexSpec[]]> = [
  [
    'Invoice',
    [
      ...BILLING_DATE_INDEXES,
      { IsPaid: 1, BalanceRemaining: 1, TxnDate: 1 },
    ],
  ],
  ['SalesReceipt', BILLING_DATE_INDEXES],
  ['CreditMemo', BILLING_DATE_INDEXES],
  ['Bill', BILLING_DATE_INDEXES],
  ['ReceivePayment', BILLING_DATE_INDEXES],
  ['Payment', BILLING_DATE_INDEXES],
  ['CustomerPayment', BILLING_DATE_INDEXES],
  ['InvoiceLineItem', [{ InvoiceId: 1 }]],
  ['SalesReceiptLineItem', [{ SalesReceiptId: 1 }]],
  ['BillLineItem', [{ BillId: 1 }]],
  ['Items', [{ ItemType: 1, Name: 1 }, { Name: 1 }]],
  ['Customer', [{ FullName: 1 }]],
];

const INDEX_DEFINITIONS_BY_SANITIZED_TABLE = new Map<string, readonly TenantIndexSpec[]>(
  RAW_TABLE_INDEX_DEFINITIONS.map(([tableName, specs]) => [
    sanitizeName(tableName).toLowerCase(),
    specs,
  ])
);

const COLLECTION_SUFFIX_REGEX = /_[a-f0-9]{24}$/i;

export function inferTableNameFromCollection(collectionName: string): string {
  return collectionName.replace(COLLECTION_SUFFIX_REGEX, '');
}

/**
 * Returns the declarative MongoDB index definitions for a tenant table.
 * When `params` are provided, only indexes whose fields all exist on the table
 * schema are emitted so unused/origin-divergent fields never cause dead indexes.
 */
export function getTenantIndexDefinitions(
  tableOrCollectionName: string,
  params?: readonly IParam[],
  extraDateFields?: readonly string[]
): TenantIndexSpec[] {
  const normalized = sanitizeName(inferTableNameFromCollection(tableOrCollectionName)).toLowerCase();
  const baseSpecs = INDEX_DEFINITIONS_BY_SANITIZED_TABLE.get(normalized) ?? [];
  const presentFields =
    params && params.length > 0 ? new Set(params.map(param => param.name)) : null;

  const specs: TenantIndexSpec[] = [];
  const seenKeys = new Set<string>();

  const pushIfValid = (spec: TenantIndexSpec): void => {
    const fields = Object.keys(spec);
    if (!fields.length) return;
    if (presentFields && !fields.every(field => presentFields.has(field))) return;
    const signature = fields.map(field => `${field}:${String(spec[field])}`).join(',');
    if (seenKeys.has(signature)) return;
    seenKeys.add(signature);
    specs.push(spec);
  };

  for (const spec of baseSpecs) {
    pushIfValid(spec);
  }
  for (const dateField of extraDateFields ?? []) {
    const trimmed = dateField.trim();
    if (!trimmed || trimmed === 'TxnDate') continue;
    pushIfValid({ [trimmed]: 1 });
    pushIfValid({ [trimmed]: -1, Id: -1 });
  }

  return specs;
}
