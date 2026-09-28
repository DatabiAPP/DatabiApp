import assert from 'node:assert/strict';
import test from 'node:test';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';

test('assertOrThrow no lanza cuando la condición es verdadera', () => {
  assert.doesNotThrow(() => assertOrThrow(true, 400, 'no debería lanzar'));
});

test('assertOrThrow lanza un objeto con status y message cuando la condición es falsa', () => {
  assert.throws(
    () => assertOrThrow(false, 404, 'no encontrado'),
    (error: unknown) => {
      assert.deepEqual(error, { status: 404, message: 'no encontrado' });
      return true;
    }
  );
});

test('assertOrThrow angosta el tipo (0 y "" también lanzan)', () => {
  assert.throws(() => assertOrThrow(0, 400, 'cero es falsy'));
  assert.throws(() => assertOrThrow('', 400, 'string vacío es falsy'));
  assert.doesNotThrow(() => assertOrThrow('ok', 400, 'no debería lanzar'));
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
