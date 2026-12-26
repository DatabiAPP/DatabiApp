# 📋 Guía de Contribución - Databi App

Esta guía documenta las convenciones y patrones establecidos en el proyecto. Para el sistema de diseño actualizado, catálogo de reuso en 4 niveles (incluyendo secciones nuevas dentro de páginas existentes, modales `Plantillas`, skeletons continuos y auditoría estática), consulta [databi-app-guide](../../.github/skills/databi-app-guide/SKILL.md).

- En cambios de interfaz, parte de la vista más cercana y reutiliza componentes, variantes y [tokens semánticos](./src/app/globals.css). Conserva estados de carga, vacío, error y deshabilitado, así como foco y teclado. Comprueba los anchos afectados si hay navegador disponible.
- Todo selector sin opciones disponibles permanece inhabilitado. El [Select compartido](./src/components/ui/select.tsx) detecta los items habilitados en su contenido; mantén los items en ese árbol, también dentro de grupos o fragmentos. Los filtros con «Todos» y los selectores nativos deben comprobar además que su colección de opciones reales no esté vacía.
- Centraliza texto visible, nombres accesibles y encabezados de exportación en [el catálogo vigente](./src/i18n/es.ts). Usa `getLocaleTexts()` o props traducidas; reutiliza claves y conserva la interpolación y los formatos locales.
- Haz las llamadas HTTP mediante [`apiClient`](./src/api/apiClient.ts) y los servicios por dominio. No reimplementes credenciales, timeouts, parseo ni clasificación de errores en componentes. Usa hooks para estado o efectos reutilizables; deja las transformaciones puras en funciones TypeScript. Los componentes de `src/components/ui/` no dependen de modelos de dominio, servicios API ni autenticación. Ocultar acciones en la interfaz no sustituye la autorización del servidor.
- Para comprobar una entrega, revisa los scripts del [manifiesto](./package.json) y ejecuta primero los checks afectados. No uses `dev` como sustituto de una prueba ni despliegues sin autorización. Si cambia un contrato compartido, sigue la [guía de SharedTypes](../../packages/sharedtypes/CONTRIBUTING.md).

---

## 📁 Estructura del Proyecto

```
src/
├── api/              # Servicios y cliente API
├── app/              # Páginas y layouts (Next.js App Router)
│   ├── (dashboard)/  # Grupo de rutas del dashboard
│   └── validators/   # Validadores Zod
├── components/       # Componentes React
│   ├── appModals/    # Modales de la aplicación
│   ├── dataSources/  # Componentes de fuentes de datos
│   ├── sideBar/      # Navegación lateral
│   └── ui/           # Componentes base reutilizables
├── config/           # Configuración y schemas
├── hooks/            # Custom hooks
├── i18n/             # Internacionalización
├── lib/              # Utilidades
├── store/            # Redux slices
└── types/            # Definiciones de tipos
```

### Archivos de Configuración (`src/config/`)

| Archivo          | Propósito                                         |
| ---------------- | ------------------------------------------------- |
| `api.ts`         | URLs, paths de API y variables de entorno         |
| `timing.ts`      | Constantes de tiempo (timeouts, delays, debounce) |
| `pagesSchema.ts` | Configuración de páginas y estados                |
| `origins.ts`     | Mapas y utilidades de tipos de origen             |

### Utilidades compartidas (`src/lib/utils.ts`)

| Función              | Propósito                                                      |
| -------------------- | -------------------------------------------------------------- |
| `cn()`               | Merge de clases CSS (clsx + tailwind-merge)                    |
| `buildQueryString()` | Construye query string ignorando valores vacíos/null/undefined |
| `toEnumValue()`      | Convierte string/número a valor numérico de enum               |
| `toEnumKey()`        | Convierte valor numérico a key string del enum                 |

### Clases CSS reutilizables (`globals.css`)

| Clase                   | Propósito                        |
| ----------------------- | -------------------------------- |
| `.icon-impact-animate`  | Animación de entrada para iconos |
| `.animate-spin`         | Rotación continua (spinners)     |
| `.databi-reveal`        | Transición de entrada (`SkeletonTransition` / filas / tabs) |
| `.expandable-list-content` | Colapso animado accesible (`0fr ↔ 1fr`) |

