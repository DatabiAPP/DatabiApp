# 🏢 Plan: Base de datos por empresa (multi-tenant) — DATABI

> **¿Para quién es esto?** Para cualquier persona del equipo, incluso un **intern**
> en su primera semana. Cada etapa dice **qué archivo tocar**, **qué escribir** y
> **cómo probar que funcionó**. Si un paso no se entiende, haz **solo** lo que dice
> y detente; no improvises.
>
> **¿Qué resuelve este plan?** Hoy los datos de QuickBooks de **todas** las empresas
> viven mezclados en una sola base de datos. Vamos a darle a **cada empresa su
> propia base de datos** dentro del **mismo cluster** de MongoDB Atlas, para que
> los datos de una empresa **nunca** se crucen con los de otra.

---

## 1. Palabras que necesitas conocer (mini diccionario)

| Palabra                              | Significado sencillo                                                                                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tenant (inquilino)**               | Un "cliente" aislado del sistema. Aquí, **un tenant = una empresa (`Company`)**. Una empresa puede representar a **una sola persona/usuario**; no asumimos que una empresa contenga varios usuarios. |
| **Cluster**                          | El grupo de servidores de MongoDB Atlas. Dentro de un cluster puede haber **muchas bases de datos**.                                                                                                 |
| **Base de datos (BD)**               | Una "carpeta" lógica dentro del cluster que contiene colecciones. Mongo la crea sola la primera vez que escribes en ella.                                                                            |
| **Colección**                        | Como una tabla. Aquí guardamos los datos crudos de QuickBooks.                                                                                                                                       |
| **Colección dinámica**               | Colección creada en tiempo de ejecución con nombre `{tabla}_{externalDbId}`.                                                                                                                         |
| **Plano de control (control plane)** | La BD central donde viven `User`, `Company`, `ExternalDb`. **NO** se mueve; sigue siendo una sola.                                                                                                   |
| **Plano de datos (data plane)**      | Los datos crudos de QuickBooks. **Esto** es lo que se separa por empresa.                                                                                                                            |
| **Connection string / URI**          | La dirección secreta + credenciales para conectarse a una BD.                                                                                                                                        |
| **`MultiDbManager`**                 | Clase que ya tenemos que abre y reutiliza conexiones a varias BDs del mismo cluster.                                                                                                                 |
| **`DynamicModelRegistry`**           | Clase que crea los modelos/colecciones dinámicas de QuickBooks.                                                                                                                                      |

---

## 2. El objetivo en una frase

> Que **los metadatos** (usuarios, empresas, conexiones) sigan en **una BD central**,
> pero que **los datos crudos de QuickBooks** de cada empresa vivan en **su propia BD**
> (`tenant_<companyId>`) dentro del **mismo cluster**.

### Diagrama: antes vs. después

**ANTES (todo mezclado):**

```mermaid
flowchart TB
    subgraph Cluster
        subgraph DATABI["BD única: DATABI"]
            U[Users]
            C[Companies]
            E[ExternalDbs]
            T1["clientes_64ab... (Empresa A)"]
            T2["facturas_77cd... (Empresa B)"]
            T3["clientes_99ef... (Empresa A)"]
        end
    end
```

**DESPUÉS (aislado por empresa):**

```mermaid
flowchart TB
    subgraph Cluster
        subgraph DATABI["BD central: DATABI (control plane)"]
            U[Users]
            C[Companies]
            E[ExternalDbs]
        end
        subgraph TA["BD: tenant_EmpresaA"]
            T1[clientes_64ab...]
            T3[clientes_99ef...]
        end
        subgraph TB2["BD: tenant_EmpresaB"]
            T2[facturas_77cd...]
        end
    end
```

---

## 3. Decisiones de diseño (léelas antes de tocar código)

Estas decisiones ya están tomadas para que el intern no tenga que elegir:

1. **La frontera del tenant es la empresa (`Company`).** Una empresa puede ser
   simplemente **una persona/usuario individual** (hoy no asumimos que una empresa
   agrupe a varios usuarios). Lo que sí es cierto es que las conexiones de
   QuickBooks pertenecen a una empresa (`Company.externalDbs`). Por lo tanto, la
   unidad natural de aislamiento es la empresa: **una BD de datos por empresa**, sea
   esa empresa una persona o una organización.

   > ℹ️ Si en el futuro una empresa llega a tener varios usuarios, este diseño no
   > cambia: todos esos usuarios comparten la misma BD de datos de su empresa. Y si
   > la relación fuera al revés (un usuario dueño de varias empresas), el aislamiento
   > sigue siendo por empresa, no por usuario.

