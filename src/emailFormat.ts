import { CUSTOMER_TABLE_NAME } from "./countries";

/** Contact email for reports and statements; distinct from QuickBooks `Email` (electronic invoicing). */
export const CUSTOMER_CONTACT_EMAIL_PARAM = "contactEmail";

export const EMAIL_FORMAT_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

const emailFormatParamsByTable: Readonly<Record<string, readonly string[]>> = {
  [CUSTOMER_TABLE_NAME]: [CUSTOMER_CONTACT_EMAIL_PARAM],
};

export function hasEmailFormat(value: string): boolean {
  return EMAIL_FORMAT_PATTERN.test(value);
}

export function requiresEmailFormat(tableName: string, paramName: string): boolean {
  const table = tableName.trim().toLowerCase();
  const param = paramName.trim().toLowerCase();
  return Object.entries(emailFormatParamsByTable).some(
    ([name, params]) =>
      name.toLowerCase() === table && params.some(candidate => candidate.toLowerCase() === param)
  );
}
