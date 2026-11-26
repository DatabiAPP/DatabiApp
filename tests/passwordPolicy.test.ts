import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PASSWORD_MAX_BYTES,
  checkPassword,
  passwordStrength,
  type PasswordRule,
} from '@ikxvxn/databi-sharedtypes';

const failed = (password: string, context = {}) => checkPassword(password, context).failed;
const assertFails = (password: string, rule: PasswordRule, context = {}) =>
  assert.ok(failed(password, context).includes(rule), `"${password}" debería fallar ${rule}; falló: [${failed(password, context)}]`);

test('acepta contraseñas robustas', () => {
  const good = [
    'Vq7#mR2!pLw9', // 12, 4 clases, aleatoria
    'Zorro-Azul-Luna-84',
    'correct horse battery staple', // frase larga en minúsculas: 16+ no exige mezcla de clases
    'mi gato come pescado fresco todos los viernes',
    'Tn8$kQ4mZ!xW2vBc',
    'Ñandú-Cielo#Rápido9',
  ];
  for (const password of good) {
    assert.deepEqual(failed(password), [], password);
  }
});

test('longitud mínima de 12 caracteres', () => {
  assertFails('Vq7#mR2!p', 'min_length');
  assertFails('', 'min_length');
  assert.ok(!failed('Vq7#mR2!pLw9').includes('min_length'));
});

test('máximo de 72 bytes: bcrypt ignora en silencio lo que pase de ahí', () => {
  const ok72 = 'Vq7#' + 'x'.repeat(30) + 'mR2!pLw9'.repeat(4); // ASCII, 66 bytes
  assert.ok(new TextEncoder().encode(ok72).length <= PASSWORD_MAX_BYTES);
  assert.ok(!failed(ok72).includes('max_bytes'));
  assertFails('Vq7#' + 'x'.repeat(70), 'max_bytes');
  // 43 caracteres pero 83 bytes: la longitud en caracteres no basta, se cuentan bytes.
  const multibyte = 'Aa1!' + 'é'.repeat(40);
  assert.equal([...multibyte].length, 44);
  assertFails(multibyte, 'max_bytes');
});

test('rechaza caracteres de control (incluido NUL, que trunca en bcrypt)', () => {
  assertFails('Vq7#mR2!pLw9\u0000extra', 'control_chars');
  assertFails('Vq7#mR2!pLw9\n', 'control_chars');
  assert.ok(!failed('Vq7#mR2!pLw9 ').includes('control_chars'), 'el espacio es un carácter válido');
});

test('exige 3 de 4 clases de caracteres, salvo frases de 16+', () => {
  assertFails('abcdefghijkl', 'char_classes'); // 1 clase
  assertFails('Mxwvbnhgtrop', 'char_classes'); // 2 clases (mayúscula+minúscula)
  assertFails('mxwvbnhgtr12', 'char_classes'); // 2 clases
  assert.ok(!failed('Mxwvbnhgt1op').includes('char_classes')); // 3 clases
  assert.ok(!failed('mxwvbnhgtropqzjk').includes('char_classes'), '16 letras minúsculas = frase larga');
});

test('rechaza poca variedad y repeticiones', () => {
  assertFails('Zx9!Zx9!Zx9!', 'distinct_chars'); // solo 4 caracteres distintos
  assertFails('Vq7#mR2!pLwwww9', 'repeated_run');
  assertFails('aaaaaaaaaaaaA1!', 'repeated_run');
  assert.ok(!failed('Vq7#mR2!pLww9').includes('repeated_run'), 'dos iguales seguidas está bien');
});

test('rechaza secuencias y filas del teclado (en ambos sentidos)', () => {
  assertFails('Xk#123456Lpqz', 'sequence');
  assertFails('Xk#654321Lpqz', 'sequence');
  assertFails('Xk#abcdeLpq9Z', 'sequence');
  assertFails('Xk#edcbaLpq9Z', 'sequence');
  assertFails('Xk#qwertyLp9Z', 'sequence');
  assertFails('Xk#asdfgLpq9Z', 'sequence');
  assert.ok(!failed('Xk#1234Lpq9Zm').includes('sequence'), '4 seguidos no llega al umbral de 5');
});

test('rechaza contraseñas comunes, también disfrazadas ("leet")', () => {
  for (const password of ['Password123!', 'P@ssw0rd2024!', 'p4$$w0rd-2024', 'Admin#2026!!!', 'Contraseña2026!', 'Bienvenido2026!', 'iloveyou2026!!', 'Databi#2026!!']) {
    assertFails(password, 'common_password');
  }
  assert.ok(!failed('Zorro-Azul-Luna-84').includes('common_password'));
  assert.ok(!failed('correct horse battery staple').includes('common_password'));
});

test('Qwerty123456! se rechaza (secuencia + clásica)', () => {
  assert.equal(checkPassword('Qwerty123456!').ok, false);
});

test('rechaza contraseñas que contienen datos del propio usuario', () => {
  const ctx = { email: 'maria.gonzalez@acme.com', names: ['Bicicletas Costa Rica'] };
  assertFails('Gonzalez#Vq7mR2!', 'personal_info', ctx); // apellido del correo
  assertFails('Vq7#Maria.GonzalezXx', 'personal_info', ctx);
  assertFails('Vq7#Bicicletas!pLw9', 'personal_info', ctx); // nombre del negocio
  assertFails('G0nz@lez-Vq7mR2!', 'personal_info', ctx); // variante leet
  assertFails('Vq7#ACMEmR2!pLw9', 'personal_info', ctx); // dominio del correo
  assert.ok(!failed('Vq7#mR2!pLw9', ctx).includes('personal_info'));
  assert.ok(!failed('Gonzalez#Vq7mR2!').includes('personal_info'), 'sin contexto no hay datos personales');
});

test('los nombres con tildes y símbolos también se detectan', () => {
  assertFails('Vq7#Peñalosa!pLw9', 'personal_info', { names: ['Hermanos Peñalosa'] });
  assertFails('Vq7#PENALOSA!pLw9', 'personal_info', { names: ['Hermanos Peñalosa'] });
});

test('los tokens cortos del contexto (<4) no generan falsos positivos', () => {
  assert.deepEqual(failed('Vq7#mR2!pLw9xAna', { email: 'ana@acme.com' }), []);
});

test('entradas hostiles no rompen el validador', () => {
  for (const password of ['\u0000'.repeat(100), '😀'.repeat(50), 'a'.repeat(10_000), ' '.repeat(20), 'Ω≈ç√∫˜µ≤≥÷åß∂ƒ©˙∆˚¬…æ']) {
    assert.doesNotThrow(() => checkPassword(password, { email: 'x@y.com', names: ['Zeta'] }));
  }
});

test('passwordStrength: débil / aceptable / fuerte', () => {
  assert.equal(passwordStrength(''), 'weak');
  assert.equal(passwordStrength('Password123!'), 'weak');
  assert.equal(passwordStrength('Vq7#mR2!pLw9'), 'fair'); // cumple pero 12 caracteres
  assert.equal(passwordStrength('Tn8$kQ4mZ!xW2vBc'), 'strong'); // 16+ con 4 clases
  assert.equal(passwordStrength('mi gato come pescado fresco todos los viernes'), 'strong'); // frase larga
});
