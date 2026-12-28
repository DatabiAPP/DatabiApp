import { LOG_CATEGORY_PERMISSION } from './loggers.js';
import type { AuthProvider } from './auth.js';

export const AUTHORIZATION_RESOURCES = [
  'report',
  'report_template',
  'report_snapshot',
  'data_viewer',
  'virtual_parameter',
  'data_source',
  'company_settings',
  'company_membership',
  'organization',
  'log',
] as const;
export type AuthorizationResource = (typeof AUTHORIZATION_RESOURCES)[number];

export const AUTHORIZATION_ACTIONS = [
  'read',
  'run',
  'export',
  'create',
  'update',
  'delete',
  'download',
  'sync',
  'assign',
  'manage',
  'create_company',
  'manage_roles',
  'manage_users',
  'manage_other_companies',
  ...Object.values(LOG_CATEGORY_PERMISSION),
  'read_detail',
  'read_traces',
  'read_resource_names',
  'read_retention',
  'configure_retention',
  'restore',
] as const;
export type AuthorizationAction = (typeof AUTHORIZATION_ACTIONS)[number];

export type AuthorizationRoleKey = string;

export interface AuthorizationRoleDefinition {
  key: AuthorizationRoleKey;
  name: string;
  hierarchyLevel: number;
}

export interface AuthorizationGrant {
  roleKey: AuthorizationRoleKey;
  resourceKey: AuthorizationResource;
  actionKey: AuthorizationAction;
}

export interface AuthorizationCatalogEntry {
  resourceKey: AuthorizationResource;
  actions: AuthorizationAction[];
}

export interface AuthorizationAssignment {
  userId: string;
  companyId: string;
  roleKey: AuthorizationRoleKey;
}

export interface EffectivePermission {
  resource: AuthorizationResource;
  action: AuthorizationAction;
}

export interface CompanyPermissionsResponse {
  companyId: string;
  roleKey?: AuthorizationRoleKey;
  permissions: readonly EffectivePermission[];
  authzRevision?: string;
}

export interface AuthorizationPolicyRevision {
  revision: number;
  grants: AuthorizationGrant[];
  actorId: string;
  actorName?: string;
  actorEmail?: string;
  createdAt: string;
}

export interface AuthorizationPolicyResponse {
  companyId: string;
  revision: number;
  roles: AuthorizationRoleDefinition[];
  catalog: AuthorizationCatalogEntry[];
  grants: AuthorizationGrant[];
  history: AuthorizationPolicyRevision[];
}

export interface UpdateAuthorizationPolicyPayload {
  companyId: string;
  expectedRevision: number;
  grants: AuthorizationGrant[];
}

export interface CompanyRoleAssignment {
  userId: string;
  companyId: string;
  roleKey: AuthorizationRoleKey;
  roleName?: string;
  email?: string;
  name?: string;
  emailVerified?: boolean;
  pendingInvitationId?: string;
  invitationStatus?: 'pending';
  memberships?: {
    companyId: string;
    companyName: string;
    roleKey: AuthorizationRoleKey;
  }[];
}

export interface UserMembershipOption {
  companyId: string;
  companyName: string;
  roleKey: AuthorizationRoleKey | null;
  assignableRoles: AuthorizationRoleDefinition[];
  canAdd: boolean;
  canUpdate: boolean;
  canRemove: boolean;
  protectedLastAdmin: boolean;
}

export interface CreateManagedUserPayload {
  email: string;
  name: string;
  password: string;
}

export interface ManagedUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  pendingInvitationId?: string;
  invitationStatus?: 'pending';
  memberships?: {
    companyId: string;
    companyName: string;
    roleKey: AuthorizationRoleKey;
  }[];
}

export interface AccountCapabilitiesResponse {
  isOrganizationOwner: boolean;
  canCreateCompany: boolean;
  canManageRoles: boolean;
  canManageUsers: boolean;
  canManageOtherCompanies: boolean;
  authzRevision?: string;
}

export interface AccountMembershipSummary {
  companyId: string;
  companyName: string;
  roleKey: AuthorizationRoleKey;
  roleName: string;
}

export interface AccountOverviewResponse {
  user: {
    id: string;
    email: string;
    name: string;
    avatarUrl?: string;
    provider: AuthProvider;
    emailVerified: boolean;
    hasPassword: boolean;
  };
  memberships: AccountMembershipSummary[];
  isOrganizationOwner?: boolean;
}
