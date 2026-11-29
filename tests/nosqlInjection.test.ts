import assert from 'node:assert/strict';
import test from 'node:test';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { sanitizeMongoKeys, isForbiddenKey } = await import('../utils/mongoSanitize.js');
const { sanitizeRequest } = await import('../middlewares/sanitizeRequest.js');
const { validateRequest, getValidated } = await import('../middlewares/validateRequest.js');
const { escapeRegex } = await import('../utils/regexUtils.js');
const { z } = await import('zod');
const { authSchemas } = await import('../schemas/auth.js');
const { companySchemas } = await import('../schemas/company.js');
const { externalDbSchemas } = await import('../schemas/externalDb.js');
const { tableDataSchemas } = await import('../schemas/tableData.js');
const { virtualParamSchemas } = await import('../schemas/virtualParam.js');
const { reportSchemas, reportTemplateSchemas } = await import('../schemas/report.js');
const { geoSchemas } = await import('../schemas/geo.js');

const VALID_ID = 'a'.repeat(24);
const OPERATOR = { $ne: null };

function fakeRes() {
  return { locals: {} as Record<string, unknown> };
}

function run(handler: (req: any, res: any, next: (e?: unknown) => void) => void, req: any) {
  const res = fakeRes();
  let error: unknown;
  let nextCalled = false;
  handler(req, res, e => { nextCalled = true; error = e; });
  return { req, res, error: error as any, nextCalled };
}

// ── Capa 1: sanitización ────────────────────────────────────────────────────────────────────

test('elimina claves de operador a cualquier profundidad, también dentro de arrays', () => {
  const body: any = {
    email: { $ne: null },
    filters: { a: { b: { $gt: '' } }, list: [{ $where: '1' }, { ok: 1 }] },
    $or: [{ x: 1 }],
    keep: 'valor',
  };
  const removed = sanitizeMongoKeys(body);
  assert.equal(removed, 4);
  assert.deepEqual(body, { email: {}, filters: { a: { b: {} }, list: [{}, { ok: 1 }] }, keep: 'valor' });
});

test('elimina claves de contaminación de prototipos (también la que crea JSON.parse)', () => {
  const body: any = JSON.parse('{"__proto__":{"admin":true},"constructor":{"x":1},"prototype":1,"ok":1}');
  assert.equal(sanitizeMongoKeys(body), 3);
  assert.deepEqual(Object.keys(body), ['ok']);
  assert.equal(({} as any).admin, undefined);
});

test('claves con punto NO se eliminan (la app usa rutas anidadas); las de operador en forma de query sí', () => {
  assert.equal(isForbiddenKey('BillAddress.City'), false);
  assert.equal(isForbiddenKey('search[$ne]'), true);
  assert.equal(isForbiddenKey('$where'), true);
  assert.equal(isForbiddenKey('nombre'), false);
});

test('no toca Buffers ni instancias (cuerpo binario de un Excel)', () => {
  const buffer = Buffer.from([1, 2, 3]);
  assert.equal(sanitizeMongoKeys(buffer), 0);
  assert.equal(sanitizeMongoKeys(new Date()), 0);
  assert.deepEqual([...buffer], [1, 2, 3]);
});

test('una estructura absurdamente anidada se rechaza sin agotar la pila', () => {
  let nested: any = {};
  const root = nested;
  for (let i = 0; i < 5000; i++) { nested.a = {}; nested = nested.a; }
  assert.throws(() => sanitizeMongoKeys(root), /anidado/);
});

test('sanitizeRequest: limpia body y query; req.query queda fijado (Express 5 lo recalcula)', () => {
  const req: any = { method: 'POST', originalUrl: '/x', body: { a: { $ne: 1 }, b: 2 } };
  Object.defineProperty(req, 'query', { get: () => ({ 'search[$ne]': 'x', ok: '1' }), configurable: true });
  const { error, res } = run(sanitizeRequest, req);
  assert.equal(error, undefined);
  assert.deepEqual(req.body, { a: {}, b: 2 });
  assert.deepEqual(req.query, { ok: '1' });
  assert.equal(res.locals.sanitizedKeys, 2);
});

test('sanitizeRequest: una petición sin body no falla', () => {
  const req: any = { method: 'GET', originalUrl: '/x', body: undefined };
  Object.defineProperty(req, 'query', { get: () => ({}), configurable: true });
  assert.equal(run(sanitizeRequest, req).error, undefined);
});

