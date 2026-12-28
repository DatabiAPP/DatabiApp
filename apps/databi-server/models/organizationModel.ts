import mongoose, { Schema, model, type Document, type Model, type Types } from 'mongoose';

export interface IOrganization extends Document {
  name: string;
  ownerUserId?: Types.ObjectId;
  rolesSeededAt?: Date;
  authzRevision: number;
  createdAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>({
  name: { type: String, required: true, trim: true },
  ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  rolesSeededAt: { type: Date },
  authzRevision: { type: Number, default: 1, min: 1 },
  createdAt: { type: Date, default: Date.now, required: true },
});

export const Organization = (mongoose.models.Organization ??
  model<IOrganization>('Organization', OrganizationSchema)) as Model<IOrganization>;
