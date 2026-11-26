import assert from 'node:assert/strict';
import test from 'node:test';
import { getServerTexts } from '../i18n/index.js';
import { assertPasswordPolicy } from '../utils/passwordGuard.js';

test('Server applies the shared password policy with localized rule messages', () => {
  const texts = getServerTexts();
  assert.throws(
    () => assertPasswordPolicy('Password123!', {}, texts),
    (error: { status?: number; message?: string }) =>
      error.status === 400 &&
      error.message?.includes(texts.PASSWORD_RULES.common_password)
  );
  assert.doesNotThrow(() =>
    assertPasswordPolicy('Tn8$kQ4mZ!xW2vBc', {}, texts)
  );
});

test('Server still rejects non-string password inputs before applying policy', () => {
  assert.throws(
    () => assertPasswordPolicy({ $ne: null }, {}, getServerTexts()),
    (error: { status?: number }) => error.status === 400
  );
});
