// Política de contraseñas. Módulo SIN dependencias, con una copia IDÉNTICA en:
//   DATABI-Server/utils/passwordPolicy.ts   (autoridad: la que decide)
//   DATABI-Client/src/lib/passwordPolicy.ts (misma lógica, para la guía en el formulario)
// Si se cambia uno hay que cambiar el otro (se pueden comparar con un hash). Cuando se pueda
// publicar @ikxvxn/databi-sharedtypes, este archivo debería vivir allí. Ver docs/PASSWORD_POLICY.md.
//
// Devuelve CÓDIGOS de regla, no textos: cada lado los traduce con su propio i18n.
//
// Criterios (alineados con NIST SP 800-63B y OWASP ASVS):
//  - Longitud mínima 12 y máxima de 72 bytes (bcrypt ignora en silencio lo que pase de 72).
//  - Mezcla de 3 de 4 clases de caracteres, salvo en frases largas (16+), que ya son fuertes.
//  - Rechaza contraseñas comunes o predecibles (incluidas las variantes "leet": P@ssw0rd).
//  - Rechaza secuencias, repeticiones y poca variedad de caracteres.
//  - Rechaza contraseñas que contengan datos del propio usuario (correo, nombre del negocio).

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_PASSPHRASE_LENGTH = 16;
export const PASSWORD_MAX_BYTES = 72;

const MIN_DISTINCT_CHARS = 6;
const MIN_CLASSES = 3;
const MAX_RUN = 3; // más de 3 iguales seguidos (aaaa) se rechaza
const SEQUENCE_WINDOW = 5;
const MIN_PERSONAL_TOKEN = 4;

export type PasswordRule =
  | 'min_length'
  | 'max_bytes'
  | 'control_chars'
  | 'char_classes'
  | 'distinct_chars'
  | 'repeated_run'
  | 'sequence'
  | 'common_password'
  | 'personal_info';

export interface PasswordContext {
  /** Correo con el que se registra. */
  email?: string;
  /** Nombres que el usuario conoce y no debería usar: nombre del negocio, del usuario, etc. */
  names?: string[];
}

export interface PasswordCheck {
  ok: boolean;
  failed: PasswordRule[];
}

export type PasswordStrength = 'weak' | 'fair' | 'strong';

// Palabras muy comunes en contraseñas (inglés y español) y términos propios de la aplicación.
const COMMON_BASES = new Set([
  'password', 'passw', 'pass', 'admin', 'administrator', 'administrador', 'root', 'user', 'usuario',
  'login', 'welcome', 'bienvenido', 'bienvenida', 'letmein', 'iloveyou', 'teamo', 'tequiero',
  'qwerty', 'qwertyuiop', 'qwertz', 'azerty', 'asdfgh', 'asdfghjkl', 'zxcvbn', 'zxcvbnm', 'qazwsx',
  'monkey', 'dragon', 'master', 'shadow', 'sunshine', 'princess', 'football', 'futbol', 'baseball',
  'soccer', 'superman', 'batman', 'spiderman', 'starwars', 'pokemon', 'trustno', 'freedom',
  'whatever', 'michael', 'jennifer', 'jordan', 'hunter', 'ranger', 'buster', 'thomas', 'robert',
  'tigger', 'cookie', 'secret', 'secreto', 'contrasena', 'clave', 'prueba', 'test', 'testing',
  'hola', 'hello', 'flower', 'chocolate', 'estrella', 'mariposa', 'corazon', 'amor', 'familia',
  'dios', 'jesus', 'america', 'colombia', 'mexico', 'costarica', 'ticos', 'barcelona',
  'realmadrid', 'messi', 'ronaldo', 'access', 'abc', 'qwe', 'asd', 'zxc', 'changeme', 'cambiame',
  'default', 'guest', 'invitado', 'summer', 'verano', 'winter', 'invierno', 'spring', 'autumn',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
  'octubre', 'noviembre', 'diciembre', 'january', 'march', 'april', 'june', 'july', 'august',
  'october', 'november', 'december', 'databi', 'quickbooks', 'skyvia', 'empresa', 'company',
  'negocio', 'business', 'gerente', 'manager', 'ventas', 'sales', 'inventario',
]);

// Secuencias que no deben aparecer en tramos de SEQUENCE_WINDOW o más (en ambos sentidos).
const SEQUENCES = [
  '0123456789',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  '1234567890',
];

// "Leet": sustituciones habituales para disfrazar palabras (P@ssw0rd). El 1 puede ser i o l.
const LEET: Record<string, string> = { '@': 'a', '4': 'a', '3': 'e', '!': 'i', '0': 'o', '5': 's', '$': 's', '7': 't', '+': 't', '8': 'b' };

