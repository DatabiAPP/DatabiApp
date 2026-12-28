// El bypass de Vercel Deployment Protection viaja como parámetro de la URL
// (?x-vercel-protection-bypass=...). Los logs no deben conservarlo.
const SENSITIVE_QUERY_PARAMS = ['x-vercel-protection-bypass', 'x-vercel-set-bypass-cookie'];

export function redactUrl(url: string | undefined): string {
  if (!url) return '';
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return url;

  const params = new URLSearchParams(url.slice(queryStart + 1));
  let redacted = false;
  for (const name of SENSITIVE_QUERY_PARAMS) {
    if (params.has(name)) {
      params.set(name, '[REDACTED]');
      redacted = true;
    }
  }
  return redacted ? `${url.slice(0, queryStart)}?${params.toString()}` : url;
}

const SENSITIVE_TRACE_VALUE = /\b(password|secret|token|credential|cookie|authorization|api[_-]?key)\b([\s"']*[:=][\s"']*)[^\s,;]+/gi;
const RESOURCE_NAME_LABELS = new Set([
  'name', 'nombre', 'fullname', 'nombrecompleto', 'customername', 'clientname',
  'nombrecliente', 'nombredelcliente', 'companyname', 'businessname', 'razonsocial',
  'displayname', 'nombreparamostrar',
]);

export function isResourceNameLabel(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return RESOURCE_NAME_LABELS.has(normalized);
}

export function redactTraceLine(line: string): string {
  return line
    .replace(/https?:\/\/\S+/gi, '[URL]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(SENSITIVE_TRACE_VALUE, '$1$2[REDACTED]')
    .replace(/\b(request|response)\s+body\b.*$/i, '$1 body [REDACTED]')
    .slice(0, 500);
}

const NON_AUDITABLE_REPORT_FILTER_KEYS = new Set(['page', 'pageSize']);

/** Removes pagination keys (`page`, `pageSize`) so they are never persisted or projected in activity log filters. */
export function omitPaginationFromReportFilters<T>(value: T): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  if (
    !Object.prototype.hasOwnProperty.call(record, 'page') &&
    !Object.prototype.hasOwnProperty.call(record, 'pageSize')
  ) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(record).filter(([key]) => !NON_AUDITABLE_REPORT_FILTER_KEYS.has(key))
  ) as T;
}
