import { type Request, type Response } from 'express';
import { Types } from 'mongoose';
import * as companyService from '../services/companyService.js';
import * as userService from '../services/userService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getParamAsString } from '../utils/paramUtils.js';
import { getRequestSession } from '../utils/authorizationUtils.js';
import { type ICompany, type IBusiness } from '@ikxvxn/databi-sharedtypes';

const PROTECTED_COMPANY_FIELDS = [
  '_id',
  'id',
  'dataDbName',
  'externalDbs',
  'accessibleTables',
  'createdAt',
];

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);

  const company = await companyService.getCompanyById(id);
  res.json(company);
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyData = req.body as Partial<ICompany>;
  assertOrThrow(companyData.name, 400, t.ERR_COMPANY_NAME_REQUIRED);

  const newCompany = await companyService.createCompany(companyData);

  const userId = req.authSession?.user.id;
  if (userId) {
    await userService.addCompanyToUser(userId, String(newCompany._id));
  }

  res.status(201).json(newCompany);
});

export const getCompaniesByIds = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { ids } = req.body as { ids: string[] };
  assertOrThrow(Array.isArray(ids) && ids.length > 0, 400, t.ERR_COMPANY_ID_REQUIRED);
  // Solo se devuelven las empresas del usuario: pedir ids ajenos no revela nada.
  const owned = new Set(getRequestSession(req).user.companyIds.map(String));
  const companies = await companyService.getCompaniesByIds(ids.filter(id => owned.has(String(id))));
  res.json(companies);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  const updates = req.body as Partial<ICompany>;

  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);
  // Campos que definen la identidad y el aislamiento del tenant: nunca vienen del cliente.
  for (const field of PROTECTED_COMPANY_FIELDS) delete (updates as Record<string, unknown>)[field];
  assertOrThrow(Object.keys(updates).length > 0, 400, t.ERR_BODY_EMPTY);

  const updatedCompany = await companyService.updateCompany(id, updates);
  res.json(updatedCompany);
});

export const deleteCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);

  const deletedCompany = await companyService.deleteCompany(id);
  res.json(deletedCompany);
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyId = getParamAsString(req.params.companyId);
  const { name } = req.body as { name: string };

  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(name, 400, t.ERR_BUSINESS_NAME_REQUIRED);

  const newBusiness: IBusiness = {
    _id: new Types.ObjectId(),
    name: name.trim(),
    roles: [],
    accessibleTables: [],
    recipes: [],
    createdAt: new Date(),
  };

  const updatedCompany = await companyService.addBusinessToCompany(companyId, newBusiness);
  res.json(updatedCompany);
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyId = getParamAsString(req.params.companyId);
  const businessId = getParamAsString(req.params.businessId);

  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(businessId, 400, t.ERR_BUSINESS_ID_REQUIRED);

  const updatedCompany = await companyService.removeBusinessFromCompany(companyId, businessId);
  res.json(updatedCompany);
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyId = getParamAsString(req.params.companyId);
  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  const externalDbs = await companyService.getExternalDbsByCompanyId(companyId);
  res.json(externalDbs);
});

export const getBusinessesForCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyId = getParamAsString(req.params.companyId);
  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  const businesses = await companyService.getBusinessesByCompanyId(companyId);
  res.json(businesses);
});
