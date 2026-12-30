import jsep from 'jsep';
import type { LogicalRuleExpression } from '@ikxvxn/databi-sharedtypes';
import { quickBooksPublicPriceExpression } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
export interface LogicalRuleCompileContext {
  databaseId: string;
  tableName: string;
  numericType?: 'double' | 'decimal';
  resolveInput?: (fieldName: string) => unknown;
  resolveCalculatedInput?: (
    fieldName: string,
    expression: unknown,
    fields: ReadonlyMap<string, LogicalRuleExpression>
  ) => unknown;
}

export class LogicalRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LogicalRuleError';
  }
}

type MongoExpression = Record<string, unknown> | string | number;

export type AggregateRuleExpression =
  | number
  | { kind: 'sum'; tableName: string; fieldName: string }
  | { kind: 'unary'; operator: '+' | '-'; argument: AggregateRuleExpression }
  | {
      kind: 'binary';
      operator: '+' | '-' | '*' | '/';
      left: AggregateRuleExpression;
      right: AggregateRuleExpression;
    };

const FIELD_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const MAX_FORMULA_LENGTH = 1000;
const MAX_EXPRESSION_DEPTH = 32;
const COMPILED_EXPRESSION_CACHE_LIMIT = 500;
const MONGO_OPERATOR_BY_SYMBOL: Record<string, string> = {
  '+': '$add',
  '-': '$subtract',
  '*': '$multiply',
};
const compiledExpressionCache = new Map<string, MongoExpression>();
const aggregateExpressionCache = new Map<string, AggregateRuleExpression>();

/** Valida tamano y sintaxis antes de generar el AST; rechaza entradas invalidas con HTTP 400. */
function parseFormula(formula: unknown): jsep.Expression {
  assertOrThrow(
    typeof formula === 'string' && formula.trim() !== '',
    400,
    getServerTexts().LOGICAL_RULE_EMPTY,
    message => new LogicalRuleError(message)
  );
  assertOrThrow(
    formula.length <= MAX_FORMULA_LENGTH,
    400,
    getServerTexts().LOGICAL_RULE_LENGTH(MAX_FORMULA_LENGTH),
    message => new LogicalRuleError(message)
  );

  try {
    return jsep(formula);
  } catch {
    assertOrThrow(
      false,
      400,
      getServerTexts().LOGICAL_RULE_SYNTAX,
      message => new LogicalRuleError(message)
    );
  }
}

