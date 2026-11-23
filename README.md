# Servidor DATABI

## Shared types

El servidor consume `@dyland.blue/databi-sharedtypes` mediante el alias público
`@ikxvxn/databi-sharedtypes`. Si se modifica el contrato compartido, compílalo y publica una nueva
versión de `../databi-sharedtypes`; después actualiza e instala la versión en Server y Client.
No ejecutes el flujo de publicación como parte de un build normal.

Cambiar una concesión existente (por ejemplo, quitar `report:export` a `employee`) se hace en
**Matriz de permisos** y no requiere un despliegue. Una acción nueva no se activa con solo agregarla
a MongoDB: primero registra el recurso/acción en SharedTypes y en `AUTHORIZATION_CATALOG`,
conecta la operación a la acción en su ruta protegida, agrega una prueba y publica el contrato si
cambió. Tras desplegar el código, la acción aparece en la matriz sin concesiones iniciales; un admin
de plataforma debe otorgarla explícitamente.

Para validar SharedTypes localmente antes de publicar:

```powershell
Set-Location ..\databi-sharedtypes
npm ci
npm run build
```

## Primer acceso de autorización

Tras crear o verificar la cuenta operadora de Databi, prepara el acceso inicial en dos pasos:

1. Revisa el usuario por correo y simula la concesión de capacidades. Agrega `--confirm` solo después de comprobar el resultado:

   ```powershell
   npm run bootstrap:authorization-admin -- <correo-admin-verificado>
   npm run bootstrap:authorization-admin -- <correo-admin-verificado> --confirm
   ```

   Solo para la cuenta inicial confirmada por un operador cuando su correo no puede verificarse,
   usa `--allow-unverified-initial-account`. El comando comprueba que exista una contraseña local
   y, con `--confirm`, marca la cuenta verificada e inserta sus capacidades dentro de la misma
   transacción:

   ```powershell
   npm run bootstrap:authorization-admin -- <correo-admin> --allow-unverified-initial-account
   npm run bootstrap:authorization-admin -- <correo-admin> --allow-unverified-initial-account --confirm
   ```

2. Prepara un JSON revisado con objetos `{ "email", "companyId", "roleKey" }` para cada relación actual usuario/empresa. El comando valida que el mapa cubra todas las relaciones existentes y no infiere roles del campo legado `User.roles`:

   ```powershell
   npm run migrate:authorization-assignments -- <ruta-al-mapa.json>
   npm run migrate:authorization-assignments -- <ruta-al-mapa.json> --confirm
   ```

Ambos comandos requieren `MONGO_URI`; el arranque en modo de simulación no modifica asignaciones ni capacidades.

Para una cuenta operadora inicial con exactamente una empresa en `User.companyIds`, revisa primero
la asignación heredada y después aplícala explícitamente. El comando no usa `User.roles` y se
detiene si encuentra cero, varias o una asignación distinta:

```powershell
npm run assign:initial-admin-company -- <correo-admin>
npm run assign:initial-admin-company -- <correo-admin> --confirm
```
