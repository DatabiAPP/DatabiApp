import jsep from 'jsep';
import type { LogicalRuleExpression } from '@ikxvxn/databi-sharedtypes';

export interface LogicalRuleCompileContext {
  databaseId: string;
  tableName: string;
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

function parseFormula(formula: unknown): jsep.Expression {
  if (typeof formula !== 'string' || formula.trim() === '') {
    throw new LogicalRuleError('La expresión debe ser una fórmula no vacía');
  }
  if (formula.length > MAX_FORMULA_LENGTH) {
    throw new LogicalRuleError(`La fórmula excede el máximo de ${MAX_FORMULA_LENGTH} caracteres`);
  }

  try {
    return jsep(formula);
  } catch {
    throw new LogicalRuleError('La fórmula matemática no tiene una sintaxis válida');
  }
}

function compileNode(node: jsep.Expression, depth = 0): MongoExpression {
  if (depth > MAX_EXPRESSION_DEPTH) {
    throw new LogicalRuleError(`La regla excede la profundidad máxima de ${MAX_EXPRESSION_DEPTH}`);
  }

  switch (node.type) {
    case 'Literal': {
      const value = (node as jsep.Literal).value;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new LogicalRuleError('Las constantes de la fórmula deben ser números finitos');
      }
      return value;
    }
    case 'Identifier': {
      const fieldName = (node as jsep.Identifier).name;
      if (!FIELD_NAME_PATTERN.test(fieldName)) {
        throw new LogicalRuleError(`Nombre de campo inválido: ${fieldName}`);
      }
      return {
        $convert: {
          input: `$${fieldName}`,
          to: 'double',
          onError: 0,
          onNull: 0,
        },
      };
    }
    case 'UnaryExpression': {
      const unary = node as jsep.UnaryExpression;
      if (unary.operator !== '+' && unary.operator !== '-') {
        throw new LogicalRuleError(`Operador unario no soportado: ${unary.operator}`);
      }
      const argument = compileNode(unary.argument, depth + 1);
      return unary.operator === '-' ? { $multiply: [-1, argument] } : argument;
    }
    case 'BinaryExpression': {
      const binary = node as jsep.BinaryExpression;
      if (!['+', '-', '*', '/'].includes(binary.operator)) {
        throw new LogicalRuleError(`Operador no soportado: ${binary.operator}`);
      }
      const left = compileNode(binary.left, depth + 1);
      const right = compileNode(binary.right, depth + 1);

      if (binary.operator === '/') {
        return {
          $cond: [{ $eq: [right, 0] }, null, { $divide: [left, right] }],
        };
      }
      return { [MONGO_OPERATOR_BY_SYMBOL[binary.operator]]: [left, right] };
    }
    default:
      throw new LogicalRuleError(`Elemento no soportado en la fórmula: ${node.type}`);
  }
}

function compileAggregateNode(node: jsep.Expression, depth = 0): AggregateRuleExpression {
  if (depth > MAX_EXPRESSION_DEPTH) {
    throw new LogicalRuleError(`La regla excede la profundidad máxima de ${MAX_EXPRESSION_DEPTH}`);
  }

  if (node.type === 'Literal') {
    const value = (node as jsep.Literal).value;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new LogicalRuleError('Las constantes de la fórmula deben ser números finitos');
    }
    return value;
  }

  if (node.type === 'CallExpression') {
    const call = node as jsep.CallExpression;
    const callee = call.callee as jsep.Identifier;
    if (callee.type !== 'Identifier' || callee.name !== 'sum' || call.arguments.length !== 1) {
      throw new LogicalRuleError('Solo se admite sum(Tabla.campo)');
    }

    const argument = call.arguments[0] as jsep.MemberExpression;
    if (
      argument.type !== 'MemberExpression' ||
      argument.computed ||
      argument.object.type !== 'Identifier' ||
      argument.property.type !== 'Identifier'
    ) {
      throw new LogicalRuleError('sum debe recibir una referencia Tabla.campo');
    }

    const tableName = (argument.object as jsep.Identifier).name;
    const fieldName = (argument.property as jsep.Identifier).name;
    if (!FIELD_NAME_PATTERN.test(tableName) || !FIELD_NAME_PATTERN.test(fieldName)) {
      throw new LogicalRuleError('La referencia de sum contiene un nombre inválido');
    }
    return { kind: 'sum', tableName, fieldName };
  }

  if (node.type === 'UnaryExpression') {
    const unary = node as jsep.UnaryExpression;
    if (unary.operator !== '+' && unary.operator !== '-') {
      throw new LogicalRuleError(`Operador unario no soportado: ${unary.operator}`);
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
      throw new LogicalRuleError(`Operador no soportado: ${binary.operator}`);
    }
    return {
      kind: 'binary',
      operator: binary.operator as '+' | '-' | '*' | '/',
      left: compileAggregateNode(binary.left, depth + 1),
      right: compileAggregateNode(binary.right, depth + 1),
    };
  }

  throw new LogicalRuleError(
    'Las expresiones agregadas solo admiten números, operaciones y sum(Tabla.campo)'
  );
}

function cacheCompiledExpression(formula: string, expression: MongoExpression): void {
  if (compiledExpressionCache.size >= COMPILED_EXPRESSION_CACHE_LIMIT) {
    const oldestKey = compiledExpressionCache.keys().next().value;
    if (oldestKey !== undefined) compiledExpressionCache.delete(oldestKey);
  }
  compiledExpressionCache.set(formula, expression);
}

export function validateLogicalRuleExpression(
  formula: unknown
): asserts formula is LogicalRuleExpression {
  compileNode(parseFormula(formula));
}

/** Convierte una fórmula legible a la expresión expandida que evalúa MongoDB. */
export function expandLogicalRuleExpression(
  formula: LogicalRuleExpression,
  _context: LogicalRuleCompileContext
): MongoExpression {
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

export function compileLogicalRule(
  formula: LogicalRuleExpression,
  context: LogicalRuleCompileContext
): MongoExpression {
  return expandLogicalRuleExpression(formula, context);
}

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

export function buildLogicalRuleSetStage(
  fields: ReadonlyMap<string, LogicalRuleExpression>,
  context: LogicalRuleCompileContext
): { $set: Record<string, MongoExpression> } | undefined {
  if (fields.size === 0) return undefined;

  const calculatedFields: Record<string, MongoExpression> = {};
  for (const [fieldName, formula] of fields) {
    if (!FIELD_NAME_PATTERN.test(fieldName)) {
      throw new LogicalRuleError(`Nombre de campo calculado inválido: ${fieldName}`);
    }
    calculatedFields[fieldName] = compileLogicalRule(formula, context);
  }

  return { $set: calculatedFields };
}
