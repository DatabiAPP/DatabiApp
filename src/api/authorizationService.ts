import type {
  AuthorizationPolicyResponse,
  CompanyPermissionsResponse,
  CompanyRoleAssignment,
  CreateManagedUserPayload,
  ManagedUser,
  PlatformCapabilitiesResponse,
  UpdateAuthorizationPolicyPayload,
  AuthorizationRoleDefinition,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';

const BASE_PATH = '/authorization';

export function getPlatformCapabilities(signal?: AbortSignal) {
  return apiFetch<PlatformCapabilitiesResponse>(`${BASE_PATH}/platform-capabilities`, { signal });
}

export function getCompanyPermissions(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<CompanyPermissionsResponse>(`${BASE_PATH}/permissions?${query}`, { signal });
}

export function getAuthorizationPolicy(signal?: AbortSignal) {
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy`, { signal });
}

export function updateAuthorizationPolicy(payload: UpdateAuthorizationPolicyPayload) {
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function restoreAuthorizationPolicy(revision: number, expectedRevision: number) {
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy/${revision}/restore`, {
    method: 'POST',
    body: JSON.stringify({ expectedRevision }),
  });
}

export async function getCompanyRoles(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<AuthorizationRoleDefinition[]>(`${BASE_PATH}/roles?${query}`, { signal });
}

export async function getCompanyAssignments(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<CompanyRoleAssignment[]>(`${BASE_PATH}/assignments?${query}`, { signal });
}

export function setCompanyAssignment(payload: {
  companyId: string;
  userId: string;
  roleKey: string;
}) {
  return apiFetch<CompanyRoleAssignment>(`${BASE_PATH}/assignments`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function removeCompanyAssignment(companyId: string, userId: string) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<void>(`${BASE_PATH}/assignments/${userId}?${query}`, { method: 'DELETE' });
}

export function getManagedUsers(search?: string, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (search) query.set('search', search);
  return apiFetch<ManagedUser[]>(`${BASE_PATH}/users?${query}`, { signal });
}

export function createManagedUser(payload: CreateManagedUserPayload) {
  return apiFetch<ManagedUser>(`${BASE_PATH}/users`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
