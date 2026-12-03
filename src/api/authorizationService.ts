import type {
  AuthorizationPolicyResponse,
  AuthorizationGrant,
  CompanyPermissionsResponse,
  CompanyRoleAssignment,
  CreateManagedUserPayload,
  IPaginatedResponse,
  ManagedUser,
  PlatformCapabilitiesResponse,
  UpdateAuthorizationPolicyPayload,
  AuthorizationRoleDefinition,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';

const BASE_PATH = '/authorization';

export type HierarchicalAuthorizationRole = AuthorizationRoleDefinition & {
  hierarchyLevel: number;
  permissions?: CompanyRolePermission[];
};

export type CompanyRolePermission = Pick<AuthorizationGrant, 'resourceKey' | 'actionKey'>;
export type CustomCompanyRole = HierarchicalAuthorizationRole & { permissions: CompanyRolePermission[] };

export type ManagedUserMembership = Pick<CompanyRoleAssignment, 'companyId' | 'roleKey'> & {
  companyName: string;
};

export type ManagedUserWithMemberships = ManagedUser & { memberships: ManagedUserMembership[] };
export type CompanyUserInvitationResponse = { email: string; expiresAt: string };

export type UserMembershipOption = Omit<ManagedUserMembership, 'roleKey'> & {
  roleKey: ManagedUserMembership['roleKey'] | null;
  assignableRoles: HierarchicalAuthorizationRole[];
  canAdd: boolean;
  canUpdate: boolean;
  canRemove: boolean;
  protectedLastAdmin: boolean;
};

export function getUserMembershipOptions(userId: string, signal?: AbortSignal) {
  return apiFetch<UserMembershipOption[]>(`${BASE_PATH}/users/${userId}/memberships`, { signal });
}

export function getPlatformCapabilities(signal?: AbortSignal) {
  return apiFetch<PlatformCapabilitiesResponse>(`${BASE_PATH}/platform-capabilities`, { signal });
}

export function getCompanyPermissions(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<CompanyPermissionsResponse>(`${BASE_PATH}/permissions?${query}`, { signal });
}

export function getAuthorizationPolicy(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy?${query}`, { signal });
}

export function updateAuthorizationPolicy(payload: UpdateAuthorizationPolicyPayload) {
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function restoreAuthorizationPolicy(
  companyId: string,
  revision: number,
  expectedRevision: number
) {
  return apiFetch<AuthorizationPolicyResponse>(`${BASE_PATH}/policy/${revision}/restore`, {
    method: 'POST',
    body: JSON.stringify({ companyId, expectedRevision }),
  });
}

export async function getCompanyRoles(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<HierarchicalAuthorizationRole[]>(`${BASE_PATH}/roles?${query}`, { signal });
}

export function getDelegableCompanyPermissions(companyId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<CompanyRolePermission[]>(`${BASE_PATH}/roles/delegable?${query}`, { signal });
}

type CompanyRoleInput = {
  companyId: string;
  name: string;
  permissions: CompanyRolePermission[];
};

export function createCompanyRole(payload: CompanyRoleInput) {
  return apiFetch<CustomCompanyRole>(`${BASE_PATH}/roles`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCompanyRole(roleKey: string, payload: CompanyRoleInput) {
  return apiFetch<void>(`${BASE_PATH}/roles/${encodeURIComponent(roleKey)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCompanyRole(companyId: string, roleKey: string) {
  const query = new URLSearchParams({ companyId });
  return apiFetch<void>(`${BASE_PATH}/roles/${encodeURIComponent(roleKey)}?${query}`, { method: 'DELETE' });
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

export function assignCompanyUsers(payload: { companyId: string; userIds: string[]; roleKey: string }) {
  return apiFetch<CompanyRoleAssignment[]>(`${BASE_PATH}/assignments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getManagedUsersPage(
  page: number,
  limit: number,
  signal?: AbortSignal
) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return apiFetch<IPaginatedResponse<ManagedUserWithMemberships>>(`${BASE_PATH}/users?${query}`, { signal });
}

export function createManagedUser(payload: CreateManagedUserPayload) {
  return apiFetch<ManagedUser>(`${BASE_PATH}/users`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createCompanyUser(payload: Pick<CreateManagedUserPayload, 'email' | 'name'> & { companyId: string; roleKey: string }) {
  return apiFetch<CompanyUserInvitationResponse>(`${BASE_PATH}/company-users`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteManagedUser(userId: string) {
  return apiFetch<void>(`${BASE_PATH}/users/${userId}`, { method: 'DELETE' });
}
