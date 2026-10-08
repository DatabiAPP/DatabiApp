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