2. **Solo se separa el "plano de datos".** `User`, `Company` y `ExternalDb`
   (metadatos) **se quedan** en la BD central actual (`MONGO_URI`). Lo único que se
   mueve a la BD del tenant son las **colecciones dinámicas** de QuickBooks.

3. **Mismo cluster, distintas BDs.** No creamos clusters nuevos. Reutilizamos las
   mismas credenciales; solo cambia el **nombre de la base de datos** en el URI.
   MongoDB crea la BD automáticamente en la primera escritura (no hay que
   "crearla" a mano).

4. **Nombre de la BD del tenant:** se guarda en un campo nuevo `dataDbName` en
   `Company`. Valor por defecto: `tenant_<companyId>`. Guardarlo (en vez de
   calcularlo siempre) nos da flexibilidad futura (renombrar, mover de cluster, etc.).

5. **Reutilizamos `MultiDbManager`.** Ya resuelve abrir/reutilizar conexiones por
   nombre de BD. No inventamos nada nuevo de conexiones.

6. **`ExternalDb` necesita saber a qué empresa pertenece.** Hoy no lo sabe. Vamos a
   agregarle un campo `companyId`. Esto es imprescindible para que el sync global
   (`syncAllDatabases`) sepa a **qué** BD de tenant escribir.

> ⚠️ **Regla de oro:** en ningún momento se deben leer/escribir colecciones
> dinámicas usando la conexión default de Mongoose (`mongoose.connection`).
> **Siempre** a través de la conexión del tenant.

---

## 4. Mapa de archivos que vamos a tocar

| Archivo                                        | Qué cambia                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| `models/companyModel.ts`                       | Agregar campo `dataDbName`.                                           |
| `models/externalDbModel.ts`                    | Agregar campo `companyId`.                                            |
| `utils/tenantConnection.ts` **(nuevo)**        | Construir URI del tenant y obtener su conexión.                       |
| `utils/dynamicModelRegistry.ts`                | Hacerlo "consciente de la conexión" (recibir la conexión del tenant). |
| `utils/dbUtils.ts`                             | `getDynamicModel` pasa a recibir la conexión del tenant.              |
| `externalDbHelpers/externalDbGenericMaster.ts` | Resolver la conexión del tenant antes de sincronizar.                 |
| `services/tableDataService.ts`                 | Leer datos desde la conexión del tenant.                              |
| `services/externalDbService.ts`                | Guardar `companyId` al crear; borrar colecciones en la BD del tenant. |
| `services/companyService.ts`                   | Provisionar `dataDbName` al crear la empresa.                         |
| `scripts/migrate-to-per-tenant.ts` **(nuevo)** | Mover datos existentes a las BDs por empresa.                         |
| `.env` / variables de entorno                  | Nueva variable base de cluster (opcional).                            |

---

## ETAPA 0 — Preparación (30 min)

1. Crea una rama nueva:
   ```powershell
   git checkout -b users/<tu-nombre>/per-tenant-db
   ```
2. Asegúrate de tener un **cluster de Atlas de prueba** (nunca hagas la primera
   prueba en producción). Anota su connection string.
3. Confirma que la app corre localmente:
   ```powershell
   npm install
   npm run dev   # o el script que uses; revisa package.json
   ```
4. Haz un **respaldo** de la BD actual (Atlas → cluster → `...` → _Backup_ o
   `mongodump`). Esto es tu red de seguridad.

> ✅ **Criterio de éxito de la etapa:** la app arranca, te conectas a la BD de
> prueba y ves las colecciones actuales.

---

## ETAPA 1 — Modelos: agregar los campos nuevos

### 1.1 `Company.dataDbName`

Archivo: `models/companyModel.ts`. Dentro de `CompanySchema`, agrega el campo:

```ts
const CompanySchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true, index: true },
  businesses: { type: [BusinessesSchema], default: [] },
  externalDbs: [{ type: Types.ObjectId, ref: 'ExternalDb', default: [] }],
  // NUEVO: nombre de la BD física donde viven los datos de esta empresa.
  dataDbName: { type: String, index: true },
  createdAt: { type: Date, default: Date.now },
});
```

> ℹ️ Lo dejamos **opcional** a propósito: las empresas viejas todavía no lo tienen.
> En la Etapa 8 lo rellenamos para todas.

