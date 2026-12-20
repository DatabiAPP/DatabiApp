const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
require('tsconfig-paths').register({
  baseUrl: require('node:path').resolve(__dirname, '..'),
  paths: require('../tsconfig.json').compilerOptions.paths,
});

const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
  pretendToBeVisual: true,
});
for (const name of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Node', 'NodeFilter', 'MutationObserver', 'CustomEvent']) {
  globalThis[name] = name === 'window' ? window : window[name];
}
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
const { createElement } = require('react');
const { cleanup, fireEvent, render, renderHook, within } = require('@testing-library/react');
const { TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
const StepLog = require('../src/components/appModals/dataSourceModalComponents/StepLog').default;
const { useTablesFromShared } = require('../src/hooks/useTablesFromShared');
const syncErrors = require('../src/i18n').getLocaleTexts().pages.dataSources.modal.syncErrors;
const {
  retryFailedTablesSequentially,
  retryTableWithReconciliation,
} = require('../src/utils/retryFailedTablesSequentially');
afterEach(cleanup);

const timestamp = '2026-11-26T07:25:00.000Z';
const item = (id, status) => ({
  id, kind: 'sync', syncRunId: id, status, timestamp, trigger: 'manual',
  totalProcessedRows: 10, events: [{ eventType: 'syncStarted', timestamp }],
});
const props = {
  sourceKey: 'quickbooks_desktop',
  items: [
    { kind: 'event', event: { id: 'created', eventType: 'connectionCreated', timestamp } },
    item('active', 'syncing'),
    item('complete', 'completed'),
    item('failed', 'failed'),
  ],
  page: 1, totalPages: 1, tableRowsOpen: false, selectLabel: 'Ver detalle', rowsLabel: 'filas escritas',
  statusLabels: { completed: 'Completada', syncing: 'Sincronizando', failed: 'Fallida' },
  triggerLabels: { manual: 'Manual' },
  stateLabels: { completed: 'Completada', failed: 'Fallida', writing: 'Guardando' },
  errorLabel: 'Error',
  retryLabel: 'Reintentar', retryAllLabel: 'Reintentar todas las fallidas',
  retryAllProgressLabel: 'Reintentando todas las fallidas...', retryingAll: false,
  retryingTable: null,
};

test('table selection and mapping receive localized labels but keep canonical keys', () => {
  const { result } = renderHook(() => useTablesFromShared(TypeOfOriginEnum.quickbooks_desktop));
  assert.deepEqual(result.current.tables.find(table => table.key === 'Customer'), {
    key: 'Customer', label: 'Cliente',
  });
  assert.deepEqual(result.current.tables.find(table => table.key === 'Items'), {
    key: 'Items', label: 'Artículos',
  });
});

test('lists one actionable row per run after connection creation, without expanding child events', () => {
  const opened = [];
  const { getByText, getByRole, getAllByRole, queryByText } = render(createElement(StepLog, {
    ...props, onOpenDetails: id => opened.push(id),
  }));
  const heading = getByRole('heading', { name: 'Sincronizaciones' });
  assert.ok(getByText('Conexión creada').compareDocumentPosition(heading) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const rows = getAllByRole('button', { name: /Ver detalle: Sincronización/ });
  assert.equal(rows.length, 3);
  rows.forEach(row => fireEvent.click(row));
  assert.deepEqual(opened, ['active', 'complete', 'failed']);
  assert.equal(queryByText('Sincronización iniciada'), null);
});

test('source activity never displays unknown event or field keys as technical text', () => {
  const { getByText, queryByText } = render(createElement(StepLog, {
    ...props,
    items: [{
      kind: 'event',
      event: {
        id: 'unknown-event',
        eventType: 'unmapped_event_code',
        timestamp,
        changedFields: ['unmappedFieldName'],
      },
    }],
  }));
  assert.ok(getByText('Evento'));
  assert.ok(getByText('Detalles: Campo'));
  assert.equal(queryByText('unmapped_event_code'), null);
  assert.equal(queryByText('unmappedFieldName'), null);
});

test('source currency changes are identified in the activity history', () => {
  const { getByText } = render(createElement(StepLog, {
    ...props,
    items: [{
      kind: 'event',
      event: { id: 'currency', eventType: 'configUpdated', timestamp, changedFields: ['homeCurrency'] },
    }],
  }));
  assert.ok(getByText(/Detalles: moneda local/));
});

test('the open dialog applies each new table count and then shows the final mixed outcome', () => {
  const run = {
    id: 'active', status: 'syncing', trigger: 'manual', startedAt: timestamp,
    completedTableCount: 1, totalTables: 2, totalProcessedRows: 45,
    tables: [
      { name: 'Customer', status: 'completed', processedRows: 40 },
      { name: 'Invoice', status: 'writing', processedRows: 5 },
    ],
  };
  const opened = [];
  const retried = [];
  const view = (selectedRun, overrides = {}) => createElement(StepLog, {
    ...props, detailsOpen: true, selectedRun, polledRun: selectedRun,
    onOpenTableRows: (...args) => opened.push(args),
    onRetry: table => retried.push(table),
    ...overrides,
  });
  const { getByRole, rerender } = render(view(run));
  const dialog = within(getByRole('dialog', { name: 'Sincronización en curso' }));
  assert.ok(dialog.getByText(/^Guardando · 5 filas escritas\b/));
  fireEvent.click(dialog.getByRole('button', { name: 'Ver filas nuevas: Cliente' }));
  assert.deepEqual(opened, [[run.id, 'Customer']]);
  rerender(view({ ...run, tables: [run.tables[0], { ...run.tables[1], processedRows: 19 }] }));
  assert.ok(dialog.getByText(/^Guardando · 19 filas escritas\b/));
  rerender(view({
    ...run, status: 'failed', completedAt: timestamp,
    tables: [run.tables[0], { ...run.tables[1], status: 'failed', processedRows: 19 }],
  }));
  const result = within(getByRole('dialog', { name: 'Detalles de sincronización' }));
  assert.ok(result.getByText(/^Completada · 40 filas escritas\b/));
  assert.ok(result.getByText(/^Fallida · 19 filas escritas\b/));
  fireEvent.click(result.getByRole('button', { name: 'Reintentar' }));
  assert.deepEqual(retried, ['Invoice']);
  rerender(view(run, { tableRowsOpen: true, selectedTableName: 'Customer' }));
  assert.ok(getByRole('dialog', { name: 'Filas nuevas · Cliente' }));
});

test('sync history explains failures without exposing legacy HTTP messages or unknown phases', () => {
  const retried = [];
  const { getByRole } = render(createElement(StepLog, {
    ...props,
    detailsOpen: true,
    onRetry: table => retried.push(table),
    selectedRun: {
      id: 'failed', status: 'failed', trigger: 'manual', startedAt: timestamp,
      completedTableCount: 0, totalTables: 2, totalProcessedRows: 0,
      errorSummary: 'Raw provider diagnostic',
      tables: [
        { name: 'Customer', status: 'failed', phase: 'unknown', processedRows: 0,
          errorMessage: 'Request failed with status code 400' },
        { name: 'Invoice', status: 'failed', phase: 'unknown', processedRows: 0,
          errorCode: 'SYNC_INTERRUPTED' },
      ],
    },
  }));
  const dialog = within(getByRole('dialog', { name: 'Detalles de sincronización' }));
  assert.ok(dialog.getByText(`Error: ${syncErrors.requestRejected}`));
  assert.ok(dialog.getByText('Cliente'));
  assert.ok(dialog.getByText(`Error: ${syncErrors.interrupted}`));
  assert.ok(dialog.getByText(`Error: ${syncErrors.runFailed}`));
  assert.equal(dialog.queryByText(/Request failed|Raw provider diagnostic|unknown/), null);
  fireEvent.click(dialog.getAllByRole('button', { name: 'Reintentar', exact: true })[0]);
  assert.deepEqual(retried, ['Customer']);
});

test('retrying all runs one table at a time and continues after an individual failure', async () => {
  const started = [];
  let running = 0;
  let maxRunning = 0;
  const result = await retryFailedTablesSequentially(
    ['Clientes', 'Facturas', 'Artículos'],
    async tableName => {
      started.push(tableName);
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise(resolve => setTimeout(resolve, 1));
      running -= 1;
      return tableName === 'Facturas' ? 'failed' : 'completed';
    }
  );
  assert.deepEqual(started, ['Clientes', 'Facturas', 'Artículos']);
  assert.equal(maxRunning, 1);
  assert.deepEqual(result.completed, ['Clientes', 'Artículos']);
  assert.deepEqual(result.failed, ['Facturas']);
});

test('retrying all stops if an attempt has an unresolved error', async () => {
  const started = [];
  const result = await retryFailedTablesSequentially(
    ['Clientes', 'Facturas'],
    async tableName => {
      started.push(tableName);
      throw new Error('Unconfirmed attempt');
    }
  );
  assert.deepEqual(started, ['Clientes']);
  assert.equal(result.stoppedAt, 'Clientes');
  assert.equal(result.error.message, 'Unconfirmed attempt');
});

test('a retry HTTP error is treated as success when persisted run shows the table completed', async () => {
  const run = {
    id: 'run', status: 'partially_completed',
    tables: [{ name: 'Clientes', status: 'failed', attempt: 1 }],
  };
  let polls = 0;
  const outcome = await retryTableWithReconciliation({
    run,
    tableName: 'Clientes',
    retryRequest: async () => { throw new Error('500 Internal Server Error'); },
    fetchRun: async () => {
      polls += 1;
      return {
        ...run,
        status: 'completed',
        tables: [{ name: 'Clientes', status: 'completed', attempt: 2 }],
      };
    },
    waitForNextPoll: async () => {},
    maxPolls: 3,
    tableNotFoundMessage: 'Missing table',
    unconfirmedMessage: 'Unconfirmed',
  });
  assert.equal(outcome, 'completed');
  assert.equal(polls, 1);
});

test('an accepted asynchronous retry waits for the persisted completion', async () => {
  const run = {
    id: 'run', status: 'partially_completed',
    tables: [{ name: 'Clientes', status: 'failed', attempt: 1 }],
  };
  let polls = 0;
  const outcome = await retryTableWithReconciliation({
    run,
    tableName: 'Clientes',
    retryRequest: async () => 'started',
    fetchRun: async () => {
      polls += 1;
      return {
        ...run,
        status: 'completed',
        tables: [{ name: 'Clientes', status: 'completed', attempt: 2 }],
      };
    },
    waitForNextPoll: async () => {},
    maxPolls: 3,
    tableNotFoundMessage: 'Missing table',
    unconfirmedMessage: 'Unconfirmed',
  });
  assert.equal(outcome, 'completed');
  assert.equal(polls, 1);
});

test('shows retry-all only when multiple tables failed', () => {
  const failedRun = {
    id: 'failed', status: 'failed', trigger: 'manual', startedAt: timestamp,
    completedTableCount: 0, totalTables: 2, totalProcessedRows: 0,
    tables: [
      { name: 'Clientes', status: 'failed', processedRows: 0 },
      { name: 'Facturas', status: 'failed', processedRows: 0 },
    ],
  };
  let retryAllCount = 0;
  const { getByRole } = render(createElement(StepLog, {
    ...props,
    detailsOpen: true,
    selectedRun: failedRun,
    onRetryAll: () => { retryAllCount += 1; },
  }));
  fireEvent.click(getByRole('button', { name: 'Reintentar todas las fallidas' }));
  assert.equal(retryAllCount, 1);
});
