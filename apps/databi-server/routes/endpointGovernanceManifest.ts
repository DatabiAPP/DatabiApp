import { AUTHORIZATION_CATALOG } from '../services/authorizationService.js';

type CatalogResource = keyof typeof AUTHORIZATION_CATALOG;
type CatalogPermission = {
  [R in CatalogResource]: `${R}:${(typeof AUTHORIZATION_CATALOG)[R][number]}`;
}[CatalogResource];

export type EndpointAuthzPolicy =
  | { kind: 'public'; reason: string }
  | { kind: 'cron'; reason: 'CRON_SECRET' }
  | { kind: 'session'; reason: string }
  | { kind: 'devOnly'; reason: string }
  | { kind: 'permissions'; permissions: readonly CatalogPermission[]; mode: 'one' | 'anyOf' | 'allOf' }
  | { kind: 'serviceFacade'; permissions: readonly CatalogPermission[]; helper: string };

export type EndpointAuditPolicy =
  | { kind: 'readOnly' }
  | { kind: 'logged'; actions: readonly string[] }
  | { kind: 'exempt'; reason: string };

export interface EndpointGovernanceEntry {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  authz: EndpointAuthzPolicy;
  audit: EndpointAuditPolicy;
}

const perms = (...list: CatalogPermission[]) => list;

