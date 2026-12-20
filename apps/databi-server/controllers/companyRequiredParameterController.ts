import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type companyRequiredParameterSchemas } from '../schemas/companyRequiredParameters.js';
import {
  getCompanyRequiredParameterConfigs,
  listRequiredParameterCompanies,
  saveCompanyRequiredParameters,
} from '../services/companyRequiredParameterService.js';

export const listCompanies = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await listRequiredParameterCompanies());
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  getValidated<typeof companyRequiredParameterSchemas.list>(req);
  res.json(
    await getCompanyRequiredParameterConfigs(getAuthorizedCompanyId(res), res.locals.lang)
  );
});

export const save = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof companyRequiredParameterSchemas.save>(req);
  res.json(
    await saveCompanyRequiredParameters(
      getRequestSession(req).user.id,
      getAuthorizedCompanyId(res),
      params.tableName,
      body.parameterNames,
      res.locals.lang
    )
  );
});
