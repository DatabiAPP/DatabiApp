import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PASSWORD_MAX_BYTES, checkPassword, passwordStrength } = require('../dist/index.js');

const failed = (password, context = {}) => checkPassword(password, context).failed;
const assertFails = (password, rule, context = {}) =>
  assert.ok(
    failed(password, context).includes(rule),
    `"${password}" debería fallar ${rule}; falló: [${failed(password, context)}]`
  );

test('acepta contraseñas robustas', () => {
  const good = [
    'Vq7#mR2!pLw9',
    'Zorro-Azul-Luna-84',
    'correct horse battery staple',
    'mi gato come pescado fresco todos los viernes',
    'Tn8$kQ4mZ!xW2vBc',
    'Ñandú-Cielo#Rápido9',
  ];
  for (const password of good) assert.deepEqual(failed(password), [], password);
});

test('aplica longitud mínima y máximo de bytes UTF-8', () => {
  assertFails('Vq7#mR2!p', 'min_length');
  assertFails('', 'min_length');

  const ok72 = 'Vq7#' + 'x'.repeat(30) + 'mR2!pLw9'.repeat(4);
  assert.ok(new TextEncoder().encode(ok72).length <= PASSWORD_MAX_BYTES);
  assert.ok(!failed(ok72).includes('max_bytes'));
  assertFails('Vq7#' + 'x'.repeat(70), 'max_bytes');
  assertFails('Aa1!' + 'é'.repeat(40), 'max_bytes');
});

test('rechaza caracteres de control', () => {
  assertFails('Vq7#mR2!pLw9\u0000extra', 'control_chars');
  assertFails('Vq7#mR2!pLw9\n', 'control_chars');
  assert.ok(!failed('Vq7#mR2!pLw9 ').includes('control_chars'));
});

test('exige clases de caracteres excepto en frases largas', () => {
  assertFails('abcdefghijkl', 'char_classes');
  assertFails('Mxwvbnhgtrop', 'char_classes');
  assertFails('mxwvbnhgtr12', 'char_classes');
  assert.ok(!failed('Mxwvbnhgt1op').includes('char_classes'));
  assert.ok(!failed('mxwvbnhgtropqzjk').includes('char_classes'));
});

test('rechaza poca variedad y repeticiones largas', () => {
  assertFails('Zx9!Zx9!Zx9!', 'distinct_chars');
  assertFails('Vq7#mR2!pLwwww9', 'repeated_run');
  assertFails('aaaaaaaaaaaaA1!', 'repeated_run');
  assert.ok(!failed('Vq7#mR2!pLww9').includes('repeated_run'));
});

test('rechaza secuencias ascendentes, descendentes y de teclado', () => {
  for (const password of [
    'Xk#123456Lpqz',
    'Xk#654321Lpqz',
    'Xk#abcdeLpq9Z',
    'Xk#edcbaLpq9Z',
    'Xk#qwertyLp9Z',
    'Xk#asdfgLpq9Z',
  ]) {
    assertFails(password, 'sequence');
  }
  assert.ok(!failed('Xk#1234Lpq9Zm').includes('sequence'));
});

test('rechaza contraseñas comunes y variantes leet', () => {
  for (const password of [
    'Password123!',
    'P@ssw0rd2024!',
    'p4$$w0rd-2024',
    'Admin#2026!!!',
    'Contraseña2026!',
    'Bienvenido2026!',
    'iloveyou2026!!',
    'Databi#2026!!',
  ]) {
    assertFails(password, 'common_password');
  }
  assert.ok(!failed('Zorro-Azul-Luna-84').includes('common_password'));
  assert.ok(!failed('correct horse battery staple').includes('common_password'));
  assert.equal(checkPassword('Qwerty123456!').ok, false);
});

test('rechaza datos personales y normaliza tildes y variantes leet', () => {
  const context = { email: 'maria.gonzalez@acme.com', names: ['Bicicletas Costa Rica'] };
  assertFails('Gonzalez#Vq7mR2!', 'personal_info', context);
  assertFails('Vq7#Maria.GonzalezXx', 'personal_info', context);
  assertFails('Vq7#Bicicletas!pLw9', 'personal_info', context);
  assertFails('G0nz@lez-Vq7mR2!', 'personal_info', context);
  assertFails('Vq7#ACMEmR2!pLw9', 'personal_info', context);
  assert.ok(!failed('Vq7#mR2!pLw9', context).includes('personal_info'));
  assert.ok(!failed('Gonzalez#Vq7mR2!').includes('personal_info'));
  assertFails('Vq7#Peñalosa!pLw9', 'personal_info', { names: ['Hermanos Peñalosa'] });
  assertFails('Vq7#PENALOSA!pLw9', 'personal_info', { names: ['Hermanos Peñalosa'] });
  assert.deepEqual(failed('Vq7#mR2!pLw9xAna', { email: 'ana@acme.com' }), []);
});

test('tolera entradas extremas y califica la fortaleza', () => {
  for (const password of [
    '\u0000'.repeat(100),
    '😀'.repeat(50),
    'a'.repeat(10_000),
    ' '.repeat(20),
    'Ω≈ç√∫˜µ≤≥÷åß∂ƒ©˙∆˚¬…æ',
  ]) {
    assert.doesNotThrow(() => checkPassword(password, { email: 'x@y.com', names: ['Zeta'] }));
  }

  assert.equal(passwordStrength(''), 'weak');
  assert.equal(passwordStrength('Password123!'), 'weak');
  assert.equal(passwordStrength('Vq7#mR2!pLw9'), 'fair');
  assert.equal(passwordStrength('Tn8$kQ4mZ!xW2vBc'), 'strong');
  assert.equal(passwordStrength('mi gato come pescado fresco todos los viernes'), 'strong');
});
