import { Company } from '../models/companyModel.ts';
import { type ICompany, type IBusiness } from '../interfaces/companyInterfaces.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';

export const getCompanyById = async (id: string) => {
  const company = await Company.findById(id).populate('externalDbs').exec();
  assertOrThrow(company, 404, 'Compañía no encontrada');
  return company;
};

// Crear nueva compañía
export const createCompany = async (companyData: Partial<ICompany>) => {
  const newCompany = new Company(companyData);
  return await newCompany.save();
};

// Actualizar compañía
export const updateCompany = async (id: string, updates: Partial<ICompany>) => {
  const updatedCompany = await Company.findByIdAndUpdate(
    id,
    { $set: updates},
    { new: true, runValidators: true }
  );
  assertOrThrow(updatedCompany, 404, 'Compañía no encontrada');
  return updatedCompany;
};

// Eliminar compañía
export const deleteCompany = async (id: string) => {
  const deleted = await Company.findByIdAndDelete(id);
  assertOrThrow(deleted, 404, 'Compañía no encontrada');
  return deleted;
};

// Agregar negocio a una compañía
export const addBusinessToCompany = async (companyId: string, newBusiness: IBusiness) => {
  const company = await Company.findById(companyId);
  assertOrThrow(company, 404, 'Compañía no encontrada');

  company.businesses.push(newBusiness);
  await company.save();
  return company;
};

// Eliminar negocio de una compañía
export const removeBusinessFromCompany = async (companyId: string, businessId: string) => {
  const company = await Company.findById(companyId);
  assertOrThrow(company, 404, 'Compañía no encontrada');

  company.businesses = company.businesses.filter((b) => b._id.toString() !== businessId);
  await company.save();
  return company;
};