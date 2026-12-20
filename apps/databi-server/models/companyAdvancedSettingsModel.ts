import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { CompanyAdvancedSettings } from '../services/companyAdvancedSettingsService.js';

interface CompanyAdvancedSettingsRecord {
  companyId: Types.ObjectId;
  settings: CompanyAdvancedSettings;
}

const schema = new Schema<CompanyAdvancedSettingsRecord>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
  settings: { type: Schema.Types.Mixed, required: true },
});

export default (mongoose.models.CompanyAdvancedSettings ??
  mongoose.model<CompanyAdvancedSettingsRecord>('CompanyAdvancedSettings', schema)) as Model<CompanyAdvancedSettingsRecord>;