test('sanitizeRequest: payload demasiado anidado → 400', () => {
  let nested: any = {};
  const body = nested;
  for (let i = 0; i < 100; i++) { nested.a = {}; nested = nested.a; }
  const req: any = { method: 'POST', originalUrl: '/x', body };
  Object.defineProperty(req, 'query', { get: () => ({}), configurable: true });
  assert.equal(run(sanitizeRequest, req).error.status, 400);
});

// ── Capa 2: validateRequest ─────────────────────────────────────────────────────────────────

test('validateRequest: datos válidos → req.body queda con la forma exacta del esquema (descarta lo no declarado)', () => {
  const mw = validateRequest({ body: z.object({ name: z.string() }) });
  const req: any = { body: { name: 'x', dataDbName: 'tenant-ajeno', companyId: 'otra' } };
  const { error } = run(mw, req);
  assert.equal(error, undefined);
  assert.deepEqual(req.body, { name: 'x' });
  assert.deepEqual(getValidated<{ body: z.ZodObject<{ name: z.ZodString }> }>(req).body, { name: 'x' });
});

test('validateRequest: error → 400 con código VALIDATION_ERROR, ruta y motivo, SIN reflejar el valor recibido', () => {
  const mw = validateRequest({ body: z.object({ email: z.string() }) });
  const secret = 'valor-sensible-123';
  const { error } = run(mw, { body: { email: { $ne: secret } } });
  assert.equal(error.status, 400);
  assert.equal(error.code, 'VALIDATION_ERROR');
  assert.equal(error.details[0].path, 'body.email');
  assert.ok(!JSON.stringify(error).includes(secret));
  assert.match(error.message, /body\.email/);
});

test('validateRequest: valida params, query y body a la vez y junta los errores', () => {
  const mw = validateRequest({
    params: z.object({ id: z.string().regex(/^\d+$/) }),
    query: z.object({ q: z.string() }),
    body: z.object({ n: z.number() }),
  });
  const { error } = run(mw, { params: { id: 'x' }, query: { q: ['a', 'b'] }, body: { n: 'no' } });
  assert.deepEqual(error.details.map((d: any) => d.path.split('.')[0]).sort(), ['body', 'params', 'query']);
});

test('validateRequest: un body ausente se trata como {}', () => {
  const mw = validateRequest({ body: z.object({ a: z.string().optional() }) });
  assert.equal(run(mw, { body: undefined }).error, undefined);
});

// ── Capa 2: esquemas concretos ───────────────────────────────────────────────────────────────

const rejects = (schema: z.ZodType, input: unknown) => assert.equal(schema.safeParse(input).success, false, JSON.stringify(input));
const accepts = (schema: z.ZodType, input: unknown) => {
  const r = schema.safeParse(input);
  assert.equal(r.success, true, r.success ? '' : JSON.stringify(r.error.issues));
  return r.success ? r.data : undefined;
};

test('login/forgot/reset: un objeto de operadores en lugar de un string se rechaza', () => {
  rejects(authSchemas.login.body, { email: OPERATOR, password: 'x' });
  rejects(authSchemas.login.body, { email: 'a@b.com', password: OPERATOR });
  rejects(authSchemas.forgotPassword.body, { email: { $regex: '.*' } });
  rejects(authSchemas.resetPassword.body, { token: OPERATOR, password: 'x' });
  rejects(authSchemas.verifyEmail.body, { token: { $gt: '' } });
  rejects(authSchemas.googleCallback.query, { code: ['a', 'b'] });
  accepts(authSchemas.login.body, { email: ' A@B.com ', password: 'x' });
});

test('el correo se normaliza (minúsculas, sin espacios) antes de llegar a la base', () => {
  assert.equal((accepts(authSchemas.login.body, { email: '  Maria@ACME.com ', password: 'x' }) as any).email, 'maria@acme.com');
});

test('ids: solo ObjectId de 24 hex como string; un objeto, un array o un operador no pasan', () => {
  for (const bad of [OPERATOR, [VALID_ID], 'abc', 'g'.repeat(24), `${VALID_ID}x`, '']) {
    rejects(companySchemas.byId.params, { id: bad });
  }
  accepts(companySchemas.byId.params, { id: VALID_ID });
  rejects(companySchemas.byIds.body, { ids: [VALID_ID, OPERATOR] });
  rejects(companySchemas.byIds.body, { ids: { $in: [VALID_ID] } });
});

