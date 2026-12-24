const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } });
require('tsconfig-paths').register({ baseUrl: require('node:path').resolve(__dirname, '..'), paths: require('../tsconfig.json').compilerOptions.paths });
const locale = require('../src/i18n').getLocaleTexts();
const { LOG_ACTION_CODES } = require('@ikxvxn/databi-sharedtypes');
const { formatActivityAction, getActivityResource, getViewedFields, localizeAuthorizationGrantChange } = require('../src/components/logActivity/activityRecordPresentation');
const text = locale.pages.activityRecords;

test('company audit actions and entities have localized presentation', () => {
  const cases = [
    ['company_business.created', 'Negocio asociado agregado', 'company_business', 'Negocio asociado'],
    ['company_business.deleted', 'Negocio asociado eliminado', 'company_business', 'Negocio asociado'],
    ['company_required_parameters.updated', 'Parámetros obligatorios actualizados', 'company_required_parameters', 'Parámetros obligatorios'],
    ['company_advanced_settings.updated', 'Configuración avanzada actualizada', 'company_advanced_settings', 'Configuración avanzada'],
  ];
  for (const [action, expectedAction, entity, expectedEntity] of cases) {
    assert.equal(formatActivityAction('companies', action, text), expectedAction);
    assert.equal(getActivityResource('companies', { type: entity }, undefined, undefined, locale).label, expectedEntity);
  }
  assert.equal(formatActivityAction('parameters', 'company_required_parameters.updated', text), 'Parámetros obligatorios actualizados');
  assert.equal(formatActivityAction('roles', 'company_role.created', text), 'Rol creado');
  assert.equal(formatActivityAction('roles', 'company_role.updated', text), 'Rol actualizado');
  assert.equal(formatActivityAction('roles', 'company_role.deleted', text), 'Rol eliminado');
  assert.equal(getActivityResource('roles', { type: 'company_role' }, undefined, undefined, locale).label, 'Rol personalizado');
});

test('every shared LOG_ACTION_CODES entry resolves to a readable action without falling back to No disponible', () => {
  const categories = ['parameters', 'data_sources', 'companies', 'users', 'roles', 'reports', 'data', 'advanced_activity', 'activity_records'];
  for (const code of LOG_ACTION_CODES) {
    const resolved = categories.some(category => formatActivityAction(category, code, text) !== text.unknown);
    assert.equal(resolved, true, `Action code ${code} resolved to ${text.unknown}`);
  }
});

test('legacy historical action codes still render readable Spanish instead of No disponible', () => {
  assert.equal(formatActivityAction('parameters', 'virtual_parameter.category_renamed', text), 'Categorías del parámetro actualizadas');
  assert.equal(formatActivityAction('advanced_activity', 'report_snapshot.emailed', text), 'Exportación enviada por correo');
  assert.equal(formatActivityAction('activity_records', 'logs.detail.read', text), 'Detalle consultado');
  assert.equal(formatActivityAction('roles', 'authorization.request.granted', text), 'Acceso autorizado');
});

test('data record resources show authorized label or table context instead of Elemento or No disponible', () => {
  assert.equal(
    getActivityResource(
      'advanced_activity',
      { type: 'data_record', label: 'Registro de datos', isGenericLabel: true },
      { table: 'Cliente' },
      0,
      locale
    ).label,
    'Registro de Cliente'
  );
  assert.equal(
    getActivityResource(
      'data',
      { type: 'data_record', label: 'ACME S.A.' },
      { table: 'Cliente' },
      0,
      locale
    ).label,
    'ACME S.A.'
  );
  assert.equal(
    getActivityResource(
      'data',
      { type: 'data_record', isGenericLabel: true },
      { table: 'Cliente' },
      0,
      locale
    ).label,
    'Registro de Cliente'
  );
  assert.equal(
    getActivityResource(
      'data',
      { type: 'data_record', isGenericLabel: true },
      { table: 'Tabla no disponible' },
      0,
      locale
    ).label,
    'Registro de datos'
  );
  assert.equal(
    getActivityResource('activity_records', { type: 'log' }, undefined, undefined, locale).label,
    'Registro de actividad'
  );
});

test('custom company role grants reuse authorization grant localization', () => {
  const created = localizeAuthorizationGrantChange(
    'company_role.created',
    { id: 'added:0', field: 'grant', after: 'company-abc:report:read' },
    locale
  );
  assert.equal(created?.resourceKey, 'report');
  assert.ok(created?.after);
  const updated = localizeAuthorizationGrantChange(
    'company_role.updated',
    { id: 'removed:0', field: 'grant', before: 'company-abc:data_viewer:update' },
    locale
  );
  assert.equal(updated?.resourceKey, 'data_viewer');
  assert.ok(updated?.before);
});

test('company audit fields are localized without exposing source identifiers', () => {
  const values = { business: true, parameterNames: [], businessName: 'Empresa', companyType: 'juridica', phone: true, idNumber: true, geo: true, dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['EUR'], baseCurrency: 'EUR', currencyLinks: [], consolidatedCustomer: true, enabledItemTypes: [], sourceHomeCurrencies: true };
  const labels = getViewedFields(values, '', text.fieldLabels, value => value).map(field => field.label);
  assert.deepEqual(labels, ['Negocio asociado', 'Parámetros obligatorios', 'Nombre del negocio', 'Tipo de persona', 'Teléfono', 'Identificación', 'Ubicación', 'Origen de datos', 'Multimoneda', 'Monedas', 'Moneda base', 'Vínculos de monedas', 'Cliente consolidado', 'Tipos de artículo habilitados', 'Monedas de las fuentes']);
});
