# 📋 Guía de Contribución - Databi Server

Esta guía documenta las convenciones y patrones establecidos en el proyecto del servidor.

- Usa `getServerTexts()` y el [catálogo vigente](./i18n/es.ts) para errores y validaciones visibles. Reutiliza claves e interpolaciones; no traduzcas identificadores de API ni datos del usuario.
- Mantén la frontera Express: rutas y middlewares adaptan HTTP; los controladores validan o serializan y delegan a servicios sin acceder directamente a MongoDB. Proyecta los DTO en la frontera HTTP, no desde los componentes consumidores. Reutiliza la [fachada de autorización](./services/companyAuthorizationFacade.ts) y los middlewares existentes; resuelve y verifica el alcance de empresa en el servidor.
- Inyecta o consume configuración tipada desde `config/`; los servicios de dominio no leen secretos directamente de `process.env`. Conserva una fuente Zod por contrato de entrada y no reutilices una validación de interfaz solo por similitud.
- Usa [`AppError`](./utils/appError.ts) y `assertOrThrow` donde corresponda. Los errores operacionales son instancias de `Error`, conservan su causa y llevan estado HTTP o código cuando aplique. Mantén el formato HTTP del middleware y no conviertas fallos en éxitos al capturarlos.
- Antes de una entrega, revisa el [manifiesto](./package.json) y empieza con las pruebas enfocadas. Amplía a verificación de tipos y compilación según el alcance. No uses `dev` para validar ni publiques o despliegues sin autorización. Si cambia un contrato, consulta la [guía de SharedTypes](../../packages/sharedtypes/CONTRIBUTING.md).

---

## 📁 Estructura del Proyecto

```
Servidor/
├── app.ts                    # Punto de entrada, configuración Express
├── controllers/              # Controladores HTTP (reciben request, devuelven response)
├── services/                 # Lógica de negocio
├── models/                   # Schemas y modelos de Mongoose
├── routes/                   # Definición de rutas Express
├── externalDbHelpers/        # Handlers para sincronización de BDs externas
│   ├── originStrategyHandlers.ts   # Patrón Strategy para orígenes
│   └── quickBooksDesktopHandler.ts # Implementación específica
├── utils/                    # Utilidades compartidas
│   ├── dbUtils.ts            # Helpers de base de datos
│   ├── encryptationUtils.ts  # Encriptación/desencriptación
│   ├── errorHandlerUtils.ts  # Manejo centralizado de errores
│   ├── modelUtils.ts         # Transformadores de modelos
│   ├── paramUtils.ts         # Extracción de parámetros
│   ├── sanitizeUtils.ts      # Sanitización de inputs
│   ├── syncLockManager.ts    # Control de concurrencia
│   └── dynamicModelRegistry.ts # Registro de modelos dinámicos
├── types/                    # Declaraciones de tipos
└── mockup_simple/            # Datos de prueba y seeds
```

---

## 1. Arquitectura en Capas

### ✅ DO

```typescript
// Separación clara: Controller → Service → Model
// controllers/companyController.ts
import * as companyService from '../services/companyService.ts';

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  assertOrThrow(id, 400, 'ID de compañía requerido');

  const company = await companyService.getCompanyById(id);
  res.json(company);
});

// services/companyService.ts
import { Company } from '../models/companyModel.ts';

export const getCompanyById = async (id: string) => {
  const company = await Company.findById(id).populate('externalDbs').exec();
  assertOrThrow(company, 404, 'Compañía no encontrada');
  return company;
};
```

### Flujo de Datos

```
Request → Route → Controller → Service → Model → MongoDB
                      ↓
                 Validación
                 (assertOrThrow)
```

---

## 2. Manejo de Errores

### ✅ DO

```typescript
// Usar asyncHandler para capturar errores en controladores async
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Usar assertOrThrow para validaciones tempranas
export function assertOrThrow(
  condition: unknown,
  status: number,
  message: string
): asserts condition {
  if (!condition) {
    throw { status, message };
  }
}

// Aplicar en controladores
export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const companyData = req.body as Partial<ICompany>;
  assertOrThrow(companyData.name, 400, 'El nombre de la compañía es requerido');

  const newCompany = await companyService.createCompany(companyData);
  res.status(201).json(newCompany);
});

// Error handler global en app.ts (último middleware)
app.use((err: any, req: any, res: any, next: any) => {
  let status = err?.status ?? 500;
  let message = err?.message ?? 'Internal Server Error';

  // Mapear errores de MongoDB
  if (err?.code === 11000) {
    status = 409;
    message = 'Entidad ya existe (duplicate key)';
  }

  console.error('Unhandled error:', err);
  res.status(status).json({ error: message });
});
```

