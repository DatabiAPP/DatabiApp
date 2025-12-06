import { type Request, type Response } from 'express';
import * as companyService from '../services/companyService.ts';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { type ICompany, type IBusiness } from '../interfaces/companyInterfaces.ts';

export const getCompanyById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  assertOrThrow(id, 400, 'ID de compañía requerido');

  const company = await companyService.getCompanyById(id);
  res.json(company);
});

export const createCompany = asyncHandler(async (req: Request, res: Response) => {
  const companyData = req.body as Partial<ICompany>;
  assertOrThrow(companyData.name, 400, 'El nombre de la compañía es requerido');

  const newCompany = await companyService.createCompany(companyData);
  res.status(201).json(newCompany);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body as Partial<ICompany>;

  assertOrThrow(id, 400, 'ID de compañía requerido');
  assertOrThrow(Object.keys(updates).length > 0, 400, 'Body vacío');

  const updatedCompany = await companyService.updateCompany(id, updates);
  res.json(updatedCompany);
});

export const deleteCompany = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  assertOrThrow(id, 400, 'ID de compañía requerido');

  const deletedCompany = await companyService.deleteCompany(id);
  res.json(deletedCompany);
});

export const addBusinessToCompany = asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const newBusiness = req.body as IBusiness;

  assertOrThrow(companyId, 400, 'ID de compañía requerido');
  assertOrThrow(newBusiness.name, 400, 'El nombre del negocio es requerido');

  const updatedCompany = await companyService.addBusinessToCompany(companyId, newBusiness);
  res.json(updatedCompany);
});

export const removeBusinessFromCompany = asyncHandler(async (req: Request, res: Response) => {
  const { companyId, businessId } = req.params;

  assertOrThrow(companyId, 400, 'ID de compañía requerido');
  assertOrThrow(businessId, 400, 'ID de negocio requerido');

  const updatedCompany = await companyService.removeBusinessFromCompany(companyId, businessId);
  res.json(updatedCompany);
});

export const getExternalDbsForCompany = asyncHandler(async (req: Request, res: Response) => {
  const { companyId } = req.params;
  assertOrThrow(companyId, 400, 'ID de compañía requerido');
  const externalDbs = await companyService.getExternalDbsByCompanyId(companyId);
  res.json(externalDbs);
});
