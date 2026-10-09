# Rate limiting (limitación de tasa)

Protege el login contra fuerza bruta y la API contra avalanchas de peticiones. Código en
`DATABI-Server/middlewares/rateLimiters.ts` y `DATABI-Server/utils/rateLimitStore.ts`.

## Por qué no bastaba el límite anterior

Existía un límite de 20 intentos por IP solo en `/auth/login` y `/auth/register`, con el almacén **en
memoria**. En Vercel cada instancia serverless tiene su propia memoria y se reinicia en cada arranque
en frío, así que un atacante repartido entre instancias casi nunca llegaba al tope. Tampoco había
límite global, por cuenta ni en las rutas pesadas.

## Cómo está resuelto

**Contadores compartidos en MongoDB** (colección `rate_limits`, índice TTL que limpia solos los
documentos vencidos). Un solo `findOneAndUpdate` atómico incrementa o reinicia la ventana, así que
dos instancias nunca se pisan. Se creó sin servicio nuevo porque ya se usa MongoDB; si más adelante
se prefiere Redis/Upstash basta con cambiar el `store` de cada limitador.

| Limitador | Dónde | Clave | Límite | Almacén |
| --- | --- | --- | --- | --- |
| `loginAccountLimiter` | `POST /auth/login` | cuenta (hash del email) | 10 fallidos / 15 min | MongoDB |
| `loginIpLimiter` | `POST /auth/login` | IP | 30 fallidos / 15 min | memoria |
| `registerLimiter` | `/auth/register` | IP | 10 / hora (cuentan todos) | memoria |
| `verifyEmailLimiter` | `POST /auth/verify-email` | IP | 30 fallidos / 15 min | memoria |
| `resendVerificationIpLimiter` / `resendVerificationAccountLimiter` | `POST /auth/resend-verification` | IP / cuenta (hash del email) | 10 / hora y 5 / hora | memoria / MongoDB |
| `forgotPasswordIpLimiter` / `forgotPasswordAccountLimiter` | `POST /auth/forgot-password` | IP / cuenta (hash del email) | 10 / hora y 5 / hora | memoria / MongoDB |
| `resetPasswordLimiter` | `POST /auth/reset-password` | IP | 30 fallidos / 15 min | memoria |
| `googleAuthLimiter` | `/auth/google/*` | IP | 30 fallidos / 15 min | memoria |
| `globalLimiter` | toda la API | usuario si hay sesión, si no IP | 600 / min (usuario), 120 / min (anónimo) | memoria |
| `heavyLimiter` | `manual-sync`, `POST /external-dbs/full`, subidas de Excel, `geo/sync` | usuario | 10 / 10 min | MongoDB |
| `exportLimiter` | exportaciones, snapshots, `pingByDbURL` | usuario | 30 / 10 min | MongoDB |
| `reportRunLimiter` | `POST /reports/:key/run` | usuario | 120 / min | memoria |

### Decisiones importantes

- **En login solo cuentan los intentos fallidos.** Tras el proxy de Vercel muchos usuarios comparten
  IP; si contaran los aciertos, un grupo de usuarios legítimos podría agotar el cupo de todos. Un
  usuario que acierta no gasta nada.
- **Por cuenta y por IP a la vez.** El límite por cuenta frena a quien rota de IP contra un mismo
  usuario; el de IP frena a quien prueba muchos emails desde un mismo sitio. El límite por cuenta se
  aplica exista o no el email, así no revela qué cuentas están registradas, y guarda un hash del
  email, no el email.
- **Un usuario con sesión tiene su propio cupo**, no depende de su IP (cookie firmada verificada sin
  ir a la base). Las IPs solo limitan a quien no tiene sesión.
- **El límite general va antes de abrir la conexión a MongoDB y de parsear el body**, para que una
  avalancha se rechace sin costo para la base de datos. El cron de Vercel está excluido.
- Un `429` devuelve `{ "error": "...", "retryAfterSeconds": N }`, lleva `Retry-After`, cabeceras
  `RateLimit-*` y las cabeceras CORS, de modo que el Client puede leerlo y mostrarlo.

### Limitaciones conocidas

- **Bloqueo de una cuenta ajena:** quien conozca un email puede bloquearlo 15 minutos mandando
  intentos fallidos. Es la contrapartida habitual del límite por cuenta.
- **Los límites en memoria son por instancia.** Son un freno de mejor esfuerzo contra avalanchas;
  la protección de red de Vercel sigue siendo la primera línea.
- **IP compartida:** si todo el tráfico llegara al Server con la misma IP (por el proxy del Client),
  los límites *por IP* de anónimos serían compartidos. Por eso los usuarios autenticados y los
  aciertos de login no dependen de ella. Para saber qué IP ve el Server en producción, revisar
  `req.ip` en los logs tras el despliegue.

## Configuración

Todas opcionales (valores por defecto entre paréntesis):

| Variable | Efecto |
| --- | --- |
| `RATE_LIMIT_USER_PER_MIN` (600) | Peticiones por minuto de un usuario con sesión. |
| `RATE_LIMIT_ANON_PER_MIN` (120) | Peticiones por minuto de una IP sin sesión. |
| `RATE_LIMIT_DISABLED` (`false`) | `true` apaga **todos** los límites. |

`RATE_LIMIT_DISABLED=true` es un **interruptor de emergencia**: si un límite mal calibrado afecta a
usuarios reales, se activa en Vercel y se redespliega, sin tocar código. Volver a quitarlo cuando
se corrija.

## Cómo verificar

```bash
# Fuerza bruta por cuenta: 10 intentos fallidos y el 11.º devuelve 429
for i in $(seq 1 11); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST $API/auth/login \
    -H "Content-Type: application/json" -d '{"email":"prueba@example.com","password":"mala"}'
done          # 401 ×10, luego 429

# Formato del 429
curl -i -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"prueba@example.com","password":"mala"}'   # Retry-After + JSON con "error"
```

Tras probar, los contadores caducan solos (15 minutos). Para limpiarlos de inmediato:
`db.rate_limits.deleteMany({})`.

## Mantenimiento

- **Rutas nuevas pesadas** (generan archivos, sincronizan, suben datos o llaman a servicios
  externos): agregar `heavyLimiter` o `exportLimiter` **después** de `requireAuth`.
- **Subidas grandes** (`express.raw`): poner el limitador *antes* del parser para no leer 50 MB de
  quien ya excedió el cupo.
- Para cambiar un límite basta editar su definición en `middlewares/rateLimiters.ts`.
