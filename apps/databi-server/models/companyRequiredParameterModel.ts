import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface ICompanyRequiredParameter extends Document {
  companyId: Types.ObjectId;
  provider: 'quickbooks_desktop';
  tableName: string;
  parameterNames: string[];
  updatedAt: Date;
  updatedBy: Types.ObjectId;
}

const CompanyRequiredParameterSchema = new Schema<ICompanyRequiredParameter>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  provider: {
    type: String,
    enum: ['quickbooks_desktop'],
    required: true,
  },
  tableName: { type: String, required: true, trim: true },
  parameterNames: { type: [String], required: true, default: [] },
  updatedAt: { type: Date, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
});
CompanyRequiredParameterSchema.index(
  { companyId: 1, provider: 1, tableName: 1 },
  { unique: true }
);

const CompanyRequiredParameter =
  (mongoose.models.CompanyRequiredParameter ??
    mongoose.model<ICompanyRequiredParameter>(
      'CompanyRequiredParameter',
      CompanyRequiredParameterSchema
    )) as Model<ICompanyRequiredParameter>;

export default CompanyRequiredParameter;
