const CURRENT_COMPANY_STORAGE_KEY = 'databi.currentCompanyId';

/** Guarda la empresa activa para recuperar el contexto tras una recarga. */
export function saveCurrentCompanyId(companyId: string): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(CURRENT_COMPANY_STORAGE_KEY, companyId);
}

/** Obtiene la empresa activa que se eligió durante esta sesión del navegador. */
export function getStoredCurrentCompanyId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(CURRENT_COMPANY_STORAGE_KEY);
}

/** Elimina el contexto de empresa al cerrar la sesión. */
export function clearStoredCurrentCompanyId(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(CURRENT_COMPANY_STORAGE_KEY);
}