/** Traduce un nodo escalar a MongoDB; limita profundidad, operadores y acceso a campos. */
function compileNode(
  node: jsep.Expression,
  depth = 0,
  resolveField?: (fieldName: string) => unknown,
  numericType: 'double' | 'decimal' = 'double',
  nullOnInvalidInput = numericType === 'decimal',
): MongoExpression {
  if (depth > MAX_EXPRESSION_DEPTH) {
    assertOrThrow(
      false,
      400,
      getServerTexts().LOGICAL_RULE_DEPTH(MAX_EXPRESSION_DEPTH),
      message => new LogicalRuleError(message)
    );
  }

  switch (node.type) {
    case 'Literal': {
      const value = (node as jsep.Literal).value;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        assertOrThrow(
          false,
          400,
          getServerTexts().LOGICAL_RULE_CONSTANT,
          message => new LogicalRuleError(message)
        );
      }
      return numericType === 'decimal'
        ? { $convert: { input: String(value), to: 'decimal' } }
        : value;
    }
    case 'Identifier': {
      const fieldName = (node as jsep.Identifier).name;
      if (!FIELD_NAME_PATTERN.test(fieldName)) {
        assertOrThrow(
          false,
          400,
          getServerTexts().LOGICAL_RULE_FIELD(fieldName),
          message => new LogicalRuleError(message)
        );
      }
      const input = resolveField ? resolveField(fieldName) : `$${fieldName}`;
      const converted = {
        $convert: {
          input:
            nullOnInvalidInput
              ? {
                  $convert: {
                    input,
                    to: 'string',
                    onError: null,
                    onNull: null,
                  },
                }
              : input,
          to: numericType,
          onError: nullOnInvalidInput ? null : 0,
          onNull: nullOnInvalidInput ? null : 0,
        },
      };
      if (numericType === 'decimal' || !nullOnInvalidInput) return converted;
      return {
        $let: {
          vars: { number: converted },
          in: {
            $cond: [
              { $and: [{ $gte: ['$$number', -Number.MAX_VALUE] }, { $lte: ['$$number', Number.MAX_VALUE] }] },
              '$$number',
              null,
            ],
          },
        },
      };
    }
    case 'UnaryExpression': {
      const unary = node as jsep.UnaryExpression;
      if (unary.operator !== '+' && unary.operator !== '-') {
        assertOrThrow(
          false,
          400,
          getServerTexts().LOGICAL_RULE_UNARY(unary.operator),
          message => new LogicalRuleError(message)
        );
      }
      const argument = compileNode(unary.argument, depth + 1, resolveField, numericType, nullOnInvalidInput);
      return unary.operator === '-' ? { $multiply: [-1, argument] } : argument;
    }
    case 'BinaryExpression': {
      const binary = node as jsep.BinaryExpression;
      if (!['+', '-', '*', '/'].includes(binary.operator)) {
        assertOrThrow(
          false,
          400,
          getServerTexts().LOGICAL_RULE_OPERATOR(binary.operator),
          message => new LogicalRuleError(message)
        );
      }
      const left = compileNode(binary.left, depth + 1, resolveField, numericType, nullOnInvalidInput);
      const right = compileNode(binary.right, depth + 1, resolveField, numericType, nullOnInvalidInput);

      if (binary.operator === '/') {
        return {
          $cond: [{ $eq: [right, 0] }, null, { $divide: [left, right] }],
        };
      }
      return { [MONGO_OPERATOR_BY_SYMBOL[binary.operator]]: [left, right] };
    }
    default:
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_NODE(node.type),
        message => new LogicalRuleError(message)
      );
  }
}

/** Construye el Composite de sumas y operaciones sin consultar datos ni resolver relaciones. */
function compileAggregateNode(node: jsep.Expression, depth = 0): AggregateRuleExpression {
  if (depth > MAX_EXPRESSION_DEPTH) {
    assertOrThrow(
      false,
      400,
      getServerTexts().LOGICAL_RULE_DEPTH(MAX_EXPRESSION_DEPTH),
      message => new LogicalRuleError(message)
    );
  }

  if (node.type === 'Literal') {
    const value = (node as jsep.Literal).value;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_CONSTANT,
        message => new LogicalRuleError(message)
      );
    }
    return value;
  }

  if (node.type === 'CallExpression') {
    const call = node as jsep.CallExpression;
    const callee = call.callee as jsep.Identifier;
    if (callee.type !== 'Identifier' || callee.name !== 'sum' || call.arguments.length !== 1) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_SUM,
        message => new LogicalRuleError(message)
      );
    }

    const argument = call.arguments[0] as jsep.MemberExpression;
    if (
      argument.type !== 'MemberExpression' ||
      argument.computed ||
      argument.object.type !== 'Identifier' ||
      argument.property.type !== 'Identifier'
    ) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_SUM_REFERENCE,
        message => new LogicalRuleError(message)
      );
    }

    const tableName = (argument.object as jsep.Identifier).name;
    const fieldName = (argument.property as jsep.Identifier).name;
    if (!FIELD_NAME_PATTERN.test(tableName) || !FIELD_NAME_PATTERN.test(fieldName)) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_SUM_FIELD,
        message => new LogicalRuleError(message)
      );
    }
    return { kind: 'sum', tableName, fieldName };
  }

  if (node.type === 'UnaryExpression') {
    const unary = node as jsep.UnaryExpression;
    if (unary.operator !== '+' && unary.operator !== '-') {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_UNARY(unary.operator),
        message => new LogicalRuleError(message)
      );
    }
    return {
      kind: 'unary',
      operator: unary.operator,
      argument: compileAggregateNode(unary.argument, depth + 1),
    };
  }

  if (node.type === 'BinaryExpression') {
    const binary = node as jsep.BinaryExpression;
    if (!['+', '-', '*', '/'].includes(binary.operator)) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_OPERATOR(binary.operator),
        message => new LogicalRuleError(message)
      );
    }
    return {
      kind: 'binary',
      operator: binary.operator as '+' | '-' | '*' | '/',
      left: compileAggregateNode(binary.left, depth + 1),
      right: compileAggregateNode(binary.right, depth + 1),
    };
  }

  assertOrThrow(
    false,
    400,
    getServerTexts().LOGICAL_RULE_AGGREGATE,
    message => new LogicalRuleError(message)
  );
}

