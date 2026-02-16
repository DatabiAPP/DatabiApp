/**
 * Constantes de tiempo centralizadas para timeouts, delays y debounces.
 */
export const TIMING = {
  // Timeouts de conexión
  CONNECTION_TIMEOUT_MS: 10000,

  // Delays mínimos para UX (evitar flicker de spinners)
  MIN_SPINNER_MS: 1500,
  MIN_ACTION_DELAY_MS: 700,

  // Debounce
  SEARCH_DEBOUNCE_MS: 300,
} as const;
