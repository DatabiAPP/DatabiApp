import fs from 'fs/promises';
import axios from 'axios';

const BASE = process.env.BASE_URL || 'http://localhost:3001';

async function wait(ms: number) { return new Promise<void>(r => setTimeout(r, ms)); }

async function waitForServer(url: string, options: { retries?: number; delay?: number } = {}) {
  const { retries = 10, delay = 1000 } = options;
  for (let i = 0; i < retries; i++) {
    try {
      await axios.get(url + '/');
      console.log(`Servidor disponible en ${url}`);
      return;
    } catch (err: unknown) {
      // intentamos de nuevo
      const code = (err as any)?.code || (err as any)?.response?.status || 'N/A';
      console.log(`Intento ${i + 1}/${retries}: servidor no disponible (${code}). Reintentando en ${delay}ms...`);
      await wait(delay);
    }
  }
  throw new Error(`No se pudo conectar al servidor en ${url} después de ${retries} intentos`);
}

async function main() {
  try {
    console.log(`Comprobando servidor en ${BASE}...`);
    await waitForServer(BASE, { retries: 15, delay: 1000 });

    const raw = await fs.readFile(new URL('./data.json', import.meta.url));
    const companies: Array<any> = JSON.parse(raw.toString());

    for (const c of companies) {
      console.log('Creando company:', c.name);
      let createRes;
      try {
        createRes = await axios.post(`${BASE}/companies`, c);
      } catch (e: unknown) {
        console.error('Error creando company', (e as any)?.response?.data || (e as any)?.message || e);
        continue; // seguir con el siguiente company
      }

      const created = createRes.data;
      const companyId = created._id || created.id || (created._doc && created._doc._id);
      console.log('Creada company id=', companyId);

      // Evitar duplicados: si la compañía creada ya incluye businesses en la respuesta,
      // no volver a añadir los mismos. Comparamos por nombre (si existe).
      const existingBusinessNames = new Set<string>();
      if (Array.isArray(created.businesses)) {
        for (const eb of created.businesses) {
          if (eb && (eb.name || eb._doc?.name)) existingBusinessNames.add((eb.name || eb._doc?.name).toString());
        }
      }

      if (Array.isArray(c.businesses) && c.businesses.length > 0) {
        for (const b of c.businesses) {
          const bName = (b.name || '').toString();
          if (bName && existingBusinessNames.has(bName)) {
            console.log(`  Skipping business '${bName}' because it already exists on company ${companyId}`);
            continue;
          }
          try {
            console.log(`  Agregando business '${bName}' a company ${companyId}`);
            await axios.post(`${BASE}/companies/${companyId}/businesses`, b);
          } catch (e: unknown) {
            console.error('Error agregando business', (e as any)?.response?.data || (e as any)?.message || e);
          }
        }
      }
    }

      // Ahora seed de external DBs
      try {
        const rawExt = await fs.readFile(new URL('./externalDbs.json', import.meta.url));
        // El endpoint de Skyvia es una credencial (la URL da acceso a los datos): no vive en el repo.
        const seedEndpointUrl = process.env.SEED_ENDPOINT_URL;
        if (!seedEndpointUrl) {
          throw new Error('Define SEED_ENDPOINT_URL con el endpoint de Skyvia para sembrar externalDbs');
        }
        const externalDbs: Array<any> = JSON.parse(
          rawExt.toString().replaceAll('${SEED_ENDPOINT_URL}', seedEndpointUrl)
        );

        for (const e of externalDbs) {
          console.log('Creando externalDb:', e.name);
          let createRes;
          try {
            createRes = await axios.post(`${BASE}/external-dbs`, e);
          } catch (er: unknown) {
            console.error('Error creando externalDb', (er as any)?.response?.data || (er as any)?.message || er);
            continue;
          }

          const created = createRes.data;
          const externalDbId = created._id || created.id || (created._doc && created._doc._id);
          console.log('Creada externalDb id=', externalDbId);

          const existingTableNames = new Set<string>();
          if (Array.isArray(created.tables)) {
            for (const t of created.tables) {
              if (t && (t.name || t._doc?.name)) existingTableNames.add((t.name || t._doc?.name).toString());
            }
          }

          if (Array.isArray(e.tables) && e.tables.length > 0) {
            for (const tbl of e.tables) {
              const tblName = (tbl.name || '').toString();
              if (tblName && existingTableNames.has(tblName)) {
                console.log(`  Skipping table '${tblName}' because it already exists on externalDb ${externalDbId}`);
                continue;
              }
              try {
                console.log(`  Agregando table '${tblName}' a externalDb ${externalDbId}`);
                await axios.post(`${BASE}/external-dbs/${externalDbId}/tables`, tbl);
              } catch (er: unknown) {
                console.error('Error agregando table', (er as any)?.response?.data || (er as any)?.message || er);
              }
            }
          }
        }
      } catch (errExt) {
        console.error('Error en seed de externalDbs:', errExt);
      }

      console.log('Seed via routes completado.');
  } catch (err) {
    console.error('Error en seed_via_routes:', err);
    process.exit(1);
  }
}

// Ejecuta cuando se corre directamente
if (process.argv[1] && (import.meta.url === `file://${process.argv[1]}` || process.argv[1].endsWith('seed_via_routes.ts'))) {
  main();
}

export { main };


