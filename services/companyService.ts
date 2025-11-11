import { Company } from '../models/companyModel.ts';
import { type ICompany, type IBusiness } from '../interfaces/companyInterfaces.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';

// Payload type aliases for clarity and reuse
type CompanyPayload = Partial<ICompany>;

// Helper types and builder for add-business atomic operation
type BusinessNameFilter = FilterQuery<ICompany> & { 'businesses.name'?: { $ne: string } };
function buildAddBusinessQuery(companyId: string, newBusiness: IBusiness) {
  const filter: BusinessNameFilter = {
    _id: new Types.ObjectId(companyId),
    'businesses.name': { $ne: newBusiness.name },
  };
  const update: UpdateQuery<ICompany> = { $push: { businesses: newBusiness } };
  const options = { new: true };
  return { filter, update, options } as const;
}

// Helper para construir la operación atómica de remover un business
function buildRemoveBusinessQuery(companyId: string, businessId: string) {
  const filter = { _id: new Types.ObjectId(companyId), 'businesses._id': new Types.ObjectId(businessId) } as const;
  const update: UpdateQuery<ICompany> = { $pull: { businesses: { _id: new Types.ObjectId(businessId) } } };
  const options = { new: true };
  return { filter, update, options } as const;
}

export const getCompanyById = async (id: string) => {
  const company = await Company.findById(id).populate('externalDbs').exec();
  assertOrThrow(company, 404, 'Compañía no encontrada');
  return company;
};

// Crear nueva compañía
export const createCompany = async (companyData: CompanyPayload) => {
  const { businesses, ...companyOnly } = companyData as CompanyPayload & { businesses?: IBusiness[] };
  const newCompany = new Company(companyOnly as CompanyPayload);
  return await newCompany.save();
};

// Actualizar compañía
export const updateCompany = async (id: string, updates: CompanyPayload) => {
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
  // Usar operación atómica para evitar race conditions y duplicados por name
  const { filter, update, options } = buildAddBusinessQuery(companyId, newBusiness);
  const updated = await Company.findOneAndUpdate(filter, update, options).exec();
  if (updated) return updated;

  // Determinar si la compañía no existe o el business ya estaba presente
  const companyExists = await Company.exists({ _id: new Types.ObjectId(companyId) });
  assertOrThrow(companyExists, 404, 'Compañía no encontrada');

  const businessExists = await Company.exists({ _id: new Types.ObjectId(companyId), 'businesses.name': newBusiness.name });
  assertOrThrow(!businessExists, 409, 'Negocio ya existe en la compañía');

  // Fallback
  assertOrThrow(false, 400, 'No se pudo añadir negocio');
};

// Eliminar negocio de una compañía
export const removeBusinessFromCompany = async (companyId: string, businessId: string) => {
  const { filter, update, options } = buildRemoveBusinessQuery(companyId, businessId);
  const updated = await Company.findOneAndUpdate(filter, update, options).exec();
  if (updated) return updated;

  // Si no se actualizó: determinar si la compañía existe o el business no estaba presente
  const companyExists = await Company.exists({ _id: new Types.ObjectId(companyId) });
  assertOrThrow(companyExists, 404, 'Compañía no encontrada');

  const businessExists = await Company.exists({ _id: new Types.ObjectId(companyId), 'businesses._id': new Types.ObjectId(businessId) });
  assertOrThrow(businessExists, 404, 'Negocio no encontrado');

  // Fallback
  assertOrThrow(false, 400, 'No se pudo eliminar negocio');
};