---

## 3. Tipos y Tipado Estricto

### ✅ DO

```typescript
// Importar tipos desde el paquete compartido
import {
  type IExternalDb,
  type ITable,
  type TypeOfOrigin,
  TypeOfOriginEnum,
  DataSourceStatusEnum,
} from '@ikxvxn/databi-sharedtypes';

// Definir type aliases para payloads
type ExternalDbPayload = Partial<IExternalDb>;
type TablePayload = Partial<ITable>;

// Usar type assertions de TypeScript
export function assertOrThrow(
  condition: unknown,
  status: number,
  message: string
): asserts condition {
  if (!condition) throw { status, message };
}

// Helper tipado para ObjectId
const oid = (id: string) => new Types.ObjectId(id);

// Validar enums antes de usar
assertOrThrow(typeOfOrigin in TypeOfOriginEnum, 422, 'Tipo de fuente no soportado');
```

### Configuración TypeScript

```jsonc
// tsconfig.json - Opciones estrictas habilitadas
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true
  }
}
```

---

## 4. Modelos y Schemas de Mongoose

### ✅ DO

```typescript
// Definir schemas con validaciones
const ParamSchema = new Schema(
  {
    name: { type: String, required: true },
    alias: { type: String },
    type: { type: String, required: true },
    sourceRef: { type: String },
    isKey: { type: Boolean, default: false },
  },
  { _id: false } // Sin _id para subdocumentos
);

// Usar enums numéricos con validación
const ExternalDbSchema = new Schema({
  status: {
    type: Number,
    enum: Object.values(DataSourceStatusEnum).filter(v => typeof v === 'number'),
    default: DataSourceStatusEnum.active,
  },
});

// Índices para campos frecuentemente consultados
UserSchema.index({ companyId: 1, email: 1 }, { unique: true });

// Evitar overwrite de modelos
const ExternalDb = mongoose.models?.ExternalDb || model('ExternalDb', ExternalDbSchema);
```

### Middlewares de Modelo

```typescript
// Encriptar datos sensibles antes de guardar
ExternalDbSchema.pre('save', function (next) {
  if (this.isModified('endpointUrl')) {
    this.endpointUrl = encrypt(this.endpointUrl);
  }
  next();
});

// Encriptar en updates directos
ExternalDbSchema.pre('findOneAndUpdate', function (next) {
  const update: any = this.getUpdate();

  if (update?.$set?.endpointUrl) {
    update.$set.endpointUrl = encrypt(update.$set.endpointUrl);
  } else if (update?.endpointUrl) {
    update.endpointUrl = encrypt(update.endpointUrl);
  }

  this.setUpdate(update);
  next();
});

// Sanitizar inputs antes de guardar
externalDbInputSanitizer(ExternalDbSchema);

// Transformar outputs al leer (toJSON)
externalBdTransformer(ExternalDbSchema);
```

---

## 5. Transformación de Datos

### ✅ DO

```typescript
// Transformar _id a id en respuestas JSON
schema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function (_doc: any, ret: any) {
    // Desencriptar datos sensibles
    if (ret?.endpointUrl) {
      ret.endpointUrl = decrypt(ret.endpointUrl);
    }

    // Convertir _id a id (string)
    if (ret?._id) {
      ret.id = String(ret._id);
      delete ret._id;
    }

    // Convertir enums numéricos a strings para el cliente
    if (typeof ret?.status === 'number') {
      ret.status = enumNumToKey(DataSourceStatusEnum, ret.status);
    }

    return ret;
  },
});

// Sanitizar inputs antes de guardar
function sanitizeParams(params: any[] | undefined): any[] | undefined {
  if (!params) return params;
  return params.map(param => {
    // Eliminar alias si es igual al name
    if (param.alias && param.alias === param.name) {
      const { alias, ...rest } = param;
      return rest;
    }
    return param;
  });
}

// Sanitizar nombres para colecciones
export function sanitizeName(name: string): string {
  return String(name)
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .toLowerCase();
}
```

---

## 6. Operaciones Atómicas de Base de Datos

### ✅ DO

