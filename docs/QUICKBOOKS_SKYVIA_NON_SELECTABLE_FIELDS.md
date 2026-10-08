# Workaround para campos no seleccionables de QuickBooks/Skyvia

## Problema

Skyvia devuelve ciertos campos cuando se consulta una tabla con:

```sql
SELECT * FROM Tabla
```

pero responde `400` cuando esos mismos campos se incluyen en una lista explícita
de columnas:

```sql
SELECT campo1, campo2, ... FROM Tabla
```

Esto hacía que fallara toda la sincronización de la tabla aunque la conexión
con Skyvia y la consulta `SELECT *` funcionaran correctamente.

## Campos afectados

| Tabla | Campo que no debe incluirse en el `SELECT` explícito |
| --- | --- |
| `CreditMemo` | `TotalAmountInHomeCurrency` |
| `ItemInventory` | `Max` |
| `ItemService` | `Desc` |
| `ItemNonInventory` | `Desc` |
| `ItemOtherCharge` | `Desc` |

`ItemGroup` no presentó este problema en las pruebas realizadas.
`ItemInventoryAssembly` respondió correctamente, pero no tenía registros para
validar su lista completa de campos.

## Solución definitiva en sharedtypes

La lista de campos afectados está registrada en:

```text
src/defaultTablesByExternalDb.ts
```

como `quickBooksDesktopNonSelectableFields`.

Cuando sea posible publicar una nueva versión de
`@ikxvxn/databi-sharedtypes`, se deben actualizar las definiciones de tablas
para no ofrecer esos campos como parámetros consultables.

## Workaround temporal en el servidor

Mientras los despliegues continúen usando una versión publicada anterior de
`sharedtypes`, el servidor mantiene la misma lista localmente en:

```text
externalDbHelpers/quickBooksDesktopHandler.ts
```

Antes de generar el SQL, el handler elimina esos campos de la lista explícita.
Esto también corrige conexiones ya existentes cuyos parámetros fueron
persistidos antes de la publicación del fix.

No es necesario eliminar manualmente las conexiones existentes ni modificar
MongoDB. Después de desplegar el servidor, basta con volver a ejecutar la
sincronización.

## Retiro del workaround

Cuando se publique la versión corregida de `sharedtypes`:

1. Actualizar la dependencia en cliente y servidor.
2. Ejecutar `npm install` y actualizar los lockfiles.
3. Confirmar que la versión publicada contiene
   `quickBooksDesktopNonSelectableFields`.
4. Mantener la validación del servidor durante una transición para cubrir
   conexiones antiguas.
5. Retirar el mapa local del servidor solamente después de migrar o validar
   todas las conexiones existentes.
6. Ejecutar `npm run typecheck` y `npm run build` en el servidor.

## Verificación

Para cada tabla afectada, validar:

```text
/ping → 200
/execute → 200
Sincronización → tabla procesada sin errores
initiallySynced → true
```

