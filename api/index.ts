import app from '../app.js';
import { startServer } from '../app.js';
import { syncAllDatabases } from '../externalDbHelpers/externalDbGenericMaster.js';
import { initGeoDb } from '../models/Geographic.js';

// Inicializar datos geográficos en Vercel Serverless
try {
  await initGeoDb();
  console.log('[API] Conexión GEO_CR lista');
} catch (error) {
  console.error('[initGeoDb] Error:', error);
}

// Sincronizar bases de datos externas (esperando a que termine)
try {
  await syncAllDatabases();
  console.log('[API] Sincronización de BD externas completada');
} catch (error) {
  console.error('[API] Error sincronizando bases de datos:', error);
}

// Iniciar servidor y esperar a que MongoDB conecte antes de aceptar requests
try {
  await startServer();
  console.log('[API] MongoDB conectado y servidor listo');
} catch (error) {
  console.error('[API] Error iniciando servidor:', error);
  process.exit(1);
}

export default app;

// Configuración para Vercel
export const config = {
  runtime: 'nodejs',
  maxDuration: 60,
};
