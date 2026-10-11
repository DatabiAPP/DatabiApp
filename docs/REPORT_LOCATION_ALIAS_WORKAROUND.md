# Workaround temporal para alias de ubicación

## Motivo

El reporte de clientes puede recibir el nombre técnico `location.provincia`
desde una versión publicada anterior de `@ikxvxn/databi-sharedtypes`. Mientras
no sea posible publicar una nueva versión de ese paquete, el cliente aplica
localmente estos alias:

| Nombre técnico | Texto visible |
| --- | --- |
| `location.provincia` | Provincia |
| `location.canton` | Cantón |
| `location.distrito` | Distrito |

La corrección temporal está en
[`src/i18n/es.ts`](../src/i18n/es.ts), dentro de
`reportAliases.customer-list.parameters`.

## Despliegue

El workaround forma parte del código de `DATABI-Client`, por lo que se
incluye automáticamente en el build de Vercel. No requiere publicar
`@ikxvxn/databi-sharedtypes`.

Validación local:

```bash
npm run build
```

Después del despliegue, abrir el reporte **Listado de clientes** y confirmar
que los parámetros de ubicación muestran **Provincia**, **Cantón** y
**Distrito**, nunca `location.provincia`, `location.canton` o
`location.distrito`.

## Retiro del workaround

Cuando `@ikxvxn/databi-sharedtypes` publique una versión que contenga los
alias en `src/tableAliases.ts`, seguir estos pasos:

1. Actualizar la versión de `@ikxvxn/databi-sharedtypes` en el cliente.
2. Ejecutar `npm install` para actualizar `package-lock.json`.
3. Confirmar que la versión instalada contiene:

   ```ts
   "location.provincia": "Provincia"
   "location.canton": "Cantón"
   "location.distrito": "Distrito"
   ```

4. Eliminar únicamente el bloque `parameters` temporal de
   `reportAliases.customer-list` en `src/i18n/es.ts`.
5. Eliminar también el comentario `Workaround temporal`.
6. Ejecutar `npm run build`.
7. Verificar nuevamente el reporte de clientes en local y en Vercel.

No eliminar los alias del paquete compartido al retirar el workaround: esos
alias son la solución definitiva y deben permanecer allí.

## Rollback del workaround

Si el cambio causa un problema antes de publicar `sharedtypes`, revertir solo
la modificación local del cliente:

1. Eliminar el comentario `Workaround temporal`.
2. Eliminar el bloque:

   ```ts
   parameters: {
     'location.provincia': 'Provincia',
     'location.canton': 'Cantón',
     'location.distrito': 'Distrito',
   },
   ```

3. Ejecutar `npm run build`.
4. Desplegar nuevamente el commit revertido en Vercel.

El rollback hará que el cliente vuelva a depender del nombre entregado por el
catálogo del servidor o por `sharedtypes`.
