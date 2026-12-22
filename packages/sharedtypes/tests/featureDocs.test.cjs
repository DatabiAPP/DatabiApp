const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const repoRoot = join(__dirname, '..', '..', '..');
const docsRoot = join(repoRoot, 'docs');
const docs = join(docsRoot, 'features');
const navigation = '2026-11-28-Navegacion-de-features';
const documents = ['plan.md', 'requerimientos.md', 'validacion.md'];

test('FE, BE y SharedTypes enlazan una sola especificación global', () => {
  const index = readFileSync(join(docsRoot, 'README.md'), 'utf8');
  const constitutions = [
    readFileSync(join(repoRoot, 'apps', 'databi-client', 'constitución.md'), 'utf8'),
    readFileSync(join(repoRoot, 'apps', 'databi-server', 'constitución.md'), 'utf8'),
    readFileSync(join(repoRoot, 'packages', 'sharedtypes', 'constitución.md'), 'utf8'),
  ];
  assert.ok(index.includes('features/' + navigation + '/requerimientos.md'));
  for (const constitution of constitutions) {
    assert.ok(constitution.includes('../../docs/features/' + navigation + '/requerimientos.md'));
  }
  assert.ok(!existsSync(join(repoRoot, 'apps', 'databi-client', 'docs')));
  assert.ok(!existsSync(join(repoRoot, 'apps', 'databi-server', 'docs')));
  assert.ok(!existsSync(join(repoRoot, 'packages', 'sharedtypes', 'docs')));
});

test('la navegación reúne todos los paquetes fechados y sus tres documentos', () => {
  const map = readFileSync(join(docs, navigation, 'requerimientos.md'), 'utf8');
  const packages = readdirSync(docs, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}-/.test(entry.name));
  for (const { name } of packages) {
    assert.deepEqual(readdirSync(join(docs, name)).filter(file => file.endsWith('.md')).sort(), documents, name);
    if (name === navigation) continue;
    for (const file of documents) {
      const target = '../' + name + '/' + file;
      assert.ok(map.includes('](' + target + ')') || map.includes('](' + target + '#'), target);
    }
  }
  for (const [, target] of map.matchAll(/\]\((\.\.\/[^)]+)\)/g)) {
    assert.ok(existsSync(join(docs, navigation, target.split('#')[0])), target);
  }
});
