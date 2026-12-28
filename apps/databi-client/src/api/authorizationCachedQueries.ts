import { AUTHZ_CACHE_TTL_MS, getScopedCached } from './scopedCache';
import * as authorizationService from './authorizationService';

export function getAccountCapabilitiesCached(
  scopeKey: string,
  companyId?: string,
  signal?: AbortSignal
) {
  return getScopedCached(
    `account-capabilities:${scopeKey}:${companyId ?? 'none'}`,
    (abortSignal) => authorizationService.getAccountCapabilities(companyId, abortSignal),
    { signal, ttlMs: AUTHZ_CACHE_TTL_MS }
  );
}

export function getCompanyRolesCached(
  scopeKey: string,
  companyId: string,
  signal?: AbortSignal
) {
  return getScopedCached(
    `company-roles:${scopeKey}:${companyId}`,
    (abortSignal) => authorizationService.getCompanyRoles(companyId, abortSignal),
    { signal, ttlMs: AUTHZ_CACHE_TTL_MS }
  );
}

export function getDelegableCompanyPermissionsCached(
  scopeKey: string,
  companyId: string,
  signal?: AbortSignal
) {
  return getScopedCached(
    `delegable-permissions:${scopeKey}:${companyId}`,
    (abortSignal) => authorizationService.getDelegableCompanyPermissions(companyId, abortSignal),
    { signal, ttlMs: AUTHZ_CACHE_TTL_MS }
  );
}