---

## 1. Arquitectura y Estado Global

### ✅ DO

```typescript
// Usar Redux Toolkit con createSlice + createAsyncThunk
export const fetchDataSources = createAsyncThunk(
  'dataSources/fetch',
  async (_, { rejectWithValue }) => {
    try {
      return await getExternalDbs();
    } catch (error: unknown) {
      return rejectWithValue(error instanceof Error ? error.message : 'Error');
    }
  }
);

// Exponer selectors derivados en los slices
export const selectNormalizedDataSources = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items) => items.map(normalizeItem)
);

// Usar hooks tipados de store
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
```

---

## 2. Tipos y Enums

### ✅ DO

```typescript
// Usar enums numéricos internamente
import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';
// DataSourceStatusEnum.active = 0, .inactive = 1, etc.

// Centralizar conversión en utils
import { toEnumKey, toEnumValue, createEnumMap } from '@/lib/utils';

// Convertir a número (para lógica interna)
const statusNum = toEnumValue(DataSourceStatusEnum, status, DataSourceStatusEnum.active);

// Convertir a string (para UI/API)
const statusKey = toEnumKey(DataSourceStatusEnum, statusNum);

// Crear mapa de opciones para selects
const statusMap = createEnumMap(DataSourceStatusEnum);

// Usar mapas estáticos en config
import { originTypeMap } from '@/config/origins';
```

---

## 3. Tipado Estricto

### ✅ DO

```typescript
// Tipar props con interfaces explícitas
interface DataSourceListProps {
  items: NormalizedDataSource[];
  onSelect: (id: string) => void;
  isLoading?: boolean;
}

// Tipar estado de slices
interface DataSourceState {
  items: IExternalDbClient[];
  loading: boolean;
  error: string | null;
}

// Usar unknown en catch + type guards
catch (error: unknown) {
  const message = error instanceof Error ? error.message : 'Error desconocido';
}

// Tipar hooks con interface de retorno
export interface UseModalFormStateResult {
  connectionStatus: DataSourceStatusEnum;
  setConnectionStatus: Dispatch<SetStateAction<DataSourceStatusEnum>>;
  resetFormState: () => void;
}
```

---

## 4. APIs y Servicios

### ✅ DO

```typescript
// Centralizar fetch en apiClient.ts
export async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Crear servicios con funciones reutilizables
// externalDbService.ts
export async function pingExternalDb(url: string, type: string): Promise<{ ok: boolean }> {
  return apiFetch(`/external-dbs/ping?url=${url}&type=${type}`);
}

export async function createExternalDbFull(payload: CreatePayload): Promise<IExternalDbClient> {
  return apiFetch('/external-dbs/full', { method: 'POST', body: JSON.stringify(payload) });
}

// Configurar endpoints en config/api.ts
export const EXTERNAL_DBS_PATH = '/external-dbs';
export const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID;
```

---

## 5. Hooks

### ✅ DO

```typescript
// Una responsabilidad por hook
// useModalFormState.ts - solo estado del formulario
// useMappings.ts - solo lógica de mappings
// useFilteredData.ts - solo filtrado y paginación

// Exponer setters tipados
const setSelectedTables: Dispatch<SetStateAction<string[]>>;

// Exponer función de reset con estado inicial constante
const INITIAL_STATE = { ... };

const resetFormState = useCallback(() => {
  setConnectionStatus(INITIAL_STATE.connectionStatus);
  setSelectedTables(INITIAL_STATE.selectedTables);
  // ...
}, []);

// Usar useCallback para funciones que se pasan como props
const handleClose = useCallback(() => {
  resetFormState();
  onOpenChange(false);
}, [resetFormState, onOpenChange]);

// Usar useMemo para cálculos derivados
const fieldMappings = useMemo(
  () => selectFieldMappings(selectedTable) || [],
  [selectedTable, selectFieldMappings]
);
```

### Naming de Hooks