### 1.2 `ExternalDb.companyId`

Archivo: `models/externalDbModel.ts`. Dentro de `ExternalDbSchema`, agrega:

```ts
const ExternalDbSchema = new Schema({
  name: { type: String, required: true },
  // NUEVO: a qué empresa (tenant) pertenece esta conexión.
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
  typeOfOrigin: {
    /* ...sin cambios... */
  },
  // ...resto igual...
});
```

> ✅ **Criterio de éxito:** el proyecto sigue compilando (`npm run build` o
> `tsc --noEmit`). Todavía nada usa estos campos; solo existen.

---

## ETAPA 2 — Infraestructura de conexión al tenant

Creamos **un solo lugar** que sabe: "dado un nombre de BD de tenant, dame su
conexión". Se apoya en `MultiDbManager`, que ya existe.

### 2.1 Variable de entorno base

Agrega a tu `.env` (y a Vercel/Atlas más adelante):

```env
# URI del cluster SIN nombre de BD al final. Ej:
# mongodb+srv://usuario:clave@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority
TENANT_CLUSTER_URI=mongodb+srv://usuario:clave@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority
```

> Si prefieres no agregar una variable nueva, se puede **derivar** de `MONGO_URI`
> reemplazando el nombre de la BD. Pero una variable explícita es más clara y menos
> propensa a errores. Este plan usa `TENANT_CLUSTER_URI`.

### 2.2 Nuevo archivo `utils/tenantConnection.ts`

```ts
import type mongoose from 'mongoose';
import { MultiDbManager } from './multiDbManager.js';

/**
 * Construye la URI completa de una BD de tenant insertando el nombre de la BD
 * en la URI base del cluster.
 *
 * TENANT_CLUSTER_URI = mongodb+srv://user:pass@host/?params
 * resultado          = mongodb+srv://user:pass@host/<dbName>?params
 */
function buildTenantUri(dbName: string): string {
  const base = process.env.TENANT_CLUSTER_URI;
  if (!base) {
    throw new Error('[tenantConnection] TENANT_CLUSTER_URI no está definida');
  }

  const [beforeQuery, query] = base.split('?');
  const host = beforeQuery.replace(/\/+$/, ''); // quita "/" finales
  const qs = query ? `?${query}` : '';
  return `${host}/${dbName}${qs}`;
}

/**
 * Devuelve (o crea/reutiliza) la conexión de Mongoose para la BD de un tenant.
 * `dbName` normalmente es el `Company.dataDbName`.
 */
export function getTenantConnection(dbName: string): mongoose.Connection {
  if (!dbName) {
    throw new Error('[tenantConnection] dbName vacío — la empresa no tiene dataDbName');
  }
  const manager = MultiDbManager.getInstance();
  const uri = buildTenantUri(dbName);
  return manager.getConnection(uri, dbName);
}

/**
 * Nombre por defecto de la BD de datos de una empresa.
 */
export function defaultTenantDbName(companyId: string): string {
  return `tenant_${companyId}`;
}
```

> ✅ **Criterio de éxito:** compila. Todavía no se llama desde ningún lado.

---

## ETAPA 3 — Hacer `DynamicModelRegistry` consciente de la conexión

Hoy `DynamicModelRegistry` registra modelos en la conexión **global** de Mongoose.
Debe registrarlos en la conexión **del tenant**.

### 3.1 Cambios en `utils/dynamicModelRegistry.ts`

**Idea:** que `getDynamicModel` y `dropCollectionsForDb` reciban una
`mongoose.Connection`. La cache interna se indexa por `dbName + collectionName`
para no cruzar modelos entre conexiones.

