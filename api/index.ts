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

// Iniciar servidor (si está disponible en el contexto)
startServer().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

export default app;

// Configuración para Vercel
export const config = {
  runtime: 'nodejs',
  maxDuration: 60,
};
