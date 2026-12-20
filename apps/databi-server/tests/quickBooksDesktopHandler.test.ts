import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import type { IExternalDb, ITable } from '@ikxvxn/databi-sharedtypes';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { default: quickBooksDesktopHandler } = await import(
  '../externalDbHelpers/quickBooksDesktopHandler.js'
);

test('CreditMemoLineItem uses SELECT * and preserves Skyvia pagination', async context => {
  const requests: { sql: string; nextPageToken?: string }[] = [];

  context.mock.method(axios, 'post', async (_url, body) => {
    const request = body as { sql: string; nextPageToken?: string };
    requests.push(request);
    return {
      data: {
        data: [{ Id: `line-${requests.length}` }],
        ...(requests.length === 1 ? { nextPageToken: 'page-2' } : {}),
      },
    } as never;
  });

  const db = {
    name: 'Skyvia test',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.invalid',
    auth: {},
    tables: [],
  } as IExternalDb;
  const table: ITable = {
    name: 'CreditMemoLineItem',
    params: [
      { name: 'Id', type: 'string', isKey: true },
      { name: 'Desc', type: 'string' },
    ],
    initiallySynced: false,
    progressiveSyncField: 'TimeModified',
  };

  const firstPage = await quickBooksDesktopHandler.syncTable(db, table);
  assert.equal(firstPage.data[0]?.Id, 'line-1');
  assert.equal(firstPage.nextPageToken, 'page-2');
  assert.equal(requests[0]?.sql, 'SELECT * FROM CreditMemoLineItem ORDER BY TimeModified ASC');

  const secondPage = await quickBooksDesktopHandler.syncTable(firstPage);
  assert.equal(secondPage.data[0]?.Id, 'line-2');
  assert.equal(secondPage.nextPageToken, undefined);
  assert.equal(requests[1]?.sql, requests[0]?.sql);
  assert.equal(requests[1]?.nextPageToken, 'page-2');
});

test('applies a bounded request timeout and propagates cancellation', async context => {
  let requestConfig: { timeout?: number; signal?: AbortSignal } | undefined;
  context.mock.method(axios, 'post', async (_url, _body, config) => {
    requestConfig = config as { timeout?: number; signal?: AbortSignal };
    return { data: { data: [] } } as never;
  });

  const controller = new AbortController();
  const db = {
    name: 'Skyvia timeout test',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.invalid',
    auth: {},
    tables: [],
  } as IExternalDb;
  const table: ITable = {
    name: 'ItemInventory',
    params: [{ name: 'Id', type: 'string', isKey: true }],
    initiallySynced: false,
  };

  await quickBooksDesktopHandler.syncTable(db, table, undefined, controller.signal);

  assert.ok((requestConfig?.timeout ?? 0) > 0);
  assert.equal(requestConfig?.signal, controller.signal);
});

test('reports a localized source timeout that can be retried', async context => {
  context.mock.method(axios, 'post', async () => {
    throw Object.assign(new Error('request timed out'), { code: 'ECONNABORTED' });
  });

  const db = {
    name: 'Skyvia timeout test',
    typeOfOrigin: 'quickbooks_desktop',
    endpointUrl: 'https://example.invalid',
    auth: {},
    tables: [],
  } as IExternalDb;
  const table: ITable = {
    name: 'ItemInventory',
    params: [{ name: 'Id', type: 'string', isKey: true }],
    initiallySynced: false,
  };

  await assert.rejects(
    () => quickBooksDesktopHandler.syncTable(db, table),
    (error: unknown) =>
      error instanceof Error &&
      (error as Error & { code?: string }).code === 'EXTERNAL_SOURCE_TIMEOUT' &&
      error.message.includes('fuente de datos')
  );
});