```ts
import mongoose from 'mongoose';
import type { IParam } from '@ikxvxn/databi-sharedtypes';
import { sanitizeName } from './sanitizeUtils.js';

export default class DynamicModelRegistry {
  private static _instance: DynamicModelRegistry | undefined;
  private dynamicModels: Map<string, mongoose.Model<Record<string, unknown>>>;

  private constructor() {
    this.dynamicModels = new Map();
  }

  static getInstance(): DynamicModelRegistry {
    if (!DynamicModelRegistry._instance) {
      DynamicModelRegistry._instance = new DynamicModelRegistry();
    }
    return DynamicModelRegistry._instance;
  }

  getCollectionName(tableName: string, dbId: string): string {
    return `${sanitizeName(tableName)}_${dbId}`;
  }

  // La clave ahora incluye el nombre de la conexión para no cruzar tenants.
  private getModelKey(conn: mongoose.Connection, collectionName: string): string {
    return `${conn.name}__Dyn_${collectionName}`;
  }

  // ...mapFieldTypeToMongoose y buildSchemaFromParams se quedan IGUAL...

  getDynamicModel(
    conn: mongoose.Connection, // <-- NUEVO parámetro
    collectionName: string,
    params?: IParam[]
  ): mongoose.Model<Record<string, unknown>> {
    const modelKey = this.getModelKey(conn, collectionName);
    if (this.dynamicModels.has(modelKey)) return this.dynamicModels.get(modelKey)!;

    const schema = this.buildSchemaFromParams(params);

    // Registrar el modelo EN LA CONEXIÓN DEL TENANT (no en la global).
    const model =
      (conn.models[collectionName] as mongoose.Model<Record<string, unknown>>) ||
      conn.model<Record<string, unknown>>(collectionName, schema, collectionName);

    this.dynamicModels.set(modelKey, model);
    return model;
  }

  removeModel(conn: mongoose.Connection, collectionName: string): void {
    const modelKey = this.getModelKey(conn, collectionName);
    this.dynamicModels.delete(modelKey);
    const models = conn.models as Record<string, unknown>;
    delete models[collectionName];
  }

  async dropCollectionsForDb(
    conn: mongoose.Connection, // <-- NUEVO parámetro
    dbId: string,
    tables: { name: string }[]
  ): Promise<void> {
    const db = conn.db!; // <-- la BD del tenant, no la global
    for (const table of tables) {
      const collectionName = this.getCollectionName(table.name, dbId);
      try {
        const exists = await db.listCollections({ name: collectionName }).hasNext();
        if (exists) {
          await db.dropCollection(collectionName);
          console.log(`Colección eliminada: ${collectionName}`);
        }
        this.removeModel(conn, collectionName);
      } catch (err) {
        console.warn(`No se pudo eliminar ${collectionName}:`, (err as Error).message);
      }
    }
  }
}
```

### 3.2 Cambios en `utils/dbUtils.ts`

`getDynamicModel` ahora recibe la conexión y la pasa al registry:

```ts
export function getDynamicModel(
  conn: mongoose.Connection, // <-- NUEVO
  collectionName: string,
  params?: IParam[]
): mongoose.Model<Record<string, unknown>> {
  return dynamicRegistry.getDynamicModel(conn, collectionName, params);
}
```

> ⚠️ Al cambiar estas firmas, **el compilador te marcará** todos los lugares que
> hay que actualizar. Eso es bueno: es tu lista de tareas. Los siguientes pasos
> los cubren uno por uno.

---

## ETAPA 4 — Enrutar la SINCRONIZACIÓN al tenant

Archivo: `externalDbHelpers/externalDbGenericMaster.ts`.

El sync recorre `ExternalDb`s y escribe en colecciones dinámicas. Ahora debe
escribir en la BD del tenant dueño de cada `ExternalDb`.

> 🛑 **NO se toca el patrón Strategy.** El handler de origen (`OriginHandler` /
> `quickBooksDesktopHandler`) se mantiene **exactamente igual**: sigue haciendo
> `getOriginHandler(db.typeOfOrigin)` y `handler.syncTable(db, table, pageToken)`
> sin cambios. La estrategia solo sabe **cómo LEER** datos del origen; **no** debe
> saber en qué BD física se guardan. Lo único que cambia es a qué conexión se le
> pasa el modelo dinámico (`getDynamicModel(tenantConn, ...)`), que es la capa de
> **persistencia**, no la de adquisición. **Nunca** le pases `tenantConn`,
> `dataDbName` ni `companyId` al handler: eso rompería la separación de
> responsabilidades y el patrón.

### 4.1 Resolver la conexión al inicio de `syncSingleDB`

```ts
import { getTenantConnection } from '../utils/tenantConnection.js';
import { Company } from '../models/companyModel.js';

export async function syncSingleDB(db: IExternalDb) {
  const dbId = String(db._id);
  // ...lockManager, deletionQueue igual...

  // NUEVO: obtener la BD de datos del tenant dueño de esta conexión.
  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  if (!company?.dataDbName) {
    console.error(`${db.name}: ExternalDb sin companyId/dataDbName — se omite`);
    lockManager.unlock(dbId);
    return;
  }
  const tenantConn = getTenantConnection(company.dataDbName);

  // ...resto igual, pero pasando tenantConn a getDynamicModel...
}
```

