# Política de contraseñas

Ticket 6: validar que las contraseñas sean fuertes **en el formulario y en el servidor** (Zero Trust:
el formulario solo guía, el Server decide).

## Reglas

Una contraseña nueva debe cumplir **todas**:

| Código | Regla |
|---|---|
| `min_length` | Al menos 12 caracteres |
| `max_bytes` | Máximo 72 bytes en UTF-8 (bcrypt ignora en silencio lo que pase de ahí) |
| `control_chars` | Sin caracteres de control (incluido NUL, que trunca en bcrypt) |
| `char_classes` | 3 de 4 clases (mayúsculas, minúsculas, números, símbolos), **salvo** frases de 16+ caracteres |
| `distinct_chars` | Al menos 6 caracteres distintos |
| `repeated_run` | Sin más de 3 caracteres iguales seguidos |
| `sequence` | Sin secuencias de 5 (`12345`, `abcde`, `qwerty`, `asdfg`, también al revés) |
| `common_password` | No es una contraseña común o predecible, incluidas variantes "leet" (`P@ssw0rd2024!`) |
| `personal_info` | No contiene el correo (parte local o dominio) ni palabras del nombre del negocio (≥ 4 letras) |

Criterio: NIST SP 800-63B y OWASP ASVS (longitud y lista de contraseñas comunes por encima de reglas de
composición rígidas; por eso una frase larga en minúsculas es válida).

## Dónde se aplica

- **Server (autoridad)**: `POST /auth/register` en `controllers/authController.ts` valida tipos
  (un objeto en lugar de string da 400, evita inyección de operadores), formato de correo y política con
  `utils/passwordGuard.ts`. `userService.createOwner` la vuelve a exigir antes de `bcrypt.hash`
  (defensa en profundidad). Responde 400 con un mensaje en español que lista las reglas incumplidas.
- **Client (guía)**: `RegisterForm` evalúa en vivo con `src/lib/passwordPolicy.ts`, muestra un medidor
  (Débil / Aceptable / Fuerte) y la lista de reglas pendientes, y no habilita *Finalizar* hasta cumplirla.
  El campo usa `autoComplete="new-password"` para que los gestores de contraseñas sugieran una fuerte.
- **Login**: **no** aplica la política (solo valida que correo y contraseña sean strings): así nadie queda
  bloqueado por una contraseña antigua.

## Archivos

- `DATABI-Server/utils/passwordPolicy.ts` y `DATABI-Client/src/lib/passwordPolicy.ts`: módulo sin
  dependencias, **idéntico** en ambos repos. Si se cambia uno, copiar al otro (comparar con
  `Get-FileHash`). Cuando se publique `@ikxvxn/databi-sharedtypes` debe moverse allí.
- `DATABI-Server/utils/passwordGuard.ts`: `assertString`, `assertEmail`, `assertPasswordPolicy`.
- Textos: `i18n/es.ts` del Server (`PASSWORD_RULES`, `AUTH_PASSWORD_WEAK`) y del Client
  (`pages.register.step3.passwordRules`).
- Pruebas: `DATABI-Server/tests/passwordPolicy.test.ts` (14 pruebas, en `npm test`).

## Límites conocidos

- Las contraseñas **existentes** no se re-validan; seguirán entrando aunque sean débiles.
- La recuperación de contraseña (ver [`PASSWORD_RESET.md`](./PASSWORD_RESET.md)) aplica esta misma política con `assertPasswordPolicy`. Sigue sin haber un cambio de contraseña con la sesión iniciada.
- La lista de contraseñas comunes es pequeña y local; no consulta bases de filtraciones (Have I Been
  Pwned). Se puede añadir con k-anonymity más adelante.
- El Server responde con los motivos del rechazo; no revela nada sobre otras cuentas.