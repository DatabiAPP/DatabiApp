import { resolve4, resolve6, resolveMx } from 'node:dns/promises';
import { domainToASCII } from 'node:url';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from './errorHandlerUtils.js';

type EmailDnsResolver = {
  resolveMx: typeof resolveMx;
  resolve4: typeof resolve4;
  resolve6: typeof resolve6;
};

const NO_RECORD_CODES = new Set(['ENODATA', 'ENOTFOUND', 'ENONAME']);
const INVALID_DOMAIN_CODES = new Set(['EBADNAME', 'EINVAL']);
const TEMPORARY_DNS_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EREFUSED',
  'ETIMEOUT',
  'ESERVFAIL',
]);

function getDnsErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined;
  return String(error.code);
}

async function hasAddressRecord(
  domain: string,
  resolver: EmailDnsResolver
): Promise<boolean | null> {
  const results = await Promise.allSettled([resolver.resolve4(domain), resolver.resolve6(domain)]);
  if (results.some(result => result.status === 'fulfilled' && result.value.length > 0)) {
    return true;
  }
  const errors = results.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (
    errors.length > 0 &&
    errors.every(error => {
      const code = getDnsErrorCode(error) ?? '';
      return NO_RECORD_CODES.has(code) || INVALID_DOMAIN_CODES.has(code);
    })
  ) {
    return false;
  }
  if (
    errors.length > 0 &&
    errors.every(error => {
      const code = getDnsErrorCode(error);
      return code !== undefined &&
        (NO_RECORD_CODES.has(code) || TEMPORARY_DNS_CODES.has(code));
    })
  ) {
    return null;
  }
  if (errors.length > 0) throw errors[0];
  throw errors[0] ?? new Error('DNS address lookup returned no result');
}

export type EmailDomainCheckResult = 'available' | 'unavailable';

export async function checkEmailDomainMailSupport(
  email: string,
  lang?: string,
  resolver: EmailDnsResolver = { resolveMx, resolve4, resolve6 }
): Promise<EmailDomainCheckResult> {
  const t = getServerTexts(lang);
  const rawDomain = email.trim().toLowerCase().split('@').pop() ?? '';
  const domain = domainToASCII(rawDomain);
  assertOrThrow(domain.length > 0, 400, t.AUTH_EMAIL_DOMAIN_NO_MAIL);

  let mxRecords;
  try {
    mxRecords = await resolver.resolveMx(domain);
  } catch (error: unknown) {
    const code = getDnsErrorCode(error);
    if (code && INVALID_DOMAIN_CODES.has(code)) {
      assertOrThrow(false, 400, t.AUTH_EMAIL_DOMAIN_NO_MAIL);
    }
    if (!code) throw error;
    if (TEMPORARY_DNS_CODES.has(code)) return 'unavailable';
    if (!NO_RECORD_CODES.has(code)) throw error;
    const hasAddress = await hasAddressRecord(domain, resolver);
    if (hasAddress === true) return 'available';
    if (hasAddress === null) return 'unavailable';
    assertOrThrow(false, 400, t.AUTH_EMAIL_DOMAIN_NO_MAIL);
  }

  const mailExchanges = mxRecords.filter(record => record.exchange !== '.');
  if (mailExchanges.length > 0) return 'available';
  if (mxRecords.length === 0) {
    const hasAddress = await hasAddressRecord(domain, resolver);
    if (hasAddress === true) return 'available';
    if (hasAddress === null) return 'unavailable';
  }
  assertOrThrow(false, 400, t.AUTH_EMAIL_DOMAIN_NO_MAIL);
}