test('empresas: valida el perfil inicial y descarta campos fuera del contrato', () => {
  const business = {
    name: 'Acme Comercio',
    companyType: 'juridica',
    phone: '22223333',
    idNumber: '31011234',
    economicActivity: 'Comercio',
    geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
  };
  const data = accepts(companySchemas.create.body, {
    name: 'Grupo Acme',
    business,
    dataDbName: 'otro-tenant',
    businesses: [{}],
    _id: 'x',
  });
  assert.deepEqual(data, { name: 'Grupo Acme', business });
  rejects(companySchemas.create.body, { name: OPERATOR, business });
  rejects(companySchemas.create.body, { name: 'Grupo Acme' });
  rejects(companySchemas.create.body, {
    name: 'Grupo Acme',
    business: { ...business, idNumber: 'id-inválido' },
  });
  rejects(companySchemas.update.body, {});
});

test('conexiones: el operador no pasa en ningún campo y companyId no se puede cambiar en un PUT', () => {
  rejects(externalDbSchemas.create.body, { name: OPERATOR, endpointUrl: 'https://a.b', companyId: VALID_ID });
  rejects(externalDbSchemas.create.body, { name: 'x', endpointUrl: { $ne: '' }, companyId: VALID_ID });
  rejects(externalDbSchemas.create.body, { name: 'x', endpointUrl: 'javascript:alert(1)', companyId: VALID_ID });
  rejects(externalDbSchemas.create.body, { name: 'x', endpointUrl: 'https://a.b', companyId: OPERATOR });
  const update: any = accepts(externalDbSchemas.update.body, { name: 'nuevo', companyId: VALID_ID, _id: VALID_ID, $set: { companyId: 'x' } });
  assert.deepEqual(update, { name: 'nuevo' });
  rejects(externalDbSchemas.update.body, { companyId: VALID_ID });
});

test('tablas: las claves del $set se limitan a campos conocidos (no se puede inyectar `params.0.name`)', () => {
  const update: any = accepts(externalDbSchemas.updateTable.body, { alias: 'A', 'params.0.name': 'x', $unset: { tables: 1 } });
  assert.deepEqual(update, { alias: 'A' });
  rejects(externalDbSchemas.addTable.body, { name: { $ne: '' } });
  rejects(externalDbSchemas.addTable.body, { name: 'T', params: [{ name: '$where', type: 'string' }] });
  rejects(externalDbSchemas.manualSync.body, { companyId: VALID_ID, externalDbId: VALID_ID, tables: [OPERATOR] });
});

test('buscador de tablas: sortBy y searchColumns no admiten operadores; los enteros son enteros', () => {
  const base = { externalDbId: VALID_ID, tableName: 'Customer' };
  accepts(tableDataSchemas.list.params, base);
  rejects(tableDataSchemas.list.params, { ...base, tableName: OPERATOR });
  rejects(tableDataSchemas.list.params, { ...base, tableName: '$where' });
  rejects(tableDataSchemas.list.query, { sortBy: '$where' });
  rejects(tableDataSchemas.list.query, { sortBy: ['a', 'b'] });
  rejects(tableDataSchemas.list.query, { searchColumns: '$ne,Name' });
  rejects(tableDataSchemas.list.query, { page: '1;drop' });
  rejects(tableDataSchemas.list.query, { page: ['1', '2'] });
  rejects(tableDataSchemas.list.query, { sortOrder: 'sideways' });
  rejects(tableDataSchemas.list.query, { search: 'x'.repeat(201) });
  const query: any = accepts(tableDataSchemas.list.query, { page: '2', limit: '50', sortBy: 'BillAddress.City', searchColumns: 'Name, Email' });
  assert.deepEqual(query, { page: 2, limit: 50, sortBy: 'BillAddress.City', searchColumns: ['Name', 'Email'] });
});