/** Conserva expresiones independientes de los datos en un cache de tamano limitado. */
function cacheCompiledExpression(formula: string, expression: MongoExpression): void {
  if (compiledExpressionCache.size >= COMPILED_EXPRESSION_CACHE_LIMIT) {
    const oldestKey = compiledExpressionCache.keys().next().value;
    if (oldestKey !== undefined) compiledExpressionCache.delete(oldestKey);
  }
  compiledExpressionCache.set(formula, expression);
}

/** Comprueba el lenguaje permitido sin ejecutar la formula; propaga errores de validacion. */
export function validateLogicalRuleExpression(
  formula: unknown
): asserts formula is LogicalRuleExpression {
  compileNode(parseFormula(formula));
}

/** Convierte una fórmula legible a la expresión expandida que evalúa MongoDB. */
export function expandLogicalRuleExpression(
  formula: LogicalRuleExpression,
  context: LogicalRuleCompileContext
): MongoExpression {
  if (context.numericType === 'decimal' || context.resolveInput) {
    return compileNode(parseFormula(formula), 0, context.resolveInput, context.numericType);
  }
  const cached = compiledExpressionCache.get(formula);
  if (cached !== undefined) {
    compiledExpressionCache.delete(formula);
    compiledExpressionCache.set(formula, cached);
    return cached;
  }

  const expanded = compileNode(parseFormula(formula));
  cacheCompiledExpression(formula, expanded);
  return expanded;
}

/** Compila una formula escalar usando el cache compartido de expresiones. */
export function compileLogicalRule(
  formula: LogicalRuleExpression,
  context: LogicalRuleCompileContext
): MongoExpression {
  return expandLogicalRuleExpression(formula, context);
}

/** Expande dependencias calculadas de una tabla y rechaza ciclos; nunca cachea overrides de otra fuente. */
export function compileCalculatedField(
  fieldName: string,
  fields: ReadonlyMap<string, LogicalRuleExpression>,
  context: LogicalRuleCompileContext
): MongoExpression {
  if (!FIELD_NAME_PATTERN.test(fieldName)) {
    assertOrThrow(
      false,
      400,
      getServerTexts().LOGICAL_RULE_CALCULATED_FIELD(fieldName),
      message => new LogicalRuleError(message)
    );
  }
  const resolved = new Map<string, MongoExpression>();
  const visiting = new Set<string>();
  function resolveField(name: string): MongoExpression {
    const formula = fields.get(name);
    if (formula === undefined)
      return context.resolveInput ? (context.resolveInput(name) as MongoExpression) : `$${name}`;
    const cached = resolved.get(name);
    if (cached !== undefined) return cached;
    if (visiting.has(name)) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_CYCLE(`${context.tableName}.${name}`),
        message => new LogicalRuleError(message)
      );
    }
    if (visiting.size >= MAX_EXPRESSION_DEPTH) {
      assertOrThrow(
        false,
        400,
        getServerTexts().LOGICAL_RULE_DEPTH(MAX_EXPRESSION_DEPTH),
        message => new LogicalRuleError(message)
      );
    }
    visiting.add(name);
    const compiled = compileNode(
      parseFormula(formula), 0, resolveField, context.numericType,
      context.numericType === 'decimal' || (name === 'publicPrice' && formula === quickBooksPublicPriceExpression),
    );
    const expression = context.resolveCalculatedInput
      ? context.resolveCalculatedInput(name, compiled, fields) as MongoExpression
      : compiled;
    visiting.delete(name);
    resolved.set(name, expression);
    return expression;
  }
  return fields.has(fieldName) ? resolveField(fieldName) : compileLogicalRule(fieldName, context);
}