### 4.2 Pasar `tenantConn` a `getDynamicModel` dentro de `processTable`

```ts
const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
  table.name,
  String(db._id)
);
const DynModel = getDynamicModel(tenantConn, collectionName, table.params); // <-- tenantConn
```

> ℹ️ Las transacciones (`session`) que hoy usan `mongoose.startSession()` deben
> iniciarse **sobre la conexión del tenant**: `tenantConn.startSession()`. Cambia
> `startRequiredSession` para recibir/usar `tenantConn`.

### 4.3 `syncAllDatabases` no cambia su forma

`ExternalDb.find()` sigue trayendo todas las conexiones. Como cada `ExternalDb`
ahora trae su `companyId`, `syncSingleDB` sabe a qué tenant escribir. ✅

> ✅ **Criterio de éxito:** al crear una fuente de datos en una empresa de prueba,
> los datos aparecen en la BD `tenant_<companyId>` y **no** en la BD central.

---

## ETAPA 5 — Enrutar las LECTURAS al tenant

Archivo: `services/tableDataService.ts`, función `getTableData`.

```ts
import { getTenantConnection } from '../utils/tenantConnection.js';
import { Company } from '../models/companyModel.js';

// Después de: const externalDb = await getExternalDbOrThrow(externalDbId, lang);
const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
assertOrThrow(company?.dataDbName, 500, 'La empresa no tiene BD de datos configurada');
const tenantConn = getTenantConnection(company.dataDbName);

const registry = DynamicModelRegistry.getInstance();
const collectionName = registry.getCollectionName(tableName, externalDbId);
const DynModel = registry.getDynamicModel(tenantConn, collectionName, table.params); // <-- tenantConn
```

> El resto de `getTableData` (paginación, búsqueda, sort) queda **igual**: solo
> cambia de dónde sale `DynModel`.

> ✅ **Criterio de éxito:** ver los datos de una tabla en el frontend sigue
> funcionando y devuelve exactamente los mismos datos que antes.

---

## ETAPA 6 — Enrutar el BORRADO al tenant

Archivo: `services/externalDbService.ts`, función `deleteExternalDb`.

```ts
export const deleteExternalDb = async (id: string) => {
  const db = await ExternalDb.findById(id).exec();
  assertOrThrow(db, 404, 'Base externa no encontrada');

  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');

  if (company?.dataDbName) {
    const { getTenantConnection } = await import('../utils/tenantConnection.js');
    const tenantConn = getTenantConnection(company.dataDbName);
    await DynamicModelRegistry.getInstance().dropCollectionsForDb(tenantConn, id, db.tables);
  }

  await ExternalDb.findByIdAndDelete(id).exec();
  return db;
};
```

> ✅ **Criterio de éxito:** borrar una fuente de datos elimina sus colecciones
> **de la BD del tenant**, y la BD central no queda con colecciones huérfanas.

---

## ETAPA 7 — Guardar `companyId` al crear la fuente de datos

Archivo: `services/externalDbService.ts`, función `createExternalDbWithTables`.
Ya recibe `companyId`; solo hay que **guardarlo dentro del `ExternalDb`**.

```ts
export const createExternalDbWithTables = async (payload: ExternalDbPayload, companyId: string) => {
  const { tables } = payload;
  // NUEVO: fija el companyId en el documento.
  const payloadWithOwner = { ...payload, companyId };

  const session = await mongoose.startSession();
  // ...
  await session.withTransaction(async () => {
    const newDb = await createExternalDb(payloadWithOwner, session); // <-- payloadWithOwner
    // ...resto igual...
  });
  // ...
};
```

> ✅ **Criterio de éxito:** un `ExternalDb` recién creado tiene `companyId` en Mongo.

---

## ETAPA 8 — Provisionar `dataDbName` al crear la empresa

Archivo: `services/companyService.ts`, función `createCompany`.

```ts
import { defaultTenantDbName } from '../utils/tenantConnection.js';

export const createCompany = async (payload: CompanyPayload) => {
  const company = new Company(payload);
  // El _id ya existe antes de guardar (Mongoose lo genera al instanciar).
  company.dataDbName = defaultTenantDbName(String(company._id));
  return await company.save();
};
```

