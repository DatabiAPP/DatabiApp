import mongoose, { Schema, type Model } from 'mongoose';

export interface IPendingCompanyInvitation extends mongoose.Document {
  tokenHash: string;
  email: string;
  name: string;
  companyId: mongoose.Types.ObjectId;
  requestedBy: mongoose.Types.ObjectId;
  roleKey: string;
  expiresAt: Date;
  createdAt: Date;
}

const PendingCompanyInvitationSchema = new Schema<IPendingCompanyInvitation>(
  {
    tokenHash: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    name: { type: String, required: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    roleKey: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PendingCompanyInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PendingCompanyInvitation =
  (mongoose.models.PendingCompanyInvitation as Model<IPendingCompanyInvitation> | undefined) ??
  mongoose.model<IPendingCompanyInvitation>(
    'PendingCompanyInvitation',
    PendingCompanyInvitationSchema
  );
