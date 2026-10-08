# Protección de entornos Preview (Vercel Authentication)

Cada Pull Request o rama que se sube a GitHub genera un despliegue **Preview** con una URL propia
(`databi-client-git-<rama>-<equipo>.vercel.app`). Sin protección, cualquiera que conozca o adivine
esa URL puede abrir código sin terminar y datos de prueba. Este documento deja esos despliegues
accesibles solo para el equipo.

> **Qué se puede automatizar y qué no.** Activar la protección es una opción del panel de Vercel
> (nada en el código la enciende). Lo que sí está en el repositorio es: el soporte para que un
> Client en Preview siga funcionando contra un Server protegido, un script que **verifica** que la
> protección está activa, y este procedimiento.

## 1. Activar Vercel Authentication (una vez por proyecto)

Hacerlo en **los dos** proyectos: `DATABI-Client` y `DATABI-Server`. El Server también: ahí vive la
API y la base de datos de pruebas.

1. Vercel → proyecto → **Settings** → **Deployment Protection**.
2. **Vercel Authentication**: activar.
3. Alcance (*Protection scope*): **Standard Protection**. Protege todos los despliegues
   (Preview y URLs de despliegue) **excepto los dominios de producción**, que deben seguir públicos.
   No elegir *All Deployments*: bloquearía a los usuarios en producción.
4. Guardar.

Notas:

- Está disponible en todos los planes. *Password Protection* **no** está en Hobby.
- En Hobby solo puede haber **un usuario externo** por cuenta; para dar acceso a más personas hace
  falta el plan Pro. Quien no tenga acceso verá un login de Vercel y podrá pedirlo.
- En *Team Settings* se puede fijar este valor como predeterminado para los proyectos nuevos.
- Los proyectos antiguos pueden tener la protección en **None**: no asumir que ya está activa.

## 2. Que el Client en Preview pueda llamar al Server protegido

Con el Server protegido, el proxy `/backend` del Client en Preview recibiría el muro de login de
Vercel en lugar de la API. Solución: *Protection Bypass for Automation* del proyecto Server.

1. **Server** → Settings → Deployment Protection → *Protection Bypass for Automation* →
   **Add secret** (nombre sugerido: `Client preview proxy`). Copiar el valor.
2. **Client** → Settings → Environment Variables → agregar:
   - Name: `SERVER_PROTECTION_BYPASS_SECRET`
   - Value: el secreto copiado
   - Environments: **solo Preview** (dejarla fuera de Production y Development)
3. **Volver a desplegar** el Client en Preview: la variable se lee al compilar
   (`next.config.ts`).

Cómo funciona: el proxy agrega `?x-vercel-protection-bypass=<secreto>` a la petición que hace al
Server, **en el servidor**. El navegador nunca lo ve (verificado: no aparece en el HTML, en los
archivos de `.next/static` ni en las cabeceras de respuesta). El Server redacta ese parámetro en sus
logs (`utils/logSafety.ts`). Si la variable no existe, no se agrega nada.

Tratar el secreto como una credencial: no ponerlo en el código, no compartirlo, y rotarlo desde el
panel si se filtra (después hay que volver a desplegar el Client).

## 3. Aislar los datos y secretos de Preview

Proteger la URL no basta si un Preview usa la base de datos de producción. En el Server, cada
variable debe tener **valores distintos para Production y Preview** (Settings → Environment
Variables, eligiendo el ámbito):

| Variable | En Preview debe ser |
| --- | --- |
| `MONGO_URI`, `TENANT_CLUSTER_URI`, `GEO_MONGO_URI` | Un cluster/base de **pruebas**, nunca el de producción |
| `SESSION_SECRET` | Distinta de la de producción (si no, una sesión de Preview valdría en producción) |
| `ENCRYPTION_KEY`, `ENCRYPTION_IV` | Propias de la base de pruebas (no copiar las de producción) |
| `CRON_SECRET` | Distinta |
| `BLOB_READ_WRITE_TOKEN` | De un **Blob Store de pruebas**; si no, Preview escribiría archivos en el de producción |
| `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_REDIRECT_URI` | Ver sección 4 |
| `FRONTEND_BASE_URL`, `CORS_ALLOWED_ORIGINS` | La URL exacta del Client en Preview (sección 4) |

Revisar también que **ninguna variable de Production esté marcada como "All Environments"**: una
variable sin ámbito se copia a Preview. Comprobación rápida: en cada variable sensible mirar la
columna *Environments*.

`vercel.json` del Server fija `NODE_ENV=production`, así que los Preview del Server se comportan
como producción (cookies `Secure`, CORS solo `https`, sin `localhost`).

## 4. URLs de Preview, CORS y login con Google

- CORS **solo acepta orígenes exactos** (ver [CORS_CSRF.md](./CORS_CSRF.md)). No se admiten
  comodines como `https://*-equipo.vercel.app`: cualquiera puede crear un proyecto cuyo nombre
  termine igual y suplantarlo.
- Por eso conviene asignar **dominios estables** a la rama `development` (p. ej. `dev.databi.com`
  para el Client y `dev-api.databi.com` para el Server) y listar solo esos en el Server, ámbito
  Preview:
  `FRONTEND_BASE_URL=https://dev.databi.com` y, si hace falta, `CORS_ALLOWED_ORIGINS`.
- Los Preview de una rama o PR con URL propia **no podrán llamar al Server** (CORS responde 403)
  salvo que se agregue su origen a mano. Es intencional: es la contrapartida de CORS estricto.
- Google OAuth exige registrar cada URL de redirección. Registrar solo la del dominio estable
  (`GOOGLE_REDIRECT_URI`) y usar email y contraseña en el resto de previews.

## 5. Verificar

Con el script del repositorio (sin dependencias, necesita Node 20+). Pide las URL **sin credenciales
ni cookies**, como lo haría un desconocido:

```bash
# Los Preview deben salir PROTEGIDOS (salida 0)
node scripts/check-preview-protection.mjs https://<client-preview> https://<server-preview>

# El dominio de producción debe seguir PÚBLICO (salida 0)
node scripts/check-preview-protection.mjs --expect-public https://<dominio-de-produccion>
```

Salida: `0` todo como se esperaba · `1` alguna URL **no** está como se esperaba (un Preview público)
· `2` resultado no concluyente (URL inexistente, error de red...).

Una URL se considera protegida si responde `401/403` o redirige al login de `vercel.com`; pública
si devuelve contenido, incluso tras redirecciones dentro del mismo sitio (una app que manda a
`/login` sigue siendo pública).

Comprobación manual: abrir la URL de Preview en una ventana de incógnito. Debe pedir login de
Vercel.

Además, comprobar que un Preview protegido **sigue funcionando para el equipo**: iniciar sesión en
Vercel, abrir el Client en Preview y entrar a *Listados generales*; si aparece un error de red o de
CORS, revisar las secciones 2 y 4.

## 6. Qué NO cubre esto

- **El código en GitHub.** Proteger los Preview no oculta el repositorio: confirmar en GitHub
  (*Settings → General → Danger Zone*) que `DATABI-Client` y `DATABI-Server` son **privados**. No se
  pudo verificar desde aquí (la CLI de GitHub no estaba autenticada).
- **Producción.** Es público a propósito; se protege con autenticación, CORS y límites de tasa
  (ver los otros documentos de esta carpeta).
- Vercel agrega `X-Robots-Tag: noindex` a los Preview, por lo que los buscadores no los indexan,
  pero eso **no impide el acceso**: es una capa extra, no una protección.

## 7. Resumen del checklist

- [ ] Vercel Authentication + Standard Protection activo en **Client** y **Server**.
- [ ] Secreto de bypass creado en Server y `SERVER_PROTECTION_BYPASS_SECRET` (solo Preview) en Client.
- [ ] Variables de Preview del Server apuntan a base, Blob y secretos **de pruebas**.
- [ ] `FRONTEND_BASE_URL`/`CORS_ALLOWED_ORIGINS` de Preview con el origen exacto del Client.
- [ ] `node scripts/check-preview-protection.mjs` da `0` para los Preview y `--expect-public` da `0`
      para producción.
- [ ] Repositorios de GitHub privados.
