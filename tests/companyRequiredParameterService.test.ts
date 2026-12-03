import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { Company } = await import('../models/companyModel.js');
const {
  getCompanyRequiredParameterConfigs,
  saveCompanyRequiredParameters,
} = await import('../services/companyRequiredParameterService.js');

test('company required parameters save, read, and clear rules for one company/table', async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri(), { dbName: 'required_parameter_config' });

  try {
    const company = await Company.create({ name: 'Required Parameter Company' });
    const actorId = new mongoose.Types.ObjectId().toString();
    const companyId = String(company._id);

    const saved = await saveCompanyRequiredParameters(
      actorId,
      companyId,
      'Customer',
      ['personalId', 'alias']
    );
    assert.deepEqual(saved.parameterNames, ['personalId', 'alias']);
    assert.deepEqual(saved.unsupportedParameterNames, []);
    assert.equal(saved.updatedBy, actorId);
    assert.ok(saved.updatedAt);

    const configs = await getCompanyRequiredParameterConfigs(companyId);
    assert.equal(configs.length, 1);
    assert.deepEqual(configs[0].parameterNames, ['personalId', 'alias']);

    const cleared = await saveCompanyRequiredParameters(actorId, companyId, 'Customer', []);
    assert.deepEqual(cleared.parameterNames, []);
    assert.deepEqual(
      (await getCompanyRequiredParameterConfigs(companyId))[0].parameterNames,
      []
    );
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
});

test('company required parameters reject unknown tables and ineligible calculated parameters', async () => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri(), { dbName: 'required_parameter_validation' });

  try {
    const company = await Company.create({ name: 'Required Parameter Validation Company' });
    const actorId = new mongoose.Types.ObjectId().toString();
    const companyId = String(company._id);

    await assert.rejects(
      saveCompanyRequiredParameters(actorId, companyId, 'UnknownTable', []),
      (error: { status?: number }) => error.status === 400
    );
    await assert.rejects(
      saveCompanyRequiredParameters(actorId, companyId, 'Invoice', ['invoiceBilling']),
      (error: { status?: number }) => error.status === 400
    );
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
});
