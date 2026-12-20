import { companySchemas } from './company.js';
import { getServerTexts } from '../i18n/index.js';
import { z } from 'zod';

export const companyAdvancedSettingsSaveSchema = {
  params: companySchemas.advancedSettings.params,
  body: companySchemas.advancedSettings.body.safeExtend({
    revision: z.number().int().nonnegative().safe(),
  }).refine(
    value => typeof value.consolidatedCustomer === 'boolean',
    { path: ['consolidatedCustomer'], message: getServerTexts().ERR_COMPANY_ADVANCED_SETTINGS_CONSOLIDATION_REQUIRED }
  ),
};
