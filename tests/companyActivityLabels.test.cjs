const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } });
require('tsconfig-paths').register({ baseUrl: require('node:path').resolve(__dirname, '..'), paths: require('../tsconfig.json').compilerOptions.paths });
const locale = require('../src/i18n').getLocaleTexts();
const { formatActivityAction, getActivityResource, getViewedFields } = require('../src/components/logActivity/activityRecordPresentation');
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
});

test('company audit fields are localized without exposing source identifiers', () => {
  const values = { business: true, parameterNames: [], businessName: 'Empresa', companyType: 'juridica', phone: true, idNumber: true, geo: true, dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['EUR'], baseCurrency: 'EUR', currencyLinks: [], consolidatedCustomer: true, enabledItemTypes: [], sourceHomeCurrencies: true };
  const labels = getViewedFields(values, '', text.fieldLabels, value => value).map(field => field.label);
  assert.deepEqual(labels, ['Negocio asociado', 'Parámetros obligatorios', 'Nombre del negocio', 'Tipo de persona', 'Teléfono', 'Identificación', 'Ubicación', 'Origen de datos', 'Multimoneda', 'Monedas', 'Moneda base', 'Vínculos de monedas', 'Cliente consolidado', 'Tipos de artículo habilitados', 'Monedas de las fuentes']);
});
