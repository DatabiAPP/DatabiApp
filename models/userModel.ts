import mongoose, { Schema, model, type Document, type Model, type Types as MongooseTypes } from 'mongoose';
import { type AuthProvider } from '@ikxvxn/databi-sharedtypes';

const SALT_ROUNDS = 12;

export interface IUser extends Document {
  companyId: MongooseTypes.ObjectId;
  name: string;
  email: string;
  passwordHash: string | null;  // null para usuarios OAuth-only
  provider: AuthProvider;
  googleId?: string;
  avatarUrl?: string;
  roles: string[];
  createdAt: Date;
  lastLogin: Date | null;
  loginTries: number;
}

const UserSchema = new Schema<IUser>({
  companyId:    { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name:         { type: String, required: true },
  email:        {
    type: String,
    required: true,
    lowercase: true,
    index: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Formato de email inválido'],
  },
  passwordHash: { type: String, default: null },
  provider:     { type: String, enum: ['google', 'local'], required: true },
  googleId:     { type: String, sparse: true, index: true },
  avatarUrl:    { type: String },
  roles:        { type: [String], default: ['admin'] },
  createdAt:    { type: Date, default: Date.now },
  lastLogin:    { type: Date, default: null },
  loginTries:   { type: Number, default: 0 },
});

UserSchema.index({ companyId: 1, email: 1 }, { unique: true });

UserSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret) {
    if (ret._id) {
      ret.id = String(ret._id);
      delete ret._id;
    }
    (ret as unknown as Record<string, unknown>).passwordHash = undefined;
    delete ret.googleId;
    (ret as unknown as Record<string, unknown>).loginTries = undefined;
    return ret;
  },
});

export { SALT_ROUNDS };
export const User = (mongoose.models.User ?? model<IUser>('User', UserSchema)) as Model<IUser>;

// Necesario para el import de mongoose en ESM