> No hace falta "crear" la BD: MongoDB la crea sola en la primera escritura de
> datos (primer sync). Solo estamos **reservando el nombre**.

### 8.1 Rellenar empresas existentes (backfill)

Para empresas que ya existían sin `dataDbName`, corre una sola vez:

```ts
// scripts/backfill-data-db-name.ts
import 'dotenv/config';
import mongoose from 'mongoose';
import { Company } from '../models/companyModel.js';
import { defaultTenantDbName } from '../utils/tenantConnection.js';

async function main() {
  await mongoose.connect(process.env.MONGO_URI!);
  const companies = await Company.find({ dataDbName: { $in: [null, undefined, ''] } });
  for (const c of companies) {
    c.dataDbName = defaultTenantDbName(String(c._id));
    await c.save();
    console.log(`Empresa ${c._id} → ${c.dataDbName}`);
  }
  await mongoose.disconnect();
}
main();
```

También hay que rellenar `ExternalDb.companyId` en los documentos viejos. Como
`Company.externalDbs[]` apunta a ellos, se puede invertir:

```ts
// dentro del mismo script, antes de disconnect:
const all = await Company.find().select('_id externalDbs').lean();
for (const c of all) {
  for (const extId of c.externalDbs ?? []) {
    await ExternalDb.findByIdAndUpdate(extId, { companyId: c._id });
  }
}
```

> ✅ **Criterio de éxito:** ninguna `Company` queda sin `dataDbName` y ningún
> `ExternalDb` queda sin `companyId`.

---

## ETAPA 9 — Migrar los datos existentes a las BDs por empresa

Los datos viejos siguen en la BD central. Hay que **copiarlos** a la BD de cada
tenant y luego **borrarlos** de la central.

### 9.1 Script de migración `scripts/migrate-to-per-tenant.ts`

Lógica (pseudocódigo comentado):

```ts
import 'dotenv/config';
import mongoose from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { sanitizeName } from '../utils/sanitizeUtils.js';

async function main() {
  await mongoose.connect(process.env.MONGO_URI!); // BD central (origen)
  const sourceDb = mongoose.connection.db!;

  const companies = await Company.find().lean();

  for (const company of companies) {
    const tenantConn = getTenantConnection(company.dataDbName!);
    await tenantConn.asPromise(); // esperar conexión

    const externalDbs = await ExternalDb.find({ companyId: company._id }).lean();

    for (const ext of externalDbs) {
      for (const table of ext.tables) {
        const coll = `${sanitizeName(table.name)}_${ext._id}`;

        // ¿existe la colección en la BD central?
        const exists = await sourceDb.listCollections({ name: coll }).hasNext();
        if (!exists) continue;

        // Leer todos los documentos del origen.
        const docs = await sourceDb.collection(coll).find({}).toArray();
        if (docs.length === 0) continue;

        // Escribir en la BD del tenant (destino).
        await tenantConn.db!.collection(coll).insertMany(docs, { ordered: false });
        console.log(`Copiada ${coll}: ${docs.length} docs → ${company.dataDbName}`);
      }
    }
  }

  await mongoose.disconnect();
  console.log('Migración de copia COMPLETA. Verifica antes de borrar el origen.');
}
main();
```

### 9.2 Verificar (antes de borrar nada)

Para cada colección migrada, compara el conteo origen vs. destino:

```ts
// count en central === count en tenant  →  OK para borrar el origen
```

Solo cuando **todos** los conteos coincidan, corre un segundo script que hace
`sourceDb.dropCollection(coll)` para cada colección ya migrada.

> ⚠️ **NUNCA** borres el origen en la misma corrida que la copia. Copia → verifica
> → (otro día si hace falta) borra. Ten el backup de la Etapa 0 a mano.

> ✅ **Criterio de éxito:** los datos aparecen íntegros en `tenant_<companyId>` y
> la app los lee correctamente desde ahí.

---

## ETAPA 10 — Consideraciones de Serverless (Vercel) y Atlas

Esto es importante porque el backend corre en Vercel (ver [api/index.ts](api/index.ts)).

1. **Límite de conexiones de Atlas.** Cada tenant abre una conexión. En el tier
   gratuito/compartido Atlas limita conexiones. Configura `maxPoolSize` **bajo**
   por conexión de tenant (ej. `maxPoolSize=5`) agregándolo al `TENANT_CLUSTER_URI`
   o en las opciones de `createConnection` dentro de `MultiDbManager`.