test('valores de fila: se aceptan JSON simples y se rechazan objetos con operadores', () => {
  const params = { externalDbId: VALID_ID, tableName: 'T', rowKey: 'abc' };
  accepts(tableDataSchemas.updateRow.params, params);
  rejects(tableDataSchemas.updateRow.params, { ...params, rowKey: OPERATOR });
  accepts(tableDataSchemas.updateRow.body, { values: { Margen: 5, Nota: 'x', Cat: null } });
  rejects(tableDataSchemas.updateRow.body, { values: { Margen: { $gt: 0 } } });
  rejects(tableDataSchemas.updateRow.body, { values: [] });
  rejects(tableDataSchemas.updateRow.body, { values: {} });
});

test('parámetros enriquecidos: el nombre es una CLAVE de documento, sin `$` ni `.`', () => {
  const ok = { externalDbId: VALID_ID, tableName: 'T', name: 'Margen del cliente (%)', parameterType: 'numeric_continuous', populationMethod: 'manual' };
  accepts(virtualParamSchemas.create.body, ok);
  for (const name of ['$set', 'a.b', 'x$y', OPERATOR, '', ' ', 'a\u0000b']) rejects(virtualParamSchemas.create.body, { ...ok, name });
  rejects(virtualParamSchemas.create.body, { ...ok, parameterType: 'inventado' });
  rejects(virtualParamSchemas.create.body, { ...ok, defaultValue: { $ne: 1 } });
  rejects(virtualParamSchemas.create.body, { ...ok, externalDbId: OPERATOR });
});

test('parámetros enriquecidos: un PUT no puede cambiar la identidad ni mandar operadores', () => {
  const update: any = accepts(virtualParamSchemas.update.body, { name: 'otro', externalDbId: VALID_ID, tableName: 'X', discreteCount: 3, $set: { a: 1 } });
  assert.deepEqual(update, { discreteCount: 3 });
  rejects(virtualParamSchemas.update.body, {});
  rejects(virtualParamSchemas.update.body, { categories: [OPERATOR] });
});

test('listado de parámetros: externalDbIds es una lista de ObjectId', () => {
  const query: any = accepts(virtualParamSchemas.list.query, { externalDbIds: `${VALID_ID},${'b'.repeat(24)}` });
  assert.equal(query.externalDbIds.length, 2);
  rejects(virtualParamSchemas.list.query, { externalDbIds: `${VALID_ID},{"$ne":1}` });
});

test('reportes: filterBy solo con valores escalares; los filtros no llevan operadores', () => {
  const base = { externalDbId: VALID_ID };
  accepts(reportSchemas.run.body, { ...base, filters: { startDate: '01-01-2026' }, filterBy: { 'BillAddress.City': 'Cartago', Activo: true } });
  rejects(reportSchemas.run.body, { ...base, filterBy: { Nombre: { $ne: null } } });
  rejects(reportSchemas.run.body, { ...base, filterBy: { $where: 'x' } });
  rejects(reportSchemas.run.body, { ...base, filters: { $or: [] } });
  rejects(reportSchemas.run.body, { ...base, filters: { a: { b: { $gt: 1 } } } });
  rejects(reportSchemas.run.body, { ...base, externalDbId: OPERATOR });
  rejects(reportSchemas.run.body, { ...base, page: '2' });
  rejects(reportSchemas.run.body, { ...base, sortDirection: 'x' });
  rejects(reportSchemas.run.params, { reportKey: '../etc' });
  rejects(reportSchemas.run.params, { reportKey: OPERATOR });
  rejects(reportSchemas.exportFile.body, { ...base, format: 'exe' });
});

test('plantillas y snapshots: forma exacta, sin operadores en filtros ni filas', () => {
  const tpl = { name: 'Mi plantilla', reportKey: 'invoices', externalDbId: VALID_ID, filters: { startDate: 'x' }, visibleColumns: ['a'] };
  accepts(reportTemplateSchemas.create.body, tpl);
  rejects(reportTemplateSchemas.create.body, { ...tpl, name: OPERATOR });
  rejects(reportTemplateSchemas.create.body, { ...tpl, filters: { $where: 'x' } });
  rejects(reportTemplateSchemas.update.body, {});
  accepts(reportTemplateSchemas.createSnapshot.body, { format: 'pdf', rows: [{ a: 1, b: 'x' }], columns: [{ key: 'a', label: 'A' }] });
  rejects(reportTemplateSchemas.createSnapshot.body, { format: 'pdf', rows: [{ a: { $ne: 1 } }] });
  rejects(reportTemplateSchemas.createSnapshot.body, { format: 'docx' });
  rejects(reportTemplateSchemas.createSnapshot.params, { templateId: OPERATOR });
});

