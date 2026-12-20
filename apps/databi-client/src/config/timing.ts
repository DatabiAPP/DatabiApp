/**
 * Constantes de tiempo centralizadas para timeouts, delays y debounces.
 */
export const TIMING = {
  // Timeouts de conexión
  CONNECTION_TIMEOUT_MS: 10000,

  // Timeout para operaciones de fuentes de datos que pueden tardar (crear/
  // actualizar con varias tablas, ping y actualización manual de tablas).
  EXTERNAL_DB_OPERATION_TIMEOUT_MS: 60000,

  // Timeout para "Actualizar tablas": puede procesar muchas tablas contra el
  // origen (QuickBooks/Skyvia, ~30s+ por tabla en casos grandes), así que
  // necesita mucho más margen que el resto de operaciones de fuentes de datos.
  MANUAL_TABLE_SYNC_TIMEOUT_MS: 300000,
  SYNC_PROGRESS_POLL_INTERVAL_MS: 5000,
  SYNC_PROGRESS_RETRY_INTERVAL_MS: 10000,
  SYNC_MONITOR_DISCOVERY_INTERVAL_MS: 30000,

  // Delays mínimos para UX (evitar flicker de spinners)
  MIN_SPINNER_MS: 1500,
  MIN_ACTION_DELAY_MS: 700,

  // Debounce
  SEARCH_DEBOUNCE_MS: 300,
} as const;