2. **Reutilización entre requests.** `MultiDbManager` ya cachea conexiones en un
   `Map`. En Vercel el proceso puede reciclarse; el patrón de "lazy connect + cache"
   ya lo maneja (igual que `ensureMongoConnection` en [app.ts](app.ts)).

3. **No abrir conexiones para tenants que no se usan.** La conexión se abre solo
   cuando `getTenantConnection` se llama (durante sync o lectura de ese tenant).
   No pre-abras todas.

4. **Cierre.** No es necesario cerrar conexiones manualmente en cada request; deja
   que Mongoose las reutilice. `closeAll()` solo para apagado ordenado/tests.

> ✅ **Criterio de éxito:** con varias empresas activas, el número de conexiones a
> Atlas se mantiene estable y no se dispara.

---

## ETAPA 11 — Pruebas (checklist para el intern)

Prueba en la BD de **prueba**, con al menos **dos empresas** (A y B):

- [ ] Crear empresa A → tiene `dataDbName = tenant_<idA>` en Mongo.
- [ ] Crear empresa B → tiene `dataDbName = tenant_<idB>`.
- [ ] En A, crear una fuente de datos con 2 tablas → los datos aparecen **solo** en
      `tenant_<idA>`, no en la BD central ni en `tenant_<idB>`.
- [ ] En B, crear otra fuente → datos **solo** en `tenant_<idB>`.
- [ ] Ver tabla de A en el frontend → muestra datos de A.
- [ ] Ver tabla de B → muestra datos de B. **Nunca** se cruzan.
- [ ] Borrar la fuente de A → sus colecciones desaparecen de `tenant_<idA>` y B
      queda intacta.
- [ ] Reiniciar el server y repetir lecturas → siguen funcionando (cache de
      conexiones OK).
- [ ] Sync global (`syncAllDatabases`) → cada empresa recibe sus datos en su BD.

> Si algo del checklist falla, **detente** y revisa la etapa correspondiente antes
> de continuar.

---

## ETAPA 12 — Despliegue y rollback

### Despliegue (orden seguro)

1. Merge de la rama a `develop` (staging) primero. Prueba el checklist completo.
2. Agrega `TENANT_CLUSTER_URI` en las variables de entorno de staging y producción.
3. Corre el **backfill** (Etapa 8.1) en staging → prueba.
4. Corre la **migración** (Etapa 9) en staging → verifica conteos.
5. Repite 3–5 en producción **en horario de bajo tráfico**, con backup fresco.
6. Merge a `main`.

### Rollback (si algo sale mal)

- El código lee de la BD del tenant, pero **los datos originales siguen en la BD
  central** hasta que corras el borrado de la Etapa 9. Por eso el borrado es un
  paso separado y posterior.
- Si necesitas volver atrás: revierte el merge de código. Como no borraste el
  origen todavía, la versión anterior sigue leyendo de la BD central sin pérdida.
- Solo cuando lleves **días estables** en producción, ejecuta el borrado del
  origen (Etapa 9.2).

---

## 13. Resumen en una tabla (para pegar en el PR)

| Etapa | Qué haces                         | Archivo principal               | ¿Reversible?         |
| ----- | --------------------------------- | ------------------------------- | -------------------- |
| 1     | Campos `dataDbName` / `companyId` | modelos                         | Sí                   |
| 2     | `getTenantConnection`             | `utils/tenantConnection.ts`     | Sí                   |
| 3     | Registry por conexión             | `utils/dynamicModelRegistry.ts` | Sí                   |
| 4     | Sync al tenant                    | `externalDbGenericMaster.ts`    | Sí                   |
| 5     | Lectura al tenant                 | `tableDataService.ts`           | Sí                   |
| 6     | Borrado al tenant                 | `externalDbService.ts`          | Sí                   |
| 7     | Guardar `companyId`               | `externalDbService.ts`          | Sí                   |
| 8     | Provisionar + backfill            | `companyService.ts` + script    | Sí                   |
| 9     | Migrar datos existentes           | `scripts/migrate-*`             | Copia sí; borrado no |
| 10    | Ajustes serverless/Atlas          | env / `multiDbManager.ts`       | Sí                   |
| 11    | Pruebas                           | —                               | —                    |
| 12    | Despliegue / rollback             | CI/CD                           | Parcial              |

> **Regla final:** avanza etapa por etapa. No pases a la siguiente hasta que el
> "Criterio de éxito" de la actual esté verde.
