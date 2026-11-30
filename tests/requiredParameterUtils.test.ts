import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  buildAnyMissingRequiredParameterCondition,
  getMissingRequiredParameterNames,
  getSelectableRequiredParameterNames,
  isMissingRequiredParameterValue,
} from '../utils/requiredParameterUtils.js';

test('only user-populatable QuickBooks defaults are selectable', () => {
  assert.equal(getSelectableRequiredParameterNames('Customer').length, 21);
  assert.equal(getSelectableRequiredParameterNames('Items').length, 9);
  assert.deepEqual(getSelectableRequiredParameterNames('Invoice'), []);
});

test('missing-value rules preserve zero and false and reject empty typed values', () => {
  for (const value of [undefined, null, '', ' \t ', [], {}]) {
    assert.equal(isMissingRequiredParameterValue(value), true);
  }
  for (const value of [0, false, '0', 'false', [0], { districtId: 1 }, new Date()]) {
    assert.equal(isMissingRequiredParameterValue(value), false);
  }

  assert.deepEqual(
    getMissingRequiredParameterNames({ alias: ' \t ', VATRate: 0, location: {} }, [
      'alias',
      'VATRate',
      'location',
    ]),
    ['alias', 'location']
  );
});

test('Mongo incomplete filter matches empty typed values but preserves zero and false', async () => {
  const mongo = await MongoMemoryServer.create();
  const connection = await mongoose.createConnection(mongo.getUri()).asPromise();

  try {
    const collection = connection.db!.collection('required_parameter_rows');
    await collection.insertMany([
      { id: 'missing' },
      { id: 'null', alias: null },
      { id: 'whitespace', alias: ' \t ' },
      { id: 'empty-array', alias: [] },
      { id: 'empty-object', alias: {}, country: false },
      { id: 'zero', alias: 'filled', country: 0 },
      { id: 'false', alias: 'filled', country: false },
    ]);

    const condition = buildAnyMissingRequiredParameterCondition(['alias', 'country']);
    assert.ok(condition);
    const rows = await collection
      .aggregate([{ $match: condition }, { $project: { _id: 0, id: 1 } }])
      .toArray();
    assert.deepEqual(
      rows.map(row => row.id).sort(),
      ['empty-array', 'empty-object', 'missing', 'null', 'whitespace']
    );
  } finally {
    await connection.close();
    await mongo.stop();
  }
});

test('incomplete-row filter has no match for an empty requirement set', () => {
  assert.equal(buildAnyMissingRequiredParameterCondition([]), undefined);
  assert.deepEqual(
    buildAnyMissingRequiredParameterCondition(['alias', 'country']),
    {
      $or: [
        {
          $or: [
            { alias: { $exists: false } },
            { alias: null },
            { alias: { $type: 'string', $regex: /^\s*$/ } },
            { alias: { $type: 'array', $size: 0 } },
            { alias: { $type: 'object', $eq: {} } },
          ],
        },
        {
          $or: [
            { country: { $exists: false } },
            { country: null },
            { country: { $type: 'string', $regex: /^\s*$/ } },
            { country: { $type: 'array', $size: 0 } },
            { country: { $type: 'object', $eq: {} } },
          ],
        },
      ],
    }
  );
});
