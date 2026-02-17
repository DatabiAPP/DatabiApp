import { type Request, type Response } from 'express';
import * as companyService from '../services/companyService.ts';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { getServerTexts } from '../i18n/index.ts';
import { type ICompany, type IBusiness } from '@ikxvxn/databi-sharedtypes';

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { id } = req.params;
  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);

  const company = await companyService.getCompanyById(id);
  res.json(company);
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const companyData = req.body as Partial<ICompany>;
  assertOrThrow(companyData.name, 400, t.ERR_COMPANY_NAME_REQUIRED);

  const newCompany = await companyService.createCompany(companyData);
  res.status(201).json(newCompany);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { id } = req.params;
  const updates = req.body as Partial<ICompany>;

  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(Object.keys(updates).length > 0, 400, t.ERR_BODY_EMPTY);

  const updatedCompany = await companyService.updateCompany(id, updates);
  res.json(updatedCompany);
});

export const deleteCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { id } = req.params;
  assertOrThrow(id, 400, t.ERR_COMPANY_ID_REQUIRED);

  const deletedCompany = await companyService.deleteCompany(id);
  res.json(deletedCompany);
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { companyId } = req.params;
  const newBusiness = req.body as IBusiness;

  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(newBusiness.name, 400, t.ERR_BUSINESS_NAME_REQUIRED);

  const updatedCompany = await companyService.addBusinessToCompany(companyId, newBusiness);
  res.json(updatedCompany);
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { companyId, businessId } = req.params;

  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(businessId, 400, t.ERR_BUSINESS_ID_REQUIRED);

  const updatedCompany = await companyService.removeBusinessFromCompany(companyId, businessId);
  res.json(updatedCompany);
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { companyId } = req.params;
  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  const externalDbs = await companyService.getExternalDbsByCompanyId(companyId);
  res.json(externalDbs);
});
