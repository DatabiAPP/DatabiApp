import type { Request, Response } from 'express';
import { getValidated } from '../middlewares/validateRequest.js';
import type { companyAdvancedSettingsSaveSchema } from '../schemas/companyAdvancedSettings.js';
import { getCompanyAdvancedSettings, saveCompanyAdvancedSettings } from '../services/companyAdvancedSettingsService.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { AppError } from '../utils/appError.js';

export const get = asyncHandler(async (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.json(await getCompanyAdvancedSettings(getAuthorizedCompanyId(res), res.locals.lang));
});

export const save = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companyAdvancedSettingsSaveSchema>(req);
  res.set('Cache-Control', 'no-store');
  try {
    res.json(await saveCompanyAdvancedSettings(
      getAuthorizedCompanyId(res), body, res.locals.lang, getRequestSession(req).user.id
    ));
  } catch (error) {
    if (error instanceof AppError && error.code === 'COMPANY_ADVANCED_SETTINGS_STALE') {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    throw error;
  }
});
