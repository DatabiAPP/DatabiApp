import { type Request, type Response } from 'express';
import * as companyService from '../services/companyService.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import * as authorizationService from '../services/authorizationService.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type companySchemas } from '../schemas/company.js';
import { attachAuthzRevisionHeader } from '../utils/authzRevisionHeader.js';
import { attachReportRevisionHeader } from '../reports/reportExecutionCache.js';

// Los datos llegan validados y con la forma exacta del esquema (schemas/company.ts); cada handler
// arma explícitamente lo que se escribe en MongoDB, sin pasar el body tal cual.

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  getValidated<typeof companySchemas.byId>(req);
  const companyId = getAuthorizedCompanyId(res);
  const company = await companyService.getCompanyById(companyId);
  res.json(company);
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.create>(req);
  const userId = getRequestSession(req).user.id;
  const newCompany = await companyService.createCompanyForOperator(
    body,
    userId,
    res.locals?.lang,
    body.activeCompanyId
  );
  await attachAuthzRevisionHeader(res, { companyId: String(newCompany._id) });
  res.status(201).json(newCompany);
});

export const getCompaniesByIds = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.byIds>(req);
  const owned = new Set(await authorizationService.getCompanyIdsForUser(getRequestSession(req).user.id));
  const companies = await companyService.getCompaniesByIds(body.ids.filter(id => owned.has(id)));
  res.json(companies);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.update>(req);
  // Solo el nombre es editable: la identidad, el tenant (dataDbName) y las relaciones no se tocan.
  res.json(await companyService.updateCompany(
    getAuthorizedCompanyId(res),
    { name: body.name },
    getRequestSession(req).user.id
  ));
});

export const updateCompanyProfile = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof companySchemas.updateProfile>(req);
  res.json(await companyService.updateCompanyProfile(
    params.id,
    body,
    getRequestSession(req).user.id,
    res.locals?.lang
  ));
});

export const deleteCompany = asyncHandler(async (req: Request, res: Response) => {
  getValidated<typeof companySchemas.byId>(req);
  const userId = getRequestSession(req).user.id;
  const deleted = await companyService.deleteCompany(getAuthorizedCompanyId(res), userId, res.locals?.lang);
  await attachAuthzRevisionHeader(res, { userId });
  res.json(deleted);
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.addBusiness>(req);
  res.json(await companyService.createBusinessInCompany(
    getAuthorizedCompanyId(res), body.name, getRequestSession(req).user.id
  ));
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.removeBusiness>(req);
  res.json(await companyService.removeBusinessFromCompany(
    getAuthorizedCompanyId(res), params.businessId, getRequestSession(req).user.id
  ));
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  getValidated<typeof companySchemas.byCompanyId>(req);
  const userId = getRequestSession(req).user.id;
  const companyId = getAuthorizedCompanyId(res);
  const sources = await companyService.getExternalDbSourcesForCompany(companyId, userId);
  await attachReportRevisionHeader(res, companyId);
  res.json(sources);
});

export const getBusinessesForCompany = asyncHandler(async (req: Request, res: Response) => {
  getValidated<typeof companySchemas.byCompanyId>(req);
  res.json(await companyService.getBusinessesByCompanyId(getAuthorizedCompanyId(res)));
});