export const ENDPOINT_GOVERNANCE_MANIFEST: readonly EndpointGovernanceEntry[] = [
  // ─── /auth ──────────────────────────────────────────────────────────────────
  { method: 'GET', path: '/auth/google/start', authz: { kind: 'public', reason: 'OAuth start' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/auth/google/callback', authz: { kind: 'public', reason: 'OAuth callback' }, audit: { kind: 'exempt', reason: 'OAuth login callback' } },
  { method: 'POST', path: '/auth/login', authz: { kind: 'public', reason: 'Password authentication' }, audit: { kind: 'logged', actions: ['auth.login.succeeded', 'auth.login.failed'] } },
  { method: 'GET', path: '/auth/session', authz: { kind: 'public', reason: 'Session probe' }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/auth/logout', authz: { kind: 'public', reason: 'Cookie clear + audit' }, audit: { kind: 'logged', actions: ['auth.logout'] } },
  { method: 'POST', path: '/auth/register', authz: { kind: 'public', reason: 'Unassigned registration' }, audit: { kind: 'exempt', reason: 'Pending verification email account' } },
  { method: 'POST', path: '/auth/verify-email', authz: { kind: 'public', reason: 'Email token verification' }, audit: { kind: 'logged', actions: ['managed_user.email.verified'] } },
  { method: 'POST', path: '/auth/accept-invitation', authz: { kind: 'public', reason: 'Invitation token acceptance' }, audit: { kind: 'logged', actions: ['managed_user.created', 'managed_user.invitation.accepted', 'company_membership.assign'] } },
  { method: 'POST', path: '/auth/resend-verification', authz: { kind: 'public', reason: 'Constant-time resend' }, audit: { kind: 'exempt', reason: 'Rate-limited verification email resend' } },
  { method: 'POST', path: '/auth/forgot-password', authz: { kind: 'public', reason: 'Constant-time reset email' }, audit: { kind: 'exempt', reason: 'Rate-limited reset request' } },
  { method: 'POST', path: '/auth/reset-password', authz: { kind: 'public', reason: 'Signed email reset token' }, audit: { kind: 'logged', actions: ['auth.password.reset'] } },
  { method: 'GET', path: '/auth/account', authz: { kind: 'session', reason: 'Self account profile' }, audit: { kind: 'readOnly' } },
  { method: 'PATCH', path: '/auth/account', authz: { kind: 'session', reason: 'Self display name update' }, audit: { kind: 'logged', actions: ['managed_user.updated'] } },
  { method: 'POST', path: '/auth/change-password', authz: { kind: 'session', reason: 'Self password rotation' }, audit: { kind: 'logged', actions: ['auth.password.changed'] } },

  // ─── /authorization ─────────────────────────────────────────────────────────
  { method: 'GET', path: '/authorization/capabilities', authz: { kind: 'serviceFacade', permissions: perms('organization:create_company', 'organization:manage_roles', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'getAccountCapabilities' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/authorization/permissions', authz: { kind: 'serviceFacade', permissions: [], helper: 'companyAuthorizationFacade.getEffectivePermissions' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/authorization/policy', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles'), helper: 'authorizePolicyManagement' }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/authorization/policy', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles', 'organization:manage_other_companies'), helper: 'saveOrganizationPolicy' }, audit: { kind: 'logged', actions: ['authorization.policy.updated'] } },
  { method: 'POST', path: '/authorization/policy/:revision/restore', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles', 'organization:manage_other_companies'), helper: 'restorePolicyRevision' }, audit: { kind: 'logged', actions: ['authorization.policy.updated'] } },
  { method: 'GET', path: '/authorization/roles', authz: { kind: 'serviceFacade', permissions: perms('company_membership:read'), helper: 'companyAuthorizationFacade.authorize' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/authorization/roles/delegable', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles'), helper: 'authorizePolicyManagement' }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/authorization/roles', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles'), helper: 'writeCustomCompanyRole' }, audit: { kind: 'logged', actions: ['company_role.created'] } },
  { method: 'PUT', path: '/authorization/roles/:roleKey', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles'), helper: 'writeCustomCompanyRole' }, audit: { kind: 'logged', actions: ['company_role.updated'] } },
  { method: 'DELETE', path: '/authorization/roles/:roleKey', authz: { kind: 'serviceFacade', permissions: perms('organization:manage_roles'), helper: 'writeCustomCompanyRole' }, audit: { kind: 'logged', actions: ['company_role.deleted'] } },
  { method: 'GET', path: '/authorization/assignments', authz: { kind: 'serviceFacade', permissions: perms('company_membership:read'), helper: 'companyAuthorizationFacade.authorize' }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/authorization/assignments', authz: { kind: 'serviceFacade', permissions: perms('company_membership:update', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'canActorReachCompanyAction(update)' }, audit: { kind: 'logged', actions: ['company_membership.change'] } },
  { method: 'POST', path: '/authorization/assignments', authz: { kind: 'serviceFacade', permissions: perms('company_membership:assign', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'canActorReachCompanyAction(assign)' }, audit: { kind: 'logged', actions: ['company_membership.assign'] } },
  { method: 'DELETE', path: '/authorization/assignments/:userId', authz: { kind: 'serviceFacade', permissions: perms('company_membership:delete', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'canActorReachCompanyAction(delete)' }, audit: { kind: 'logged', actions: ['company_membership.revoke'] } },
  { method: 'GET', path: '/authorization/users', authz: { kind: 'serviceFacade', permissions: perms('company_membership:read', 'company_membership:assign', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'resolveManagedUsersScope' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/authorization/users/:userId/memberships', authz: { kind: 'serviceFacade', permissions: perms('company_membership:read', 'organization:manage_users', 'company_membership:manage'), helper: 'listUserMembershipOptions' }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/authorization/company-users', authz: { kind: 'serviceFacade', permissions: perms('company_membership:create', 'organization:manage_users', 'organization:manage_other_companies'), helper: 'assertCanCreateCompanyUserInvitation' }, audit: { kind: 'logged', actions: ['managed_user.invited'] } },
  { method: 'DELETE', path: '/authorization/invitations/:invitationId', authz: { kind: 'serviceFacade', permissions: perms('company_membership:delete'), helper: 'revokeCompanyInvitation' }, audit: { kind: 'logged', actions: ['managed_user.invitation.revoked'] } },
  { method: 'DELETE', path: '/authorization/users/:userId', authz: { kind: 'serviceFacade', permissions: perms('company_membership:delete', 'organization:manage_users'), helper: 'deleteManagedUser' }, audit: { kind: 'logged', actions: ['managed_user.deleted', 'company_membership.revoke'] } },

  // ─── /geo ───────────────────────────────────────────────────────────────────
  { method: 'GET', path: '/geo/provincias', authz: { kind: 'public', reason: 'Public CR geographic catalog' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/geo/provincias/:idProvincia/cantones', authz: { kind: 'public', reason: 'Public CR geographic catalog' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/geo/cantones/:idCanton/distritos', authz: { kind: 'public', reason: 'Public CR geographic catalog' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/geo/distritos/:idDistrito/ancestry', authz: { kind: 'public', reason: 'Public CR geographic catalog' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/geo/codigos-postales/:codigoPostal', authz: { kind: 'public', reason: 'Public CR geographic catalog' }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/geo/sync', authz: { kind: 'cron', reason: 'CRON_SECRET' }, audit: { kind: 'exempt', reason: 'Global CR geo seed job' } },
  { method: 'POST', path: '/geo/codigos-postales/sync', authz: { kind: 'cron', reason: 'CRON_SECRET' }, audit: { kind: 'exempt', reason: 'Global CR postal code seed job' } },

  // ─── /companies ─────────────────────────────────────────────────────────────
  { method: 'GET', path: '/companies/:id/advanced-settings', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:read') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/companies/:id/advanced-settings', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:update') }, audit: { kind: 'logged', actions: ['company_advanced_settings.updated'] } },
  { method: 'GET', path: '/companies/:id/required-parameters', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:manage') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/companies/:id/required-parameters/:tableName', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:manage') }, audit: { kind: 'logged', actions: ['company_required_parameters.updated'] } },
  { method: 'POST', path: '/companies/by-ids', authz: { kind: 'session', reason: 'Filtered strictly by actor companyIds' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/companies/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:read') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/companies', authz: { kind: 'serviceFacade', permissions: perms('organization:create_company'), helper: 'requireCanCreateCompany' }, audit: { kind: 'logged', actions: ['company.created', 'company_membership.assign'] } },
  { method: 'PUT', path: '/companies/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:update') }, audit: { kind: 'logged', actions: ['company.updated'] } },
  { method: 'PUT', path: '/companies/:id/profile', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:update') }, audit: { kind: 'logged', actions: ['company.updated'] } },
  { method: 'DELETE', path: '/companies/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:delete') }, audit: { kind: 'logged', actions: ['company.deleted', 'company_membership.revoke'] } },
  { method: 'POST', path: '/companies/:companyId/businesses', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:manage') }, audit: { kind: 'logged', actions: ['company_business.created'] } },
  { method: 'DELETE', path: '/companies/:companyId/businesses/:businessId', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:manage') }, audit: { kind: 'logged', actions: ['company_business.deleted'] } },
  { method: 'GET', path: '/companies/:companyId/businesses', authz: { kind: 'permissions', mode: 'one', permissions: perms('company_settings:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/companies/:companyId/external-dbs', authz: { kind: 'permissions', mode: 'anyOf', permissions: perms('report:read', 'data_viewer:read', 'data_source:read', 'virtual_parameter:read', 'log:read_resource_names') }, audit: { kind: 'readOnly' } },

  // ─── /external-dbs ──────────────────────────────────────────────────────────
  { method: 'GET', path: '/external-dbs/cron/full-sync', authz: { kind: 'cron', reason: 'CRON_SECRET' }, audit: { kind: 'logged', actions: ['data_source.sync.completed', 'data_source.sync.partially_completed', 'data_source.sync.failed'] } },
  { method: 'GET', path: '/external-dbs/pingByDbURL', authz: { kind: 'permissions', mode: 'anyOf', permissions: perms('data_source:create', 'data_source:update') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/external-dbs/manual-sync', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:sync') }, audit: { kind: 'logged', actions: ['data_source.sync.completed', 'data_source.sync.partially_completed', 'data_source.sync.failed'] } },
  { method: 'GET', path: '/external-dbs/:id/manual-sync-progress', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:sync') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/external-dbs/:id/sync-runs/current', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/external-dbs/:id/sync-runs/history', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/external-dbs/:id/sync-runs/:runId', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/external-dbs/:id/sync-runs/:runId/tables/:tableName/rows', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/external-dbs/:id/sync-runs/:runId/tables/:tableName/retry', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:sync') }, audit: { kind: 'logged', actions: ['data_source.sync.completed', 'data_source.sync.partially_completed', 'data_source.sync.failed'] } },
  { method: 'GET', path: '/external-dbs/:id/activity-history', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/external-dbs/:id/home-currency', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/external-dbs/:id/home-currency', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.configuration.updated'] } },
  { method: 'GET', path: '/external-dbs/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:read') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/external-dbs', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:create') }, audit: { kind: 'logged', actions: ['data_source.created'] } },
  { method: 'POST', path: '/external-dbs/full', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:create') }, audit: { kind: 'logged', actions: ['data_source.created'] } },
  { method: 'PUT', path: '/external-dbs/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.configuration.updated'] } },
  { method: 'DELETE', path: '/external-dbs/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:delete') }, audit: { kind: 'logged', actions: ['data_source.deleted'] } },
  { method: 'POST', path: '/external-dbs/:externalDbId/tables', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.tables.created'] } },
  { method: 'PUT', path: '/external-dbs/:externalDbId/tables/:tableName', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.tables.updated'] } },
  { method: 'DELETE', path: '/external-dbs/:externalDbId/tables/:tableName', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.tables.deleted'] } },
  { method: 'PATCH', path: '/external-dbs/:id/tables', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_source:update') }, audit: { kind: 'logged', actions: ['data_source.tables.upserted'] } },

  // ─── /table-data ────────────────────────────────────────────────────────────
  { method: 'POST', path: '/table-data/:externalDbId/:tableName/:rowKey/consulted', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'logged', actions: ['data_record.detail_viewed'] } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/schema', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/columns', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/parameter-template', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:download', 'data_viewer:read', 'virtual_parameter:read') }, audit: { kind: 'logged', actions: ['data_record.exported'] } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/full-schema', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/all-params-template', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:download', 'data_viewer:read', 'virtual_parameter:read') }, audit: { kind: 'logged', actions: ['data_record.exported'] } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/:paramName/missing-count', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/table-data/:externalDbId/:tableName/:paramName/suggestions', authz: { kind: 'permissions', mode: 'one', permissions: perms('data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'PATCH', path: '/table-data/:externalDbId/:tableName/:rowKey/params', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:update', 'virtual_parameter:update') }, audit: { kind: 'logged', actions: ['data_record.updated'] } },
  { method: 'PATCH', path: '/table-data/:externalDbId/:tableName/:rowKey/virtual-params/:parameterId', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:update', 'virtual_parameter:update') }, audit: { kind: 'logged', actions: ['data_record.updated'] } },
  { method: 'POST', path: '/table-data/:externalDbId/:tableName/virtual-params/:parameterId/bulk', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:update', 'virtual_parameter:update') }, audit: { kind: 'logged', actions: ['data_record.updated'] } },

  // ─── /virtual-params ────────────────────────────────────────────────────────
  { method: 'POST', path: '/virtual-params', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:create') }, audit: { kind: 'logged', actions: ['virtual_parameter.created'] } },
  { method: 'GET', path: '/virtual-params', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:read') }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/virtual-params/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:read') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/virtual-params/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:update') }, audit: { kind: 'logged', actions: ['virtual_parameter.updated'] } },
  { method: 'POST', path: '/virtual-params/:id/rename-category', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:update') }, audit: { kind: 'logged', actions: ['virtual_parameter.category_renamed'] } },
  { method: 'DELETE', path: '/virtual-params/:id', authz: { kind: 'permissions', mode: 'one', permissions: perms('virtual_parameter:delete') }, audit: { kind: 'logged', actions: ['virtual_parameter.deleted'] } },
  { method: 'POST', path: '/virtual-params/:id/upload', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:update', 'virtual_parameter:update') }, audit: { kind: 'logged', actions: ['data_record.imported'] } },
  { method: 'POST', path: '/virtual-params/upload-all/:externalDbId/:tableName', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('data_viewer:update', 'virtual_parameter:update') }, audit: { kind: 'logged', actions: ['data_record.imported'] } },

  // ─── /reports ───────────────────────────────────────────────────────────────
  { method: 'GET', path: '/reports', authz: { kind: 'permissions', mode: 'one', permissions: perms('report:read') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/reports/:reportKey/comparison-years', authz: { kind: 'permissions', mode: 'one', permissions: perms('report:run') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/reports/:reportKey/export', authz: { kind: 'permissions', mode: 'one', permissions: perms('report:export') }, audit: { kind: 'logged', actions: ['report.export.completed', 'report.export.failed'] } },
  { method: 'POST', path: '/reports/:reportKey/export-file', authz: { kind: 'permissions', mode: 'one', permissions: perms('report:export') }, audit: { kind: 'logged', actions: ['report.export.completed', 'report.export.failed'] } },
  { method: 'POST', path: '/reports/:reportKey/run', authz: { kind: 'permissions', mode: 'one', permissions: perms('report:run') }, audit: { kind: 'logged', actions: ['report.query.executed'] } },

  // ─── /report-templates & /reports/templates ─────────────────────────────────
  ...(['/report-templates', '/reports/templates'] as const).flatMap((base): EndpointGovernanceEntry[] => [
    { method: 'GET', path: `${base}`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_template:read') }, audit: { kind: 'readOnly' } },
    { method: 'POST', path: `${base}`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_template:create') }, audit: { kind: 'logged', actions: ['report_template.created'] } },
    { method: 'GET', path: `${base}/snapshots`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:read') }, audit: { kind: 'readOnly' } },
    { method: 'GET', path: `${base}/snapshots/:id`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:read') }, audit: { kind: 'readOnly' } },
    { method: 'GET', path: `${base}/snapshots/:id/download`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:download') }, audit: { kind: 'logged', actions: ['report_snapshot.previewed', 'report_snapshot.downloaded'] } },
    { method: 'DELETE', path: `${base}/snapshots/:id`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:delete') }, audit: { kind: 'logged', actions: ['report_snapshot.deleted'] } },
    { method: 'POST', path: `${base}/snapshots/bulk-download`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:download') }, audit: { kind: 'logged', actions: ['report_snapshot.downloaded'] } },
    { method: 'POST', path: `${base}/snapshots/bulk-email`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:download') }, audit: { kind: 'logged', actions: ['report_snapshot.emailed'] } },
    { method: 'POST', path: `${base}/snapshots/bulk-delete`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_snapshot:delete') }, audit: { kind: 'logged', actions: ['report_snapshot.deleted'] } },
    { method: 'POST', path: `${base}/snapshots`, authz: { kind: 'permissions', mode: 'allOf', permissions: perms('report:run', 'report_snapshot:create') }, audit: { kind: 'logged', actions: ['report_snapshot.created', 'report_snapshot.completed', 'report_snapshot.failed', 'report.export.completed', 'report.export.failed'] } },
    { method: 'GET', path: `${base}/:id`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_template:read') }, audit: { kind: 'readOnly' } },
    { method: 'PUT', path: `${base}/:id`, authz: { kind: 'permissions', mode: 'one', permissions: perms('report_template:update') }, audit: { kind: 'logged', actions: ['report_template.updated'] } },
    { method: 'DELETE', path: `${base}/:id`, authz: { kind: 'permissions', mode: 'allOf', permissions: perms('report_template:delete', 'report_snapshot:delete') }, audit: { kind: 'logged', actions: ['report_template.deleted', 'report_snapshot.deleted'] } },
    { method: 'POST', path: `${base}/:templateId/snapshots`, authz: { kind: 'permissions', mode: 'allOf', permissions: perms('report:run', 'report_snapshot:create') }, audit: { kind: 'logged', actions: ['report_snapshot.created', 'report_snapshot.completed', 'report_snapshot.failed', 'report.export.completed', 'report.export.failed'] } },
  ]),

  // ─── /view-preferences ──────────────────────────────────────────────────────
  { method: 'GET', path: '/view-preferences/:viewType/:externalDbId/:viewKey', authz: { kind: 'permissions', mode: 'anyOf', permissions: perms('report:read', 'data_viewer:read') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/view-preferences/:viewType/:externalDbId/:viewKey', authz: { kind: 'permissions', mode: 'anyOf', permissions: perms('report:read', 'data_viewer:read') }, audit: { kind: 'exempt', reason: 'Per-user UI column/formatting preference' } },
  { method: 'DELETE', path: '/view-preferences/:viewType/:externalDbId/:viewKey', authz: { kind: 'permissions', mode: 'anyOf', permissions: perms('report:read', 'data_viewer:read') }, audit: { kind: 'exempt', reason: 'Per-user UI column/formatting preference' } },

  // ─── /logs ──────────────────────────────────────────────────────────────────
  { method: 'GET', path: '/logs/cron/retention', authz: { kind: 'cron', reason: 'CRON_SECRET' }, audit: { kind: 'exempt', reason: 'Log retention purge job' } },
  { method: 'GET', path: '/logs/retention', authz: { kind: 'permissions', mode: 'one', permissions: perms('log:read_retention') }, audit: { kind: 'readOnly' } },
  { method: 'PUT', path: '/logs/retention', authz: { kind: 'permissions', mode: 'allOf', permissions: perms('log:read_retention', 'log:configure_retention') }, audit: { kind: 'logged', actions: ['logs.retention.updated'] } },
  { method: 'POST', path: '/logs/:id/restore-preview', authz: { kind: 'permissions', mode: 'one', permissions: perms('log:restore') }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/logs/:id/restore', authz: { kind: 'permissions', mode: 'one', permissions: perms('log:restore') }, audit: { kind: 'logged', actions: ['company_membership.restored'] } },
  { method: 'GET', path: '/logs', authz: { kind: 'serviceFacade', permissions: perms('log:read_parameters', 'log:read_data_sources', 'log:read_companies', 'log:read_users', 'log:read_roles', 'log:read_reports', 'log:read_data', 'log:read_advanced_activity', 'log:read_activity_records'), helper: 'authorizeLogRead' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/logs/:id/changes', authz: { kind: 'serviceFacade', permissions: perms('log:read_detail', 'log:read_advanced_activity', 'log:read_resource_names'), helper: 'authorizeLogRead+getLogChanges' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/logs/:id/viewed-row', authz: { kind: 'serviceFacade', permissions: perms('log:read_advanced_activity'), helper: 'authorizeLogRead+getLogViewedRow' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/logs/:id', authz: { kind: 'serviceFacade', permissions: perms('log:read_detail', 'log:read_traces', 'log:read_resource_names', 'log:restore'), helper: 'authorizeLogRead+getLogDetail' }, audit: { kind: 'readOnly' } },

  // ─── /countries & dev-only routes ───────────────────────────────────────────
  { method: 'GET', path: '/countries', authz: { kind: 'session', reason: 'Authenticated reference catalog' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/items', authz: { kind: 'devOnly', reason: 'Disabled when NODE_ENV=production' }, audit: { kind: 'readOnly' } },
  { method: 'GET', path: '/items/:id', authz: { kind: 'devOnly', reason: 'Disabled when NODE_ENV=production' }, audit: { kind: 'readOnly' } },
  { method: 'POST', path: '/demo-object', authz: { kind: 'devOnly', reason: 'Disabled when NODE_ENV=production' }, audit: { kind: 'exempt', reason: 'Dev test echo endpoint' } },
] as const;
