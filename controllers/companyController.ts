import { type Request, type Response } from 'express';
import { Types } from 'mongoose';
import * as companyService from '../services/companyService.js';
import * as userService from '../services/userService.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { getRequestSession } from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type companySchemas } from '../schemas/company.js';
import { type IBusiness } from '@ikxvxn/databi-sharedtypes';

// Los datos llegan validados y con la forma exacta del esquema (schemas/company.ts); cada handler
// arma explícitamente lo que se escribe en MongoDB, sin pasar el body tal cual.

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byId>(req);
  res.json(await companyService.getCompanyById(params.id));
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof companySchemas.create>(req);

  const newCompany = await companyService.createCompany({ name: body.name });

  const userId = req.authSession?.user.id;
  if (userId) {
    await userService.addCompanyToUser(userId, String(newCompany._id));
  }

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
  res.json(await companyService.deleteCompany(params.id));
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof companySchemas.addBusiness>(req);

  const newBusiness: IBusiness = {
    _id: new Types.ObjectId(),
    name: body.name,
    roles: [],
    accessibleTables: [],
    recipes: [],
    createdAt: new Date(),
  };

  res.json(await companyService.addBusinessToCompany(params.companyId, newBusiness));
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.removeBusiness>(req);
  res.json(await companyService.removeBusinessFromCompany(params.companyId, params.businessId));
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byCompanyId>(req);
  res.json(await companyService.getExternalDbsByCompanyId(params.companyId));
});

export const getBusinessesForCompany = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof companySchemas.byCompanyId>(req);
  res.json(await companyService.getBusinessesByCompanyId(params.companyId));
});