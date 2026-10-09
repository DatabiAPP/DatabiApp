# Mitigación de inyección NoSQL (SEC-001)

Los endpoints que reciben formularios y buscadores ya no pueden recibir ni procesar operadores de
MongoDB (`$ne`, `$gt`, `$where`, `$set`...). La defensa tiene tres capas independientes: si una falla,
las otras siguen protegiendo.

```
petición ─► [Capa 1] sanitizeRequest ─► [Capa 2] validateRequest(schema) ─► [Capa 3] controller ─► servicio/Mongo
            global, toda la API          por endpoint, Zod                  mapeo explícito de campos
```

## Capa 1: sanitización global

[`middlewares/sanitizeRequest.ts`](../../DATABI-Server/middlewares/sanitizeRequest.ts) +
[`utils/mongoSanitize.ts`](../../DATABI-Server/utils/mongoSanitize.ts). Se monta una sola vez en `app.ts`,
después de los parsers de body, y cubre **toda** la API (incluidas las rutas que se añadan).

- Elimina, a cualquier profundidad y también dentro de arrays, las claves que empiezan con `$`, las que
  llevan `[$` (forma `campo[$ne]` de una query string) y `__proto__` / `constructor` / `prototype`
  (contaminación de prototipos). `{"email":{"$ne":null}}` llega a la capa 2 como `{"email":{}}`.
- Lo hace sobre `req.body` y `req.query`. En Express 5 `req.query` se recalcula en cada lectura, así que
  se limpia una copia y se fija como propiedad de la petición.
- Es iterativo y limita la profundidad (32): un JSON con miles de niveles responde `400`, no agota la pila.
- No toca Buffers ni instancias (el cuerpo binario de los Excel).
- Registra `[sanitize] N clave(s)... en METHOD /ruta` (sin el contenido) para detectar intentos.
- **Las claves con punto (`a.b`) no se eliminan**: la aplicación usa rutas anidadas legítimas
  (`BillAddress.City` en filtros y columnas). Cada esquema de la capa 2 decide dónde se permiten.

## Capa 2: validación estricta con Zod

[`schemas/`](../../DATABI-Server/schemas) define un esquema por endpoint (`params`, `query` y `body`) y
[`middlewares/validateRequest.ts`](../../DATABI-Server/middlewares/validateRequest.ts) los aplica.

| Archivo | Cubre |
| --- | --- |
| `common.ts` | Bloques reutilizables: ObjectId, nombres de campo/tabla, URL, correo, enums, JSON acotado, enteros de query string. |
| `auth.ts` | login, registro, verificación de correo, reenvío, recuperación, callback de Google. |
| `company.ts` | empresas y sucursales. |
| `externalDb.ts` | conexiones externas y sus tablas. |
| `tableData.ts` | listado/buscador de tablas, plantillas, edición de fila. |
| `virtualParam.ts` | parámetros enriquecidos. |
| `report.ts` | reportes, plantillas y archivos (snapshots). |
| `geo.ts` | provincias, cantones, distritos, códigos postales. |

Reglas que se aplican en todos:

- **Solo strings donde se espera texto**: un objeto, un array o un número en un campo de texto no pasa. Es lo
  que anula `{"$ne":null}` y `{"$regex":".*"}` aunque la capa 1 no existiera.
- **ObjectId = 24 hexadecimales** como string.
- **Nombres usados como clave de documento** (parámetros enriquecidos, columnas, `sortBy`): sin `$`, sin
  caracteres de control y, en los nombres de parámetro, sin `.` (que crearía una ruta anidada).
- **Query strings**: los enteros son enteros (`?page=1;drop` → 400), un parámetro repetido (`?page=1&page=2`)
  no pasa, `searchColumns` es una lista de nombres válidos.
- **JSON libre acotado** (`safeJsonSchema`): filtros de reportes y valores por defecto aceptan solo tipos JSON,
  sin claves de operador, con profundidad y cantidad de nodos limitadas. `filterBy` solo admite valores escalares.
- **Enums**: el nombre o el número (la API devuelve el nombre, p. ej. `"manual"`); siempre se entrega el número.
- **Claves no declaradas se descartan** (comportamiento por defecto de Zod): no hay asignación masiva.
- El correo se normaliza (minúsculas y sin espacios) antes de llegar a la base.

### Manejo de errores (DRY)

La captura de errores de Zod vive **solo** en `validateRequest`: los controllers no tienen `try/catch` de
validación. Ante un error responde `400`:

```json
{
  "error": "Datos inválidos en \"body.email\": Entrada inválida: se esperaba texto, recibido objeto",
  "code": "VALIDATION_ERROR",
  "details": [{ "path": "body.email", "message": "..." }]
}
```

Solo se devuelven la ruta y el motivo de cada campo (máx. 10); **nunca el valor recibido**. El manejador de
errores de `app.ts` reenvía `code` y `details`. Los mensajes están en español (`z.config(z.locales.es())`).

## Capa 3: controllers con mapeo explícito

Cada handler toma los datos ya validados con `getValidated<typeof schemas.x>(req)` (tipados) y arma
explícitamente lo que se escribe en MongoDB; el `req.body` nunca se pasa tal cual a una consulta o
actualización. Ejemplos de lo que esto cerró:

| Antes | Ahora |
| --- | --- |
| `PUT /companies/:id` pasaba el body a `findByIdAndUpdate` (se podía mandar `{"$set":{...}}`, `businesses`, etc.). | Solo `{ name }`. |
| `PUT /external-dbs/:id` igual (salvo `_id`/`companyId`, que se borraban a mano). | Lista explícita de campos; `companyId` ni siquiera está en el esquema. |
| `PUT .../tables/:tableName` construía `tables.$.${clave}` con claves del cliente (`params.0.name`...). | Las claves son las del esquema de tabla. |
| `POST /virtual-params` buscaba con `findOne({ name: req.body.name })`: con `{"$ne":null}` devolvía otro parámetro. | `name` es un string sin `$` ni `.`. |
| El buscador de tablas usaba el texto como `$regex` sin escapar (patrones, ReDoS, `[` → 500). | `escapeRegex` ([`utils/regexUtils.ts`](../../DATABI-Server/utils/regexUtils.ts)): el texto es literal. |
| `sortBy` iba directo a `$sort`. | Validado como nombre de campo. |

Se eliminó `utils/paramUtils.ts` (`extractParams` convertía cualquier valor con `String(...)`).

## Cómo añadir un endpoint nuevo

1. Define el esquema en `schemas/<dominio>.ts` (`params`, `query`, `body` según corresponda).
2. En la ruta: `router.post('/x', validateRequest(schemas.x), controller.x)`.
3. En el controller: `const { params, body } = getValidated<typeof schemas.x>(req)` y mapea los campos a mano.

La capa 1 ya protege la ruta aunque se olvide el paso 1, pero entonces el endpoint no valida tipos.

## Pruebas

- `tests/nosqlInjection.test.ts` (30 pruebas, en `npm test`): sanitizador (operadores, `__proto__`, arrays,
  profundidad, Buffers, `req.query` de Express 5), `validateRequest` (forma, errores sin reflejar valores) y
  vectores de ataque por endpoint. Incluye las peticiones reales del Client de reportes.
- Comprobado contra el servidor y MongoDB reales con payloads de ataque: login con `{"$ne":null}`,
  `PUT` con `$set`/`dataDbName`/`companyId`, `by-ids` con operadores, claves de `$set` inyectadas
  (`params.0.name`), nombres de parámetro `$set`/`a.b`, `filterBy` con operadores, `__proto__`, y el buscador
  con `.`, `.*`, `(a+)+$` y `[`. Los flujos legítimos siguen respondiendo.
- Los esquemas se probaron contra los **619 documentos reales** de la base (conexiones, tablas, parámetros y
  plantillas): todos pasan. Eso encontró que la API devuelve `syncMode` como nombre (`"manual"`) y no como
  número; el esquema acepta ambos.
- El buscador se comprobó en el navegador con el Client real (`Beto.` solo encuentra `Beto.Cruz`; `.*` no
  encuentra nada porque ya no es un patrón).

## Límites conocidos

- Zod valida la **forma**; el contenido de campos libres (nombres, descripciones) no se filtra por significado.
- Las rutas de subida de Excel validan solo los parámetros de la URL; el cuerpo binario lo procesa `exceljs`.
- `endpointUrl` se valida como URL `http(s)`, pero llamar a esa URL desde el servidor sigue siendo un riesgo
  de SSRF (pendiente aparte, ver `AUTH_SESSIONS.md`).
- Las consultas que construyen los reportes a partir de columnas (`$project`, `$group`) usan nombres que
  vienen del catálogo del servidor, no del cliente; si algún día se aceptan columnas arbitrarias hay que
  validarlas contra el catálogo.
