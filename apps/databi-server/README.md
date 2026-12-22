# Servidor DATABI

Consulta la [constitución del servidor](constitución.md) para el alcance, el roadmap y las especificaciones por feature, y la [guía de contribución](CONTRIBUTING.md) para las convenciones de ingeniería.

## Shared types

El servidor enlaza el workspace `@dyland.blue/databi-sharedtypes` mediante el alias
`@ikxvxn/databi-sharedtypes`. Para cambiar un contrato, sigue la [guía de SharedTypes](../../packages/sharedtypes/CONTRIBUTING.md) y valida los consumidores siguiendo el [README del monorepo](../../README.md). No es necesario publicar el paquete.

## Especificaciones full-stack

- [Observabilidad de sincronización de fuentes de datos](../../docs/features/2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md)
- [Aislamiento multiempresa: autorización y fachada RBAC](../../docs/features/2026-11-28-Acceso-y-empresas/requerimientos.md)
- [Parámetros obligatorios por empresa](../../docs/features/2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md)
- [Filtro por fecha de importación](../../docs/features/2026-11-29-Filtro-por-fecha-de-importacion/requerimientos.md)

Cambiar una concesión existente (por ejemplo, quitar `report:export` a `employee`) se hace en
**Matriz de permisos** y no requiere un despliegue. Una acción nueva no se activa con solo agregarla
a MongoDB: primero registra el recurso/acción en SharedTypes y en `AUTHORIZATION_CATALOG`,
conecta la operación a la acción en su ruta protegida y agrega una prueba. Tras desplegar
el código con el contrato actualizado, la acción aparece en la matriz sin concesiones iniciales; un admin
de plataforma debe otorgarla explícitamente.

**Usuarios y roles de empresa.** «Crear usuario» en Gestión de usuarios muestra la empresa
seleccionada en el encabezado y permite elegir un rol inicial de empresa mediante
`POST /authorization/company-users`. No se ofrece `admin` en el formulario: ese rol queda
reservado a cuentas con privilegios de plataforma. El rol `analyst` solo puede leer recursos y
ejecutar reportes; no puede exportar ni modificar información o permisos. La API global
`POST /authorization/users` conserva su contrato de crear una cuenta sin empresa ni rol, pero ya
no se usa en esos formularios. «Usuarios y roles» solo administra las cuentas ya vinculadas a la
empresa activa: `PUT /authorization/assignments` cambia el rol de un miembro
existente; el Empresario puede usarlo con `company_membership.update` solo para asignar roles
inferiores. La creación de cuentas y la gestión de acceso a empresas se realiza desde Gestión de
usuarios.
La jerarquía se guarda con cada rol y se publica en SharedTypes: Admin (4) > Empresario (3) >
Empleado (2) > Analista (1). Un actor solo administra roles de nivel inferior; el rol superior
puede administrar miembros de su mismo nivel, sujeto a las restricciones de cuentas de
plataforma y protección del último administrador. El Empresario puede cambiar Empleados o
Analistas, pero no asignar otro Empresario ni cambiar a un miembro a un nivel igual o superior.

Para dar acceso a otra empresa a una cuenta ya existente, «Gestionar empresas» en Gestión de
usuarios muestra únicamente las empresas disponibles para ese operador y vincula la cuenta como
Empleado. El cambio posterior de rol se realiza en «Usuarios y roles» para esa empresa.

En «Gestión de usuarios», la lista paginada incluye los nombres de las empresas de cada cuenta.
El modal «Gestionar empresas» consulta `GET /authorization/users/:userId/memberships`: muestra
las membresías actuales y las empresas donde el operador puede vincular la cuenta. Las altas
usan el rol inicial `employee`; cada alta o baja reutiliza las rutas de asignaciones y comprueba
los permisos de la empresa. Quitar una membresía no elimina la cuenta ni sus demás accesos.

Para validar SharedTypes localmente desde la raíz del monorepo:

```powershell
pnpm exec turbo run test --filter=@dyland.blue/databi-sharedtypes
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
