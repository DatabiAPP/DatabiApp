// src/utils/formatOrigin.ts

/**
 * Formatea un typeOfOrigin: mayúscula inicial en cada palabra y guiones bajos por espacios.
 * Ejemplo: 'quickbooks_desktop' => 'QuickBooks Desktop'
 */
export function formatOrigin(origin: string): string {
  if (!origin) return '';
  return origin
    .split('_')
    .map((word) => {
      if (word.toLowerCase() === 'quickbooks') return 'QuickBooks';
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}