const stripAccents = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function leetVariants(lower: string): string[] {
  const base = [...lower].map(char => LEET[char] ?? char).join('');
  const noBang = [...lower].map(char => (char === '!' ? '' : LEET[char] ?? char)).join('');
  return [base.replace(/1/g, 'i'), base.replace(/1/g, 'l'), noBang.replace(/1/g, 'i'), noBang.replace(/1/g, 'l')];
}

const lettersOnly = (value: string) => value.replace(/[^a-z]/g, '');

type CharClass = 'lower' | 'upper' | 'digit' | 'symbol';

function classOf(char: string): CharClass {
  if (char >= '0' && char <= '9') return 'digit';
  const lower = char.toLowerCase();
  const upper = char.toUpperCase();
  if (lower === upper) return 'symbol'; // sin mayúscula/minúscula: símbolo, espacio, o letra sin caso
  return char === lower ? 'lower' : 'upper';
}

function countClasses(chars: string[]): number {
  return new Set(chars.map(classOf)).size;
}

function hasSequence(lower: string): boolean {
  for (const sequence of SEQUENCES) {
    for (const candidate of [sequence, [...sequence].reverse().join('')]) {
      for (let i = 0; i + SEQUENCE_WINDOW <= candidate.length; i++) {
        if (lower.includes(candidate.slice(i, i + SEQUENCE_WINDOW))) return true;
      }
    }
  }
  return false;
}

function isCommon(lower: string): boolean {
  const folded = stripAccents(lower);
  return leetVariants(folded).some(variant => {
    const letters = lettersOnly(variant);
    if (letters.length >= 3 && COMMON_BASES.has(letters)) return true;
    for (const word of COMMON_BASES) {
      // Una palabra común que ocupa la mayor parte de la contraseña: "MiPassword2026!!".
      if (word.length >= 5 && letters.includes(word) && word.length / letters.length >= 0.6) {
        return true;
      }
    }
    return false;
  });
}

function personalTokens(context: PasswordContext): string[] {
  const tokens = new Set<string>();
  const add = (raw: string) => {
    const clean = stripAccents(raw.toLowerCase()).replace(/[^a-z0-9]/g, '');
    if (clean.length >= MIN_PERSONAL_TOKEN) tokens.add(clean);
  };

  if (context.email) {
    const [local = '', domain = ''] = context.email.split('@');
    add(local);
    local.split(/[^a-zA-Z0-9]+/).forEach(add);
    add(domain.split('.')[0] ?? '');
  }
  for (const name of context.names ?? []) {
    add(name);
    stripAccents(name).split(/[^a-zA-Z0-9]+/).forEach(add);
  }
  return [...tokens];
}

function containsPersonalInfo(lower: string, context: PasswordContext): boolean {
  const tokens = personalTokens(context);
  if (tokens.length === 0) return false;
  const folded = stripAccents(lower);
  const variants = [folded, ...leetVariants(folded)].map(value => value.replace(/[^a-z0-9]/g, ''));
  return tokens.some(token => variants.some(variant => variant.includes(token)));
}

export function checkPassword(password: string, context: PasswordContext = {}): PasswordCheck {
  const failed: PasswordRule[] = [];
  const chars = [...password];
  const lower = password.toLowerCase();
  const bytes = new TextEncoder().encode(password).length;

  if (chars.length < PASSWORD_MIN_LENGTH) failed.push('min_length');
  if (bytes > PASSWORD_MAX_BYTES) failed.push('max_bytes');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(password)) failed.push('control_chars');

  const isPassphrase = chars.length >= PASSWORD_PASSPHRASE_LENGTH;
  if (!isPassphrase && countClasses(chars) < MIN_CLASSES) failed.push('char_classes');

  if (new Set(chars).size < MIN_DISTINCT_CHARS) failed.push('distinct_chars');
  if (new RegExp(`(.)\\1{${MAX_RUN},}`, 'u').test(password)) failed.push('repeated_run');
  if (hasSequence(lower)) failed.push('sequence');
  if (isCommon(lower)) failed.push('common_password');
  if (containsPersonalInfo(lower, context)) failed.push('personal_info');

  return { ok: failed.length === 0, failed };
}

export function passwordStrength(password: string, context: PasswordContext = {}): PasswordStrength {
  if (!password || !checkPassword(password, context).ok) return 'weak';
  const chars = [...password];
  if (chars.length >= 20 || (chars.length >= PASSWORD_PASSPHRASE_LENGTH && countClasses(chars) >= MIN_CLASSES)) {
    return 'strong';
  }
  return 'fair';
}
