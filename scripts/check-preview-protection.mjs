#!/usr/bin/env node
// Verifica, SIN credenciales ni cookies, si una URL de Vercel está protegida por Vercel
// Authentication. Sirve para comprobar que un despliegue Preview (Client o Server) no quedó
// público. Ver docs/PREVIEW_PROTECTION.md.
//
//   node scripts/check-preview-protection.mjs <url> [<url>...]
//   node scripts/check-preview-protection.mjs --expect-public <url>   (p. ej. el dominio de producción)
//
// Códigos de salida: 0 todo como se esperaba, 1 alguna URL NO está como se esperaba,
// 2 hubo resultados no concluyentes (URL inexistente, error de red, etc.) y ninguno falló.

import { pathToFileURL } from 'node:url';

const MAX_REDIRECTS = 3;

function normalize(rawUrl) {
  return /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
}

const isVercelHost = hostname => hostname === 'vercel.com' || hostname.endsWith('.vercel.com');

/**
 * Clasifica una URL pidiéndola sin autenticación.
 *  - protected: 401/403, o una redirección al login de vercel.com.
 *  - exposed: respondió contenido (2xx), directamente o tras redirecciones dentro del mismo sitio
 *    (por ejemplo la app mandando a /login).
 *  - inconclusive: no existe, error de red, redirige a otro dominio, etc.
 */
export async function checkUrl(rawUrl, { fetchImpl = fetch } = {}) {
  let current = normalize(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response;
    try {
      response = await fetchImpl(current, {
        redirect: 'manual',
        headers: {
          Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
          'User-Agent': 'databi-preview-protection-check',
        },
      });
    } catch (error) {
      return { url: rawUrl, verdict: 'inconclusive', detail: `error de red: ${error.cause?.code ?? error.message}` };
    }

    // No se lee el cuerpo: se cancela para liberar la conexión y poder terminar sin forzar la salida.
    await response.body?.cancel().catch(() => {});
    const { status } = response;
    if (status === 401 || status === 403) {
      return { url: rawUrl, verdict: 'protected', status, detail: `respondió ${status} sin credenciales` };
    }
    if (status >= 200 && status < 300) {
      return { url: rawUrl, verdict: 'exposed', status, detail: `respondió ${status} sin credenciales (${current})` };
    }
    if (status >= 300 && status < 400) {
      const location = response.headers.get('location');
      if (!location) return { url: rawUrl, verdict: 'inconclusive', status, detail: `${status} sin Location` };
      const next = new URL(location, current);
      if (isVercelHost(next.hostname)) {
        return { url: rawUrl, verdict: 'protected', status, detail: `redirige al login de Vercel (${next.hostname})` };
      }
      if (next.hostname !== new URL(current).hostname) {
        return { url: rawUrl, verdict: 'inconclusive', status, detail: `redirige a otro dominio: ${next.hostname}` };
      }
      current = next.toString();
      continue;
    }
    if (status === 404) {
      return { url: rawUrl, verdict: 'inconclusive', status, detail: '404: la URL no existe o el despliegue ya no está' };
    }
    return { url: rawUrl, verdict: 'inconclusive', status, detail: `respuesta inesperada ${status}` };
  }
  return { url: rawUrl, verdict: 'inconclusive', detail: `más de ${MAX_REDIRECTS} redirecciones` };
}

export function evaluate(results, expectPublic) {
  const expected = expectPublic ? 'exposed' : 'protected';
  const wrong = results.filter(r => r.verdict !== 'inconclusive' && r.verdict !== expected);
  const unknown = results.filter(r => r.verdict === 'inconclusive');
  return { wrong, unknown, exitCode: wrong.length ? 1 : unknown.length ? 2 : 0 };
}

async function main() {
  const args = process.argv.slice(2);
  const expectPublic = args.includes('--expect-public');
  const urls = args.filter(arg => !arg.startsWith('--'));
  if (urls.length === 0) {
    console.error('Uso: node scripts/check-preview-protection.mjs [--expect-public] <url> [<url>...]');
    process.exitCode = 2;
    return;
  }

  const results = [];
  for (const url of urls) results.push(await checkUrl(url));

  const label = { protected: 'PROTEGIDA ', exposed: 'PÚBLICA   ', inconclusive: 'NO CONCLUYENTE' };
  for (const r of results) console.log(`${label[r.verdict]} ${r.url}\n           ${r.detail}`);

  const { wrong, unknown, exitCode } = evaluate(results, expectPublic);
  console.log('');
  if (wrong.length) {
    console.log(
      expectPublic
        ? `FALLA: ${wrong.length} URL(s) esperadas como públicas están protegidas.`
        : `FALLA: ${wrong.length} URL(s) están PÚBLICAS. Activa Vercel Authentication (docs/PREVIEW_PROTECTION.md).`
    );
  } else if (unknown.length) {
    console.log(`Sin fallas, pero ${unknown.length} resultado(s) no concluyente(s): revisa las URL.`);
  } else {
    console.log('OK: todas las URL están como se esperaba.');
  }
  // exitCode (y no process.exit) deja que Node cierre las conexiones antes de terminar.
  process.exitCode = exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
