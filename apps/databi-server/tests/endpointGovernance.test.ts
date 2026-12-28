import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOG_ACTION_CODES } from '@ikxvxn/databi-sharedtypes';

process.env.SESSION_SECRET ??= 'governance-test-session-secret-32b';
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { default: router } = await import('../routes/routes.js');
const { ENDPOINT_GOVERNANCE_MANIFEST } = await import('../routes/endpointGovernanceManifest.js');
const { AUTHORIZATION_CATALOG } = await import('../services/authorizationService.js');
const { getServerTexts } = await import('../i18n/index.js');
const { getAllowedLogEntityTypes, isAllowedLogField } = await import('../services/logService.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, '..');

type MountedRoute = { method: string; path: string };

function mountPrefixFromLayer(layer: { path?: string; rawPath?: string; regexp?: RegExp }): string {
  if (typeof layer.rawPath === 'string') return layer.rawPath === '/' ? '' : layer.rawPath;
  if (typeof layer.path === 'string') return layer.path === '/' ? '' : layer.path;
  if (!layer.regexp) return '';
  const source = layer.regexp.source;
  if (source === '^\\/?$' || source === '^\\/?(?=\\/|$)') return '';
  const cleaned = source
    .replace(/^\^\\?\//, '/')
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
    .replace(/\(\?=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/')
    .replace(/\$$/, '');
  return cleaned === '/' ? '' : cleaned;
}

function normalizePath(prefix: string, routePath: string): string {
  const combined = `${prefix}${routePath === '/' ? '' : routePath}`;
  if (!combined) return '/';
  return combined.startsWith('/') ? combined.replace(/\/{2,}/g, '/') : `/${combined}`;
}

function collectRoutes(stack: unknown[], prefix = ''): MountedRoute[] {
  const collected: MountedRoute[] = [];
  for (const rawLayer of stack) {
    const layer = rawLayer as {
      route?: { path?: string | string[]; methods?: Record<string, boolean> };
      name?: string;
      handle?: { stack?: unknown[] };
      path?: string;
      rawPath?: string;
      regexp?: RegExp;
    };
    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path ?? ''];
      const methods = Object.entries(layer.route.methods ?? {})
        .filter(([, enabled]) => enabled)
        .map(([method]) => method.toUpperCase());
      for (const routePath of routePaths) {
        const fullPath = normalizePath(prefix, routePath);
        for (const method of methods) {
          collected.push({ method, path: fullPath });
        }
      }
      continue;
    }
    if (layer.name === 'router' && Array.isArray(layer.handle?.stack)) {
      const segment = mountPrefixFromLayer(layer);
      collected.push(...collectRoutes(layer.handle.stack, normalizePath(prefix, segment)));
    }
  }
  return collected;
}

test('ENDPOINT_GOVERNANCE_MANIFEST covers 100% of mounted Express routes without orphans', () => {
  const stack = (router as unknown as { stack: unknown[] }).stack;
  const liveRoutes = collectRoutes(stack);
  const liveKeys = new Set(liveRoutes.map(r => `${r.method} ${r.path}`));
  const manifestKeys = new Set(ENDPOINT_GOVERNANCE_MANIFEST.map(entry => `${entry.method} ${entry.path}`));

  const uncataloged = [...liveKeys].filter(key => !manifestKeys.has(key));
  assert.deepEqual(uncataloged, [], `Uncataloged Express routes found: ${uncataloged.join(', ')}`);

  const orphans = [...manifestKeys].filter(key => !liveKeys.has(key));
  assert.deepEqual(orphans, [], `Orphaned manifest entries found: ${orphans.join(', ')}`);
});

test('Every permission in AUTHORIZATION_CATALOG is enforced by ENDPOINT_GOVERNANCE_MANIFEST and routes/services', async () => {
  const enforced = new Set<string>();
  for (const entry of ENDPOINT_GOVERNANCE_MANIFEST) {
    if (entry.authz.kind === 'permissions' || entry.authz.kind === 'serviceFacade') {
      for (const perm of entry.authz.permissions) {
        enforced.add(perm);
      }
    }
  }

  const allCatalog = Object.entries(AUTHORIZATION_CATALOG).flatMap(([resource, actions]) =>
    actions.map(action => `${resource}:${action}`)
  );
  const unenforced = allCatalog.filter(perm => !enforced.has(perm));
  assert.deepEqual(unenforced, [], `Dead AUTHORIZATION_CATALOG permissions: ${unenforced.join(', ')}`);
});

test('LOG_ACTION_CODES, LOG_ENTITY_TYPE_LABELS, and ALLOWED_FIELDS maintain strict server/SharedTypes parity', async () => {
  const labels = getServerTexts('es').LOG_ENTITY_TYPE_LABELS as Record<string, string>;
  for (const entityType of getAllowedLogEntityTypes()) {
    assert.ok(labels[entityType]?.trim(), `Missing LOG_ENTITY_TYPE_LABELS entry for ${entityType}`);
  }
  assert.ok(isAllowedLogField('category'), 'virtual_parameter.category must be allowed in ALLOWED_FIELDS');
  assert.ok(isAllowedLogField('sourceRevision'), 'authorization_policy.sourceRevision must be allowed');
  assert.ok(isAllowedLogField('endpointUrl'), 'data_source.endpointUrl must be allowed');
  assert.ok(isAllowedLogField('auth'), 'data_source.auth must be allowed');
  assert.ok(isAllowedLogField('typeOfOrigin'), 'data_source.typeOfOrigin must be allowed');

  const logActionSet = new Set<string>(LOG_ACTION_CODES);
  for (const entry of ENDPOINT_GOVERNANCE_MANIFEST) {
    if (entry.audit.kind === 'logged') {
      for (const action of entry.audit.actions) {
        assert.ok(logActionSet.has(action), `Manifest audit action "${action}" missing from LOG_ACTION_CODES`);
      }
    }
  }

  const sourceDirs = ['services', 'controllers', 'externalDbHelpers'];
  const literalActionCodes = new Set<string>();
  const actionCodeRegex = /actionCode:\s*'([a-z0-9_.]+)'/g;
  for (const dir of sourceDirs) {
    const dirPath = path.join(SERVER_ROOT, dir);
    const entries = await readdir(dirPath);
    for (const file of entries) {
      if (!file.endsWith('.ts')) continue;
      const content = await readFile(path.join(dirPath, file), 'utf8');
      for (const match of content.matchAll(actionCodeRegex)) {
        literalActionCodes.add(match[1]);
      }
    }
  }
  const unregistered = [...literalActionCodes].filter(code => !logActionSet.has(code));
  assert.deepEqual(unregistered, [], `Unregistered literal actionCode emissions: ${unregistered.join(', ')}`);
});
