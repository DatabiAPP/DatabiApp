import { type Request, type Response } from 'express';
import * as companyService from '../services/companyService.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { getRequestSession } from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type companySchemas } from '../schemas/company.js';

// Los datos llegan validados y con la forma exacta del esquema (schemas/company.ts); cada handler
// arma explícitamente lo que se escribe en MongoDB, sin pasar el body tal cual.

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byId>(req);
  res.json(await companyService.getCompanyById(params.id));
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.create>(req);
  const userId = getRequestSession(req).user.id;
  const newCompany = await companyService.createCompanyForOperator(
    body.name,
    userId,
    res.locals?.lang
  );
  res.status(201).json(newCompany);
});

export const getCompaniesByIds = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.byIds>(req);
  // Solo se devuelven las empresas del usuario: pedir ids ajenos no revela nada.
  const owned = new Set(getRequestSession(req).user.companyIds.map(String));
  const companies = await companyService.getCompaniesByIds(body.ids.filter(id => owned.has(id)));
  res.json(companies);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof companySchemas.update>(req);
  // Solo el nombre es editable: la identidad, el tenant (dataDbName) y las relaciones no se tocan.
  res.json(await companyService.updateCompany(params.id, { name: body.name }));
});

export const deleteCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byId>(req);
  const userId = getRequestSession(req).user.id;
  res.json(await companyService.deleteCompany(params.id, userId, res.locals?.lang));
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof companySchemas.addBusiness>(req);
  res.json(await companyService.createBusinessInCompany(params.companyId, body.name));
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.removeBusiness>(req);
  res.json(await companyService.removeBusinessFromCompany(params.companyId, params.businessId));
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byCompanyId>(req);
  const userId = getRequestSession(req).user.id;
  res.json(await companyService.getExternalDbSourcesForCompany(params.companyId, userId));
});

export const getBusinessesForCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byCompanyId>(req);
  res.json(await companyService.getBusinessesByCompanyId(params.companyId));
});