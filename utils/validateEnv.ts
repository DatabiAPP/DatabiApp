// Se ejecuta como efecto secundario al importarse. Debe importarse justo después de
// 'dotenv/config' y antes de cualquier módulo que lea secretos al cargarse (p. ej.
// encryptationUtils), para fallar con un mensaje claro y no con un TypeError.
import { RECOMMENDED_IN_PRODUCTION, validateEnv } from './envRules.js';
const errors = validateEnv();
if (errors.length > 0) {
  throw new Error(
    `Configuración de entorno inválida:\n - ${errors.join('\n - ')}\n` +
      'Revisa .env.example para ver las variables requeridas.'
  );
}

if (process.env.NODE_ENV === 'production') {
  const missing = RECOMMENDED_IN_PRODUCTION.filter(name => !process.env[name]?.trim());
  if (missing.length > 0) {
    console.warn(`[env] Variables sin definir en producción: ${missing.join(', ')}`);
  }
}