/** Valida y cachea el Composite usado para calcular y describir indicadores. */
export function compileAggregateLogicalRule(
  formula: LogicalRuleExpression
): AggregateRuleExpression {
  const cached = aggregateExpressionCache.get(formula);
  if (cached !== undefined) return cached;

  const compiled = compileAggregateNode(parseFormula(formula));
  if (aggregateExpressionCache.size >= COMPILED_EXPRESSION_CACHE_LIMIT) {
    const oldestKey = aggregateExpressionCache.keys().next().value;
    if (oldestKey !== undefined) aggregateExpressionCache.delete(oldestKey);
  }
  aggregateExpressionCache.set(formula, compiled);
  return compiled;
}

/** Devuelve referencias unicas Tabla.campo para evitar consultas repetidas de un operando. */
export function getAggregateRuleOperands(
  expression: AggregateRuleExpression
): Array<{ tableName: string; fieldName: string }> {
  if (typeof expression === 'number') return [];
  if (expression.kind === 'sum') {
    return [{ tableName: expression.tableName, fieldName: expression.fieldName }];
  }
  if (expression.kind === 'unary') return getAggregateRuleOperands(expression.argument);
  const operands = [
    ...getAggregateRuleOperands(expression.left),
    ...getAggregateRuleOperands(expression.right),
  ];
  return [
    ...new Map(
      operands.map(operand => [`${operand.tableName}.${operand.fieldName}`, operand])
    ).values(),
  ];
}

/** Expande un Composite aditivo conservando orden, signos y operandos repetidos. */
export function getAggregateSignedOperands(
  expression: AggregateRuleExpression,
  sign: 1 | -1 = 1
): Array<{ tableName: string; fieldName: string; sign: 1 | -1 }> {
  if (typeof expression === 'number') {
    assertOrThrow(false, 400, getServerTexts().LOGICAL_RULE_AGGREGATE,
      message => new LogicalRuleError(message));
  }
  if (expression.kind === 'sum') {
    return [{ tableName: expression.tableName, fieldName: expression.fieldName, sign }];
  }
  if (expression.kind === 'unary') {
    return getAggregateSignedOperands(
      expression.argument,
      expression.operator === '-' ? (sign === 1 ? -1 : 1) : sign
    );
  }
  assertOrThrow(expression.operator === '+' || expression.operator === '-', 400,
    getServerTexts().LOGICAL_RULE_AGGREGATE, message => new LogicalRuleError(message));
  return [
    ...getAggregateSignedOperands(expression.left, sign),
    ...getAggregateSignedOperands(
      expression.right,
      expression.operator === '-' ? (sign === 1 ? -1 : 1) : sign
    ),
  ];
}

/** Codifica un operando como clave interna sin colisiones entre tablas de nombre similar. */
export function getAggregateOperandKey(operand: { tableName: string; fieldName: string }): string {
  return `operand_${operand.tableName.length}_${operand.tableName}_${operand.fieldName}`;
}

/** Convierte el Composite en una expresion sobre los totales ya agrupados. */
export function compileAggregateMongoExpression(
  expression: AggregateRuleExpression,
  numericType: 'double' | 'decimal' = 'double'
): MongoExpression {
  function scalarFormula(node: AggregateRuleExpression): string {
    if (typeof node === 'number') return String(node);
    if (node.kind === 'sum') return getAggregateOperandKey(node);
    if (node.kind === 'unary') return `(${node.operator}${scalarFormula(node.argument)})`;
    return `(${scalarFormula(node.left)} ${node.operator} ${scalarFormula(node.right)})`;
  }
  return compileLogicalRule(scalarFormula(expression), {
    databaseId: 'report',
    tableName: 'aggregates',
    numericType,
  });
}

/** Genera campos calculados para un pipeline; devuelve undefined si no hay reglas. */
export function buildLogicalRuleSetStage(
  fields: ReadonlyMap<string, LogicalRuleExpression>,
  context: LogicalRuleCompileContext
): { $set: Record<string, MongoExpression> } | undefined {
  if (fields.size === 0) return undefined;

  const calculatedFields: Record<string, MongoExpression> = {};
  for (const fieldName of fields.keys()) {
    calculatedFields[fieldName] = compileCalculatedField(fieldName, fields, context);
  }

  return { $set: calculatedFields };
}