```typescript
// Función genérica para updates atómicos
async function atomicTableUpdate(
  externalDbId: string,
  filter: FilterQuery<IExternalDb>,
  update: UpdateQuery<IExternalDb>,
  session?: mongoose.ClientSession
) {
  const query = ExternalDb.findOneAndUpdate({ _id: oid(externalDbId), ...filter }, update, {
    new: true,
  });

  if (session) query.session(session);

  const updated = await query.exec();

  if (updated) return updated;

  await ensureDbExists(externalDbId);
  assertOrThrow(false, 404, 'Tabla no encontrada');
}

// Transacciones para operaciones multi-documento
export const createExternalDbWithTables = async (payload: ExternalDbPayload, companyId: string) => {
  const session = await mongoose.startSession();
  assertOrThrow(session, 503, 'No se pudo iniciar sesión de base de datos');

  try {
    let createdDb: IExternalDb | null = null;

    await session.withTransaction(async () => {
      // Paso 1: Crear la base externa
      const newDb = await createExternalDb(payload, session);

      // Paso 2: Agregar tablas
      if (tables?.length) {
        for (const table of tables) {
          await addTableToExternalDb(String(newDb._id), table, session);
        }
      }

      // Paso 3: Asociar a la compañía
      await Company.findByIdAndUpdate(
        companyId,
        { $addToSet: { externalDbs: newDb._id } },
        { session }
      ).exec();

      createdDb = await ExternalDb.findById(newDb._id).session(session).exec();
    });

    return createdDb;
  } finally {
    session.endSession();
  }
};

// Bulk operations para mejor rendimiento
function buildBulkUpsertOperations(table: ITable, data: Record<string, unknown>[]) {
  const key = getUniqueKeyField(table);

  return data.map(record => ({
    updateOne: {
      filter: { [key]: record[key] },
      update: { $set: record },
      upsert: true,
    },
  }));
}
```

---

## 7. Patrón Strategy para Handlers

Para cambios de fuentes externas, consulta el [registro de orígenes](./externalDbHelpers/originStrategyHandlers.ts): extiende `OriginHandler` y reutiliza la [orquestación común](./externalDbHelpers/externalDbGenericMaster.ts). Traza el contrato hasta sus consumidores; conserva la paginación, la identidad de fila, los tipos admitidos y la autorización por empresa. Prueba sincronización, resultados vacíos, paginación y errores de credenciales o del proveedor con datos de prueba o respuestas simuladas. No registres credenciales ni datos sensibles ni sincronices fuentes reales sin autorización.

### ✅ DO

```typescript
// Definir interfaz común para todos los handlers
export interface OriginHandler {
  syncTable(db: IExternalDb, table: ITable, pageToken?: string): Promise<IQueryResult>;
  pingDbByUrl(url: string, token?: string): Promise<boolean>;
}

// Map de handlers por tipo de origen
const originHandlers: Record<TypeOfOrigin, OriginHandler> = {
  quickbooks_desktop: quickBooksDesktopHandler,
  // Agregar nuevos orígenes aquí
};

// Factory function para obtener handler
export function getOriginHandler(typeOfOrigin: TypeOfOrigin): OriginHandler {
  const handler = originHandlers[typeOfOrigin];
  if (!handler) {
    throw new Error(`No existe handler para origen: ${typeOfOrigin}`);
  }
  return handler;
}

// Implementación de handler específico
// quickBooksDesktopHandler.ts
async function syncTable(db: IExternalDb, table: ITable): Promise<IQueryResult> {
  const sql = generateSQL(finalParams, table);
  return await executeQuery(db, sql);
}

async function pingDbByUrl(url: string, token?: string): Promise<boolean> {
  return executeGet(`${url}/ping`, token).then(
    () => true,
    () => false
  );
}

export default { syncTable, pingDbByUrl };
```

---

## 8. Singleton Pattern para Recursos Compartidos

### ✅ DO

