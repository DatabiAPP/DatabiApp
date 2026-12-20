import type { CompanyAdvancedSettingsResponse, CompanyAdvancedSettingsUpdateInput } from '../dist';
import type { SourceHomeCurrencyResponse, SourceHomeCurrencyUpdateInput } from '../dist';

declare const response: CompanyAdvancedSettingsResponse;
const update: CompanyAdvancedSettingsUpdateInput = {
  ...response.settings,
  consolidatedCustomer: true,
  revision: response.revision,
};
// @ts-expect-error A save must carry the revision read by the editor.
const noRevision: CompanyAdvancedSettingsUpdateInput = { ...response.settings, consolidatedCustomer: false };
// @ts-expect-error A save must explicitly choose whether to consolidate.
const noChoice: CompanyAdvancedSettingsUpdateInput = { ...response.settings, revision: response.revision };
void [update, noRevision, noChoice];

declare const source: SourceHomeCurrencyResponse;
const sourceUpdate: SourceHomeCurrencyUpdateInput = { currency: 'USD', revision: source.revision };
// @ts-expect-error A source update must include the revision that was read.
const sourceWithoutRevision: SourceHomeCurrencyUpdateInput = { currency: 'USD' };
// @ts-expect-error A source currency is required and must be supported.
const invalidSourceCurrency: SourceHomeCurrencyUpdateInput = { currency: 'JPY', revision: 1 };
void [sourceUpdate, sourceWithoutRevision, invalidSourceCurrency];