| Tipo                 | Patrón                  | Ejemplo               |
| -------------------- | ----------------------- | --------------------- |
| Estado de formulario | `use{Feature}FormState` | `useModalFormState`   |
| Lógica de datos      | `use{Entity}`           | `useMappings`         |
| Fetch de datos       | `use{Entity}FromShared` | `useTablesFromShared` |
| Filtrado/paginación  | `useFiltered{Entity}`   | `useFilteredData`     |
| Verificación         | `use{Action}Verify`     | `useConnectionVerify` |
| Prefill/edición      | `use{Action}Prefill`    | `useEditDataPrefill`  |

---

## 6. Validación e i18n

### ✅ DO

```typescript
// Validar con Zod
import { z } from 'zod';

export const connectionSchema = z.object({
  url: z.string().url(),
  provider: z.number().min(0),
});

// Centralizar textos en i18n/es.ts
export const es = {
  common: {
    save: 'Guardar',
    cancel: 'Cancelar',
  },
  pages: {
    dataSources: {
      title: 'Fuentes de Datos',
      modal: {
        title: 'Nueva Fuente de Datos',
        editTitle: 'Editar Fuente de Datos',
      },
    },
  },
};

// Acceder via getLocaleTexts()
const locale = getLocaleTexts();
const title = locale.pages.dataSources.title;
```

---

## 7. Componentes

### ✅ DO

```typescript
// Usar React.memo para componentes con props estables
const TableSelectButton = React.memo(function TableSelectButton({
  table,
  isSelected,
  onToggle,
}: TableSelectButtonProps) {
  return <button onClick={() => onToggle(table.key)}>{table.label}</button>;
});

// Separar por responsabilidad
// StepConnection.tsx - paso 1
// StepTables.tsx - paso 2
// StepMapping.tsx - paso 3
// StepSync.tsx - paso 4

// Props destructuradas con defaults
function FieldMappingRow({
  mapping,
  readOnly = false,
  onToggle,
}: Props) { ... }

// Componentes funcionales con nombres explícitos
function DataSourceList({ items, onSelect }: Props) { ... }
// NO: const DataSourceList = ({ items }) => { ... }
```

---

## 8. Modal y Flujos

### ✅ DO

```typescript
// Resetear al cerrar
const handleClose = useCallback(() => {
  resetFormState();   // Estado del formulario
  resetMappings();    // Mappings en Redux
  resetSave();        // Estado de guardado
  onOpenChange(false);
}, [resetFormState, resetMappings, resetSave, onOpenChange]);

// Transicionar Create → Edit después de guardar
const result = await save(payload);
if (result && mode === DataSourceModalMode.Create) {
  setMode(DataSourceModalMode.Edit);
  setDataSourceId(result.id);
}

// Bloquear campos en modo Edit
<StepTables
  readOnly={isEditMode}  // No se pueden cambiar tablas después de crear
  ...
/>

// Prefill datos existentes
const editDataPrefilledRef = useEditDataPrefill(mode, existingData, open, setters);

// Auto-seleccionar tablas (solo Create, solo una vez)
useEffect(() => {
  if (isEditMode) return;
  if (connectionStatus !== DataSourceStatusEnum.incomplete) return;
  if (tables.length === 0) return;
  if (selectedTables.length > 0) return;

  setSelectedTables(tables.map(t => t.key));
}, [connectionStatus, tables, selectedTables.length, isEditMode]);
```

---

## 9. Estructura de Archivos

### Naming Conventions

| Tipo        | Patrón                   | Ejemplo                    |
| ----------- | ------------------------ | -------------------------- |
| Hooks       | `use{Name}.ts`           | `useMappings.ts`           |
| Slices      | `{name}Slice.ts`         | `dataSourceSlice.ts`       |
| Servicios   | `{name}Service.ts`       | `externalDbService.ts`     |
| Componentes | `{Name}.tsx`             | `DataSourceCard.tsx`       |
| Tipos       | `{name}.ts` en `/types`  | `types/dataSourceModal.ts` |
| Validadores | `{name}Validation.ts`    | `connectionValidation.ts`  |
| Config      | `{name}.ts` en `/config` | `origins.ts`               |

### Imports

Preferir imports directos al archivo. **No usar barrel exports** (`index.ts`):

```tsx
// ✅ Correcto
import DataTable from '@/components/tableViewer/DataTable';

// ❌ Evitar — barrel exports
import { DataTable } from '@/components/tableViewer';
```

---

## 10. Performance

### ✅ DO

```typescript
// Usar createSelector para selectors derivados
import { createSelector } from '@reduxjs/toolkit';

export const selectOriginTypeMap = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items) => {
    const map = new Map<number, string>();
    items.forEach((item) => {
      const val = toEnumValue(TypeOfOriginEnum, item.typeOfOrigin, -1);
      if (val !== -1) map.set(val, toEnumKey(TypeOfOriginEnum, val) || '');
    });
    return map;
  }
);

// Evitar crear nuevas referencias en cada render
const handlers = useMemo(
  () => ({
    onToggle: (key: string) => toggleTable(key),
    onSelect: (key: string) => selectTable(key),
  }),
  [toggleTable, selectTable]
);
```

---

## 11. UI/UX Patterns

### ✅ DO

```typescript
// Estados vacíos con componente dedicado
<EmptyState
  icon={<Database />}
  text={locale.pages.dataSources.emptyState}
/>

// Skeletons: integrar via prop `loading`, no crear componente skeleton separado
{isLoading ? (
  Array.from({ length: itemsPerPage }).map((_, i) => (
    <DataSourceCard key={i} loading />
  ))
) : (
  items.map(item => <DataSourceCard key={item.id} source={item} />)
)}

// Badges para estados visuales
<Badge variant={statusConfig[status].variant}>
  {statusConfig[status].label}
</Badge>

// Feedback con toasts
import { toast } from 'sonner';
toast.success(messages.success);
toast.error(messages.error);
```

---

## 📝 Checklist de PR

Antes de hacer merge, verificar:

### Tipado

- [ ] No hay `any` en el código
- [ ] Errores en `catch` usan `unknown` + type guards
- [ ] Props de componentes tienen interface explícita
- [ ] Hooks tienen tipo de retorno documentado

### Estado

- [ ] Nuevo estado global usa Redux Toolkit (slice + thunk si es async)
- [ ] Se usan `useAppDispatch` y `useAppSelector` (no los genéricos)
- [ ] Selectors derivados usan `createSelector` si es necesario

### Enums

- [ ] Se usan `toEnumValue`/`toEnumKey` para conversiones
- [ ] No hay comparaciones de enums con strings literales
- [ ] No hay raw text para valores de enum

### i18n

- [ ] Todos los textos visibles están en `i18n/es.ts`
- [ ] Se accede via `getLocaleTexts()`

### Modal/Formularios

- [ ] Se resetea el estado al cerrar el modal
- [ ] Campos bloqueados en modo Edit cuando corresponde
- [ ] Prefill funciona correctamente en modo Edit

### Tests

- [ ] Nuevos hooks tienen tests unitarios
- [ ] Nuevos slices tienen tests
- [ ] Flujos críticos tienen tests de integración

### Sistema de diseño y UI (`databi-app-guide`)

- [ ] Se cumplió el protocolo de 4 niveles en [databi-app-guide](../../.github/skills/databi-app-guide/SKILL.md) (reusar -> extender -> `shadcn` -> promover) sin copiar patrones legados al añadir secciones nuevas
- [ ] Pasó `npm run audit:ui` con 0 errores sobre los archivos modificados
- [ ] Verificado en navegador (`1280×800` y `390×844`) sin errores de consola Radix ni desbordamientos

### Limpieza

- [ ] No hay `console.log` en el código
- [ ] No hay imports no usados
- [ ] No hay código comentado
- [ ] No hay `// @ts-ignore` sin justificación
- [ ] Comentarios pendientes usan formato estándar: `// TODO:` o `// FIXME:`

---

## 🔗 Referencias

- [Redux Toolkit](https://redux-toolkit.js.org/)
- [Zod](https://zod.dev/)
- [Next.js App Router](https://nextjs.org/docs/app)
- [shadcn/ui](https://ui.shadcn.com/)
