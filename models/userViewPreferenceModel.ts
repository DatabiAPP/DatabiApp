import { Schema, model, type Document, type Types } from 'mongoose';
import { reportNumberFormatSchema, type ReportNumberFormat } from '../reports/reportNumberFormat.js';

export type UserViewPreferenceType = 'table' | 'report';

export interface IUserViewPreference extends Document {
  userId: Types.ObjectId;
  externalDbId: Types.ObjectId;
  viewType: UserViewPreferenceType;
  viewKey: string;
  hiddenColumnKeys: string[];
  numberFormat?: ReportNumberFormat;
  createdAt: Date;
  updatedAt: Date;
}

const userViewPreferenceSchema = new Schema<IUserViewPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true, index: true },
    viewType: { type: String, enum: ['table', 'report'], required: true },
    viewKey: { type: String, required: true, trim: true, maxlength: 100 },
    numberFormat: { type: String, enum: reportNumberFormatSchema.options },
    hiddenColumnKeys: {
      type: [String],
      required: true,
      default: [],
      validate: {
        validator: (value: string[]) => value.length <= 500,
        message: 'demasiadas columnas ocultas',
      },
    },
  },
  { timestamps: true }
);

userViewPreferenceSchema.index(
  { userId: 1, externalDbId: 1, viewType: 1, viewKey: 1 },
  { unique: true }
);

export const UserViewPreference = model<IUserViewPreference>(
  'UserViewPreference',
  userViewPreferenceSchema
);
