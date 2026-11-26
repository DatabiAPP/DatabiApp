import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSyncRunActivityEvents,
  buildSyncRunActivityItem,
} from '../utils/dataSourceActivityUtils.js';
import type { ActivityRun } from '../utils/dataSourceActivityUtils.js';

const startedAt = new Date('2026-11-25T12:00:00.000Z');
const completedAt = new Date('2026-11-25T12:05:00.000Z');

function createRun(overrides: Partial<ActivityRun>): ActivityRun {
  return {
    _id: '6745e36d8903d4f1b8c2a111',
    requestedBy: '6745e36d8903d4f1b8c2a222',
    trigger: 'manual',
    status: 'completed',
    startedAt,
    completedAt,
    totalTables: 2,
    completedTableCount: 2,
    failedTableCount: 0,
    totalProcessedRows: 120,
    tables: [
      { name: 'Customer', status: 'completed' },
      { name: 'Invoice', status: 'completed' },
    ],
    ...overrides,
  };
}

test('buildSyncRunActivityEvents creates start and completion activity records', () => {
  const events = buildSyncRunActivityEvents(createRun({}));

  assert.deepEqual(
    events.map(event => event.eventType),
    ['syncStarted', 'syncCompleted']
  );
  assert.equal(events[0]?.timestamp, startedAt.toISOString());
  assert.equal(events[1]?.timestamp, completedAt.toISOString());
  assert.match(events[1]?.details ?? '', /120 filas escritas/);
});

test('buildSyncRunActivityEvents includes failed tables for a partial run', () => {
  const events = buildSyncRunActivityEvents(
    createRun({
      status: 'partially_completed',
      completedTableCount: 1,
      failedTableCount: 1,
      tables: [
        { name: 'Customer', status: 'completed' },
        { name: 'Invoice', status: 'failed', errorMessage: 'timeout' },
      ],
    })
  );

  assert.deepEqual(
    events.map(event => event.eventType),
    ['syncStarted', 'syncCompleted', 'syncFailed']
  );
  assert.match(events[2]?.details ?? '', /Invoice/);
  assert.match(events[2]?.details ?? '', /Total de filas escritas: 120/);
});

test('buildSyncRunActivityEvents does not report completion for an active run', () => {
  const events = buildSyncRunActivityEvents(
    createRun({ status: 'syncing', completedAt: undefined })
  );

  assert.deepEqual(
    events.map(event => event.eventType),
    ['syncStarted']
  );
});

test('buildSyncRunActivityItem keeps a run and all its events in one history item', () => {
  const item = buildSyncRunActivityItem(
    createRun({
      status: 'partially_completed',
      completedTableCount: 1,
      failedTableCount: 1,
    })
  );

  assert.equal(item.kind, 'sync');
  if (item.kind !== 'sync') return;
  assert.equal(item.syncRunId, '6745e36d8903d4f1b8c2a111');
  assert.deepEqual(
    item.events.map(event => event.eventType),
    ['syncStarted', 'syncCompleted', 'syncFailed']
  );
});
