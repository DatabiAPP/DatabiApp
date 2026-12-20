const assert = require('node:assert/strict');
const { test } = require('node:test');

require('ts-node').register({
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});

const { getLocaleTexts } = require('../src/i18n');
const { checkPassword } = require('@ikxvxn/databi-sharedtypes');

test('authentication flows have non-empty localized text', () => {
  const { pages, common } = getLocaleTexts();
  const expectedKeys = {
    resetPassword: [
      'title', 'password', 'confirmPassword', 'submit', 'submitting', 'missingToken',
      'successTitle', 'successDescription', 'goToLogin', 'errorTitle', 'requestNew',
    ],
    forgotPassword: [
      'title', 'subtitle', 'emailLabel', 'submit', 'submitting', 'back',
      'sentTitle', 'sentDescription', 'spamHint', 'failed',
    ],
    verifyEmail: [
      'verifying', 'missingToken', 'successTitle', 'successDescription',
      'goToLogin', 'errorTitle', 'requestNew', 'emailPlaceholder',
    ],
    verifyNotice: ['title', 'spamHint', 'backToLogin', 'resend', 'resending', 'resent', 'resendFailed'],
  };

  for (const [section, keys] of Object.entries(expectedKeys)) {
    for (const key of keys) {
      assert.equal(typeof pages[section]?.[key], 'string', `${section}.${key}`);
      assert.ok(pages[section][key].trim().length > 0, `${section}.${key}`);
    }
  }

  assert.ok(pages.verifyNotice.description('persona@example.com').includes('persona@example.com'));
  assert.ok(pages.verifyNotice.resendIn(60).includes('60'));
  assert.ok(pages.login.errors.emailNotVerified.trim());
  assert.ok(pages.login.errors.resendVerification.trim());
  assert.equal(common.unknownCurrency, 'Moneda desconocida');
});

test('password strength and every rejected rule have localized text', () => {
  const { passwordHint, passwordStrength, passwordRules } = getLocaleTexts().pages.register.step3;
  assert.ok(passwordHint.trim());
  for (const key of ['label', 'weak', 'fair', 'strong']) {
    assert.ok(passwordStrength[key].trim(), key);
  }

  const samples = [
    '', 'a'.repeat(73), 'Abc\u0000def123!xyz', 'abcdefghijklmnop',
    'MiPassword2026!!', 'NegocioEjemplo!79',
  ];
  const failedRules = new Set(samples.flatMap(password =>
    checkPassword(password, { names: ['NegocioEjemplo'] }).failed));
  assert.equal(failedRules.size, 9);
  for (const rule of failedRules) {
    assert.equal(typeof passwordRules[rule], 'string', rule);
    assert.ok(passwordRules[rule].trim(), rule);
  }
});
