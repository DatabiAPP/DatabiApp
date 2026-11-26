import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../utils/appError.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';

test('assertOrThrow no lanza cuando la condición es verdadera', () => {
  assert.doesNotThrow(() => assertOrThrow(true, 400, 'no debería lanzar'));
});

test('assertOrThrow lanza AppError con status y message cuando la condición es falsa', () => {
  assert.throws(
    () => assertOrThrow(false, 404, 'no encontrado'),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.status, 404);
      assert.equal(error.message, 'no encontrado');
      assert.equal(error.isOperational, true);
      return true;
    }
  );
});

test('assertOrThrow angosta el tipo (0 y "" también lanzan)', () => {
  assert.throws(() => assertOrThrow(0, 400, 'cero es falsy'));
  assert.throws(() => assertOrThrow('', 400, 'string vacío es falsy'));
  assert.doesNotThrow(() => assertOrThrow('ok', 400, 'no debería lanzar'));
});

test('assertOrThrow conserva el tipo de error personalizado y agrega el status', () => {
  const failure = new TypeError('formula invalida');
  assert.throws(
    () => assertOrThrow(false, 400, failure.message, () => failure),
    (error: unknown) => {
      assert.equal(error, failure);
      assert.ok(error instanceof TypeError);
      assert.equal((error as TypeError & { status: number }).status, 400);
      return true;
    }
  );
  assert.doesNotThrow(() =>
    assertOrThrow(true, 400, failure.message, () => {
      throw new Error('no debe crear un error cuando la condicion es valida');
    })
  );
});

test('asyncHandler invoca la función envuelta y no llama a next si no hay error', async () => {
  let called = false;
  const handler = asyncHandler(async () => {
    called = true;
  });

  let nextCalled = false;
  await handler({} as never, {} as never, () => {
    nextCalled = true;
  });

  assert.equal(called, true);
  assert.equal(nextCalled, false);
});

test('asyncHandler pasa los errores de promesas rechazadas a next', async () => {
  const failure = new Error('fallo simulado');
  const handler = asyncHandler(async () => {
    throw failure;
  });

  const receivedErrors: unknown[] = [];
  await new Promise<void>(resolve => {
    handler({} as never, {} as never, (error?: unknown) => {
      receivedErrors.push(error);
      resolve();
    });
  });

  assert.deepEqual(receivedErrors, [failure]);
});