```typescript
// SyncLockManager - Control de concurrencia
class SyncLockManager {
  private static _instance: SyncLockManager | undefined;
  private activeUpdates: Set<string>;

  private constructor() {
    this.activeUpdates = new Set<string>();
  }

  static getInstance(): SyncLockManager {
    if (!SyncLockManager._instance) {
      SyncLockManager._instance = new SyncLockManager();
    }
    return SyncLockManager._instance;
  }

  tryLock(dbId: string): boolean {
    if (this.activeUpdates.has(dbId)) return false;
    this.activeUpdates.add(dbId);
    return true;
  }

  unlock(dbId: string): void {
    this.activeUpdates.delete(dbId);
  }

  isLocked(dbId: string): boolean {
    return this.activeUpdates.has(dbId);
  }
}

// DynamicModelRegistry - Modelos dinámicos
class DynamicModelRegistry {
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

  getDynamicModel(collectionName: string, params?: IParam[]): mongoose.Model<...> {
    const modelKey = `Dyn_${collectionName}`;
    if (this.dynamicModels.has(modelKey)) {
      return this.dynamicModels.get(modelKey)!;
    }
    // Crear y cachear nuevo modelo...
  }
}
```

---

## 9. Control de Concurrencia

### ✅ DO

```typescript
import pLimit from 'p-limit';

// Limitar promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

// Usar locks para evitar race conditions
async function syncSingleDB(db: IExternalDb) {
  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();

  // Intentar adquirir lock
  assertOrThrow(lockManager.tryLock(dbId), 409, `${db.name} - Sincronización ya en progreso`);

  try {
    // Procesar tablas con límite de concurrencia
    const tasks = db.tables.map((table, index) =>
      limit(() => processTable(handler, db, table, index))
    );

    // Usar allSettled para resiliencia (no falla todo si una falla)
    await Promise.allSettled(tasks);
  } finally {
    // Siempre liberar el lock
    lockManager.unlock(dbId);
  }
}
```

---

## 10. Encriptación de Datos Sensibles

### ✅ DO

```typescript
import crypto from 'crypto';

const algorithm = 'aes-256-cbc';
const key = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex');
const iv = Buffer.from(process.env.ENCRYPTION_IV!, 'hex');

export function encrypt(text: string): string {
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

export function decrypt(encrypted: string): string {
  if (typeof encrypted !== 'string') return encrypted;

  // Validar que es hex antes de desencriptar
  const isHex = /^[0-9a-fA-F]+$/.test(encrypted) && encrypted.length % 2 === 0;
  if (!isHex) return encrypted;

  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}
```

---

## 11. Rutas Modulares

### ✅ DO

```typescript
// routes/routes.js - Router principal
import express from 'express';
import companyRoutes from './companyRoutes.ts';
import externalDbRoutes from './externalDbRoutes.ts';

const router = express.Router();

// Montar rutas por dominio
router.use('/companies', companyRoutes);
router.use('/external-dbs', externalDbRoutes);

export default router;

// routes/companyRoutes.ts - Rutas de un dominio
import { Router } from 'express';
import * as companyController from '../controllers/companyController.ts';

const router = Router();

// CRUD principal
router.get('/:id', companyController.getCompanyById);
router.post('/', companyController.createCompany);
router.put('/:id', companyController.updateCompany);
router.delete('/:id', companyController.deleteCompany);

// Operaciones anidadas
router.post('/:companyId/businesses', companyController.addBusinessToCompany);
router.delete('/:companyId/businesses/:businessId', companyController.removeBusinessFromCompany);

export default router;
```

---

## 12. Utilidades de Extracción de Parámetros

### ✅ DO

```typescript
// Extraer parámetros de query y body unificadamente
export type ParamMap<T extends string = string> = Record<T, string | undefined>;

export function extractParams<T extends string = string>(req: Request, keys: T[]): ParamMap<T> {
  const source = { ...(req.query ?? {}), ...(req.body ?? {}) };
  const out = {} as ParamMap<T>;

  for (const k of keys) {
    const v = source[k];
    if (typeof v === 'string') out[k] = v;
    else if (Array.isArray(v) && v.length) out[k] = String(v[0]);
    else if (v != null) out[k] = String(v);
    else out[k] = undefined;
  }

  return out;
}

// Uso en controlador
const { endpointUrl, typeOfOrigin, token } = extractParams(req, [
  'endpointUrl',
  'typeOfOrigin',
  'token',
]);
```

---

## 13. Validación de Datos

### ✅ DO

```typescript
// Validar unique key antes de insertar
export function validateAndGetUniqueKey(table: ITable): string {
  assertOrThrow(
    table.params?.length,
    400,
    `La tabla "${table.name}" no tiene parámetros definidos`
  );

  const keyParams = table.params!.filter(p => p.isKey === true);

  assertOrThrow(
    keyParams.length === 1,
    400,
    `La tabla "${table.name}" debe tener exactamente un campo marcado como clave única. Encontrados: ${keyParams.length}`
  );

  return keyParams[0]!.name;
}

// Verificar existencia antes de operar
async function ensureDbExists(externalDbId: string) {
  const exists = await ExternalDb.exists({ _id: oid(externalDbId) });
  assertOrThrow(exists, 404, 'Base externa no encontrada');
}
```

