export const COSTA_RICAN_ID_NUMBER_PATTERN = /^\d{8}$/;

export function hasCostaRicanIdNumberFormat(value: string): boolean {
  return COSTA_RICAN_ID_NUMBER_PATTERN.test(value);
}
