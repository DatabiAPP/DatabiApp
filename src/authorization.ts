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
  permissions: readonly EffectivePermission[];
}

export interface AuthorizationPolicyRevision {
  revision: number;
  grants: AuthorizationGrant[];
  actorId: string;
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
  email?: string;
  name?: string;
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
}

export type PlatformCapability =
  | 'users:manage'
  | 'policy:manage'
  | 'companies:create'
  | 'company_required_parameters:manage'
  | 'memberships:manage:any_company';

export interface PlatformCapabilitiesResponse {
  capabilities: PlatformCapability[];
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
  platformCapabilities: PlatformCapability[];
}