---

## 📝 Checklist de PR

Antes de hacer merge, verificar:

### Tipado

- [ ] No hay `any` innecesario en el código
- [ ] Errores en `catch` usan `unknown` + type guards cuando aplica
- [ ] Payloads tienen type alias definido
- [ ] Se usa `assertOrThrow` para validaciones con tipos

### Arquitectura

- [ ] Lógica de negocio está en services, no en controllers
- [ ] Controllers solo manejan request/response
- [ ] Nuevos orígenes implementan `OriginHandler`

### Base de Datos

- [ ] Operaciones multi-documento usan transacciones
- [ ] Se usan updates atómicos con `findOneAndUpdate`
- [ ] Índices definidos para campos frecuentemente consultados
- [ ] Datos sensibles se encriptan antes de guardar

### Concurrencia

- [ ] Operaciones largas usan `SyncLockManager`
- [ ] Se usa `p-limit` para operaciones paralelas
- [ ] `finally` libera locks adquiridos

### Errores

- [ ] Controladores usan `asyncHandler`
- [ ] Validaciones usan `assertOrThrow`
- [ ] Errores tienen código HTTP apropiado

### Seguridad

- [ ] Datos sensibles encriptados (URLs, tokens, passwords)
- [ ] Variables de entorno para secretos
- [ ] Inputs sanitizados antes de usar

### Limpieza

- [ ] No hay `console.log` de debug (usar sistema de logging)
- [ ] No hay imports no usados
- [ ] No hay código comentado
- [ ] No hay `@ts-ignore` sin justificación

---

## 🚧 Trabajo Pendiente (DON'Ts a Corregir)

### Alta Prioridad

#### Mezcla de JavaScript y TypeScript

- [ ] Eliminar `@ts-nocheck` de archivos

#### Seguridad

- [ ] Implementar IV dinámico por mensaje en `encryptationUtils.ts`
- [ ] Configurar CORS con whitelist de orígenes permitidos
- [ ] Agregar middleware de autenticación/autorización en rutas
- [ ] Validar `process.env` al inicio (no usar `!` assertion)
- [ ] Validar formato de email en schema de User

#### Tipado

- [ ] Reemplazar `any` en error handler global con tipos propios
- [ ] Crear tipos para `auth` en lugar de `Schema.Types.Mixed`
- [ ] Completar declaración de tipos en `bcrypt.d.ts`

### Media Prioridad

#### Código Muerto

- [ ] Eliminar o mover `data.js` (4503 líneas hardcodeadas)
- [ ] Eliminar rutas demo (`/items`, `/demo-object`)
- [ ] Completar o eliminar `controllers/users.js` (métodos rotos)
- [ ] Evaluar propósito de `testVariables.js`

#### Logging y Observabilidad

- [ ] Implementar sistema de logging estructurado (Winston/Pino)
- [ ] Mover middleware de logging antes de las rutas
- [ ] Agregar request IDs para trazabilidad

#### API Design

- [ ] Agregar endpoint `GET /companies` para listado
- [ ] Implementar paginación en endpoints de listado
- [ ] Cambiar `GET /pingByDbURL` a `POST` (usa body)

### Baja Prioridad

#### Documentación

- [ ] Crear README.md del proyecto
- [ ] Unificar idioma de comentarios (español o inglés)
- [ ] Documentar variables de entorno requeridas

#### Testing

- [ ] Configurar framework de testing (Jest/Vitest)
- [ ] Agregar tests unitarios para services
- [ ] Agregar tests de integración para rutas

#### Typos y Consistencia

- [ ] Corregir "logingTries" → "loginTries" en User schema
- [ ] Corregir "Middleares" → "Middlewares" en comentarios
- [ ] Unificar naming: `externalBdTransformer` → `externalDbTransformer`

---

## 🔗 Referencias

- [Express.js](https://expressjs.com/)
- [Mongoose](https://mongoosejs.com/)
- [TypeScript](https://www.typescriptlang.org/)
- [@dyland.blue/databi-sharedtypes](https://www.npmjs.com/package/@dyland.blue/databi-sharedtypes)
