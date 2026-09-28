import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLogicalRuleSetStage,
  compileLogicalRule,
  expandLogicalRuleExpression,
  LogicalRuleError,
} from '../utils/logicalRuleCompiler.js';

const context = { databaseId: 'db-1', tableName: 'ItemInventory' };
const numericField = (name: string) => ({
  $convert: { input: `$${name}`, to: 'double', onError: 0, onNull: 0 },
});

test('compila una fórmula matemática respetando precedencia y paréntesis', () => {
  assert.deepEqual(compileLogicalRule('SalesPrice * (1 + clientMargin / 100)', context), {
    $multiply: [
      numericField('SalesPrice'),
      {
        $add: [
          1,
          {
            $cond: [
              { $eq: [100, 0] },
              null,
              { $divide: [numericField('clientMargin'), 100] },
            ],
          },
        ],
      },
    ],
  });
});

test('construye una etapa $set para campos calculados', () => {
  assert.deepEqual(
    buildLogicalRuleSetStage(
      new Map([
        ['totalQuantity', 'QuantityOnHand + QuantityOnOrder'],
        ['publicPrice', 'SalesPrice * (1 + clientMargin / 100)'],
      ]),
      context
    ),
    {
      $set: {
        totalQuantity: {
          $add: [numericField('QuantityOnHand'), numericField('QuantityOnOrder')],
        },
        publicPrice: {
          $multiply: [
            numericField('SalesPrice'),
            {
              $add: [
                1,
                {
                  $cond: [
                    { $eq: [100, 0] },
                    null,
                    { $divide: [numericField('clientMargin'), 100] },
                  ],
                },
              ],
            },
          ],
        },
      },
    }
  );
});

test('rechaza sintaxis y nodos fuera del lenguaje matemático permitido', () => {
  assert.throws(() => compileLogicalRule('SalesPrice +', context), LogicalRuleError);
  assert.throws(() => compileLogicalRule('Math.max(SalesPrice, 1)', context), LogicalRuleError);
  assert.throws(() => compileLogicalRule('SalesPrice > 0', context), LogicalRuleError);
  assert.throws(() => compileLogicalRule('"texto" + 1', context), LogicalRuleError);
});

test('protege divisiones entre cero y soporta signo negativo', () => {
  assert.deepEqual(compileLogicalRule('-Balance / divisor', context), {
    $cond: [
      { $eq: [numericField('divisor'), 0] },
      null,
      {
        $divide: [
          { $multiply: [-1, numericField('Balance')] },
          numericField('divisor'),
        ],
      },
    ],
  });
});

test('normaliza campos faltantes, nulos o no numéricos a cero', () => {
  assert.deepEqual(compileLogicalRule('QuantityOnHand + QuantityOnOrder', context), {
    $add: [numericField('QuantityOnHand'), numericField('QuantityOnOrder')],
  });
});

test('reutiliza la expresión expandida desde cache', () => {
  const first = expandLogicalRuleExpression('QuantityOnHand + QuantityOnOrder', context);
  const second = expandLogicalRuleExpression('QuantityOnHand + QuantityOnOrder', context);
  assert.strictEqual(second, first);
});