# Cabeceras HTTP de seguridad

Protegen al navegador del usuario contra XSS, clickjacking y degradación a HTTP.

## Dónde se configura cada cosa

| Cabecera | Client (Next.js) | Server (Express) |
| --- | --- | --- |
| `Content-Security-Policy` | [`src/middleware.ts`](../src/middleware.ts) (nonce por petición) | `helmet` en `app.ts`: `default-src 'none'; frame-ancestors 'none'` |
| `Strict-Transport-Security` | [`next.config.ts`](../next.config.ts) | `helmet` en `app.ts` |
| `X-Frame-Options: DENY` | [`next.config.ts`](../next.config.ts) | `helmet` en `app.ts` |
| `X-Content-Type-Options: nosniff` | [`next.config.ts`](../next.config.ts) | `helmet` (por defecto) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | `no-referrer` |
| `Permissions-Policy` | [`next.config.ts`](../next.config.ts) | `app.ts` |
| `X-Powered-By` | eliminada (`poweredByHeader: false`) | eliminada por `helmet` |

El CSP del Client no va en `next.config.ts` porque lleva un valor distinto en cada
petición (el nonce).

## CSP del Client

```
default-src 'self';
script-src 'self' 'nonce-<N>' 'strict-dynamic';   (+ 'unsafe-eval' solo en desarrollo)
style-src 'self' 'unsafe-inline';
img-src 'self' blob: data:;
font-src 'self';
connect-src 'self';                                (+ ws: wss: solo en desarrollo)
frame-src 'self' blob:;                            (vista previa de PDF de reportes)
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

- **Scripts:** solo se ejecutan los que llevan el nonce de esa respuesta. Un `<script>`
  inyectado por un atacante no lo tiene y el navegador lo bloquea.
- **Marcos (`frame-src`):** solo `'self'` y `blob:`. La vista previa de un archivo PDF de reporte se muestra en un
  `<iframe>` con una URL `blob:` que crea la propia app; ningún sitio externo puede embeberse.
- **Estilos:** permiten `'unsafe-inline'` porque Radix y los gráficos emiten `style=`.
  Es una concesión aceptada; los scripts sí van estrictos.
- **`connect-src 'self'`:** todo el tráfico al backend pasa por el rewrite same-origin
  `/backend` (ver `next.config.ts`), por eso no hace falta listar el dominio del API.

### Consecuencia: renderizado dinámico

Un nonce distinto por petición exige que ninguna página esté prerenderizada. El
`layout.tsx` raíz llama a `await headers()`, lo que fuerza el render dinámico de todo
el árbol (en el build todas las rutas salen como `ƒ`). **No quitar esa llamada**: sin
ella las páginas vuelven a ser estáticas, sus scripts no llevan nonce y el CSP rompe
la app.

## Agregar un origen externo

Si se incorpora un servicio externo (API directa, CDN, fuentes, iframe), hay que
declararlo en `buildCsp` de `src/middleware.ts` en la directiva que corresponda
(`connect-src`, `img-src`, `font-src`...). Sin eso el navegador lo bloqueará y en la
consola aparece `Refused to ... because it violates the following Content Security
Policy directive`.

No agregar `'unsafe-inline'` ni `'unsafe-eval'` a `script-src` para "arreglar" un
bloqueo: anula la protección contra XSS.

## Decisiones que conviene recordar

- **Impresión de reportes.** `printReport` abre el HTML de impresión como `blob:`, y
  esos documentos **heredan el CSP** de quien los crea. Por eso el HTML que genera el
  Server ya no trae un `<script>window.print()</script>` inline (el CSP lo bloquearía):
  el Client llama a `print()` cuando la ventana termina de cargar.
- **Zod.** Zod v4 sondea `new Function` para su compilador JIT y eso se reporta como
  violación de CSP. [`src/lib/zod.ts`](../src/lib/zod.ts) lo desactiva con
  `z.config({ jitless: true })`; los validadores deben importar `z` desde ahí y no
  desde `'zod'`.
- **`unsafe-eval` en desarrollo.** React/Next lo necesitan en `next dev`; en el build
  de producción no está.

## Cómo verificar

```bash
npm run build && npx next start -p 3100
curl -I http://localhost:3100/login        # revisar las cabeceras
```

En el navegador, abrir la consola y navegar por login, inicio y reportes: no debe
aparecer ningún mensaje de violación de CSP. También se puede registrar con
`document.addEventListener('securitypolicyviolation', console.log)`.

Despliegue: el Client y el Server se publican por separado. Si el Client con CSP se
despliega antes que el Server, la impresión no se dispara sola hasta que se despliegue
el Server nuevo (el script inline viejo queda bloqueado), pero la ventana sí abre.
