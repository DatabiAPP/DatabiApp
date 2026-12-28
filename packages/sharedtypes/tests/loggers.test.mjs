import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { LOG_ACTION_CODES, LOG_CATEGORIES, LOG_CATEGORY_PERMISSION } = require('../dist/loggers.js');

test('authorization resource and action translations cover the shared vocabulary', () => {
  const { AUTHORIZATION_RESOURCES, AUTHORIZATION_ACTIONS, getAuthorizationTexts } = require('../dist/index.js');
  const texts = getAuthorizationTexts('es');
  for (const resource of AUTHORIZATION_RESOURCES) assert.ok(texts.resources[resource], resource);
  for (const action of AUTHORIZATION_ACTIONS) assert.ok(texts.actions[action], action);
  assert.equal(getAuthorizationTexts().actions.read_retention, 'Ver retención');
});

test('activity contracts export the resource categories and their permission mapping', () => {
  assert.deepEqual(LOG_CATEGORIES, [
    'parameters',
    'data_sources',
    'companies',
    'users',
    'roles',
    'reports',
    'data',
    'advanced_activity',
    'activity_records',
  ]);
  assert.deepEqual(Object.keys(LOG_CATEGORY_PERMISSION), LOG_CATEGORIES);
  assert.equal(LOG_CATEGORY_PERMISSION.activity_records, 'read_activity_records');
  assert.equal(LOG_CATEGORY_PERMISSION.advanced_activity, 'read_advanced_activity');
});

test('activity action keys include the feature actions emitted by domain producers', () => {
  for (const action of [
    'auth.login.failed',
    'auth.login.succeeded',
    'auth.logout',
    'auth.password.changed',
    'company_role.created',
    'company_role.updated',
    'company_role.deleted',
    'company_membership.change',
    'data_record.read',
    'data_record.detail_viewed',
    'data_record.imported',
    'report.query.executed',
    'report_template.updated',
    'report_snapshot.downloaded',
    'report_snapshot.previewed',
    'report_snapshot.emailed',
    'virtual_parameter.category_renamed',
    'managed_user.invitation.revoked',
    'logs.retention.updated',
  ]) {
    assert.ok(LOG_ACTION_CODES.includes(action), action);
  }
});

test('auth and authorization contracts export authzRevision and pending invitation fields', async () => {
  const auth = await readFile(new URL('../dist/auth.d.ts', import.meta.url), 'utf8');
  assert.match(auth, /export interface GetSessionResponse \{[\s\S]*?authzRevision\?: string;/);
  const authorization = await readFile(new URL('../dist/authorization.d.ts', import.meta.url), 'utf8');
  assert.match(authorization, /export interface CompanyPermissionsResponse \{[\s\S]*?authzRevision\?: string;/);
  assert.match(authorization, /export interface AccountCapabilitiesResponse \{[\s\S]*?authzRevision\?: string;/);
  assert.match(authorization, /export interface CompanyRoleAssignment \{[\s\S]*?pendingInvitationId\?: string;/);
  assert.match(authorization, /export interface ManagedUser \{[\s\S]*?invitationStatus\?: 'pending';/);
});

test('resource context supports source, table, and report references in generated types', async () => {
  const declarations = await readFile(new URL('../dist/loggers.d.ts', import.meta.url), 'utf8');
  assert.match(declarations, /export interface LogResourceContext[\s\S]*?report\?: LogEntityReference/);
  assert.match(declarations, /export type LogActionCode =/);
  assert.match(declarations, /export type LogActor = \{\s*type: 'user';\s*id\?: string;\s*name\?: string;\s*\} \| \{\s*type: 'system';\s*\}/);
  assert.match(declarations, /export type LogResult = 'success' \| 'denied' \| 'failure' \| 'conflict'/);
  const authorization = await readFile(new URL('../dist/authorization.d.ts', import.meta.url), 'utf8');
  assert.match(authorization, /export interface AuthorizationPolicyResponse \{[\s\S]*?companyId: string/);
  assert.match(authorization, /export interface UpdateAuthorizationPolicyPayload \{[\s\S]*?companyId: string/);
});