test('geografía: ids numéricos como texto', () => {
  assert.deepEqual(accepts(geoSchemas.provincia.params, { idProvincia: '7' }), { idProvincia: 7 });
  rejects(geoSchemas.provincia.params, { idProvincia: '7 OR 1=1' });
  rejects(geoSchemas.provincia.params, { idProvincia: OPERATOR });
});

// ── Buscadores ───────────────────────────────────────────────────────────────────────────────

test('escapeRegex: el texto del buscador es literal, no un patrón', () => {
  for (const evil of ['.*', '(a+)+$', '[', '\\', 'a|b', '^', '{1,}']) {
    const re = new RegExp(escapeRegex(evil), 'i');
    assert.ok(re.test(evil), evil);
  }
  assert.equal(new RegExp(escapeRegex('.*')).test('texto cualquiera'), false);
  assert.equal(escapeRegex('plain'), 'plain');
});
test('enums numéricos: acepta el número o su nombre y entrega siempre el número', () => {
  assert.equal((accepts(externalDbSchemas.update.body, { syncMode: 'manual' }) as any).syncMode, 1);
  assert.equal((accepts(externalDbSchemas.update.body, { syncMode: 2 }) as any).syncMode, 2);
  assert.equal((accepts(externalDbSchemas.update.body, { automaticSyncMode: null, name: 'x' }) as any).automaticSyncMode, undefined);
  rejects(externalDbSchemas.update.body, { syncMode: '$ne' });
  rejects(externalDbSchemas.update.body, { syncMode: { $ne: 1 } });
  rejects(externalDbSchemas.update.body, { syncMode: 99 });
});

test('el autorregistro crea solo una cuenta y no acepta datos de empresa', () => {
  const registration = { name: 'Acme', email: 'a@b.com', password: 'x' };
  assert.deepEqual(accepts(authSchemas.register.body, registration), registration);
  assert.deepEqual(
    accepts(authSchemas.register.body, { ...registration, companyId: VALID_ID, businessName: 'Other' }),
    registration
  );
  rejects(authSchemas.register.body, { email: registration.email, password: registration.password });
  rejects(authSchemas.register.body, { ...registration, name: 'con\u0000nulo' });
  accepts(virtualParamSchemas.create.body, { externalDbId: VALID_ID, tableName: 'T', name: 'p', parameterType: 'category', populationMethod: 'manual', categories: ['a', ''] });
});
test('las peticiones reales del Client de reportes (ejecutar, plantilla y snapshot) pasan la validación', () => {
  const filters = {
    startDate: '01-01-2026', endDate: '31-12-2026', currency: 'all', search: '', groupBy: '',
    filterBy: [{ key: 'BillAddress.City', operator: 'equals', value: 'Cartago' }], pivotBy: [],
    comparison: { enabled: false },
  };
  accepts(reportSchemas.run.body, { externalDbId: VALID_ID, currency: 'all', filters: { startDate: '01-01-2026', endDate: '31-12-2026' }, comparison: { enabled: true, years: [2025, 2024] } });
  accepts(reportSchemas.exportFile.body, { externalDbId: VALID_ID, currency: 'all', filters: { startDate: 'a', endDate: 'b' }, format: 'print', visibleColumns: ['name', 'balance'] });
  accepts(reportTemplateSchemas.create.body, { name: 'Mi plantilla', module: 'reports', reportKey: 'customer_list', externalDbId: VALID_ID, filters, visibleColumns: ['a', 'b'] });
  accepts(reportTemplateSchemas.createSnapshot.body, {
    format: 'xlsx', reportKey: 'customer_list', externalDbId: VALID_ID, reportName: 'Clientes', filters, visibleColumns: [],
    rows: [{ name: 'Ana', balance: 10, rowType: 'detail', groupValue: null }],
    columns: [{ key: 'name', label: 'Nombre' }],
    sections: [{ title: 'Detalle', columns: [{ key: 'name', label: 'Nombre' }], rows: [{ name: 'Ana' }], kind: 'table' }],
  });
});