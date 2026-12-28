import mongoose, { Schema, model, type Document, type Model, type Types as MongooseTypes } from 'mongoose';
import { type AuthProvider } from '@ikxvxn/databi-sharedtypes';

const SALT_ROUNDS = 12;

export interface IUser extends Document {
  organizationId?: MongooseTypes.ObjectId;
  companyIds: MongooseTypes.ObjectId[];
  name: string;
  email: string;
  passwordHash: string | null;  // null para usuarios OAuth-only
  provider: AuthProvider;
  googleId?: string;
  avatarUrl?: string;
  /**
   * `false` = cuenta nueva pendiente de verificar el correo (no puede iniciar sesión).
   * `undefined` = cuenta anterior a la verificación de correo: se acepta (decisión explícita).
   */
  emailVerified?: boolean;
  emailVerifiedAt?: Date;
  emailVerification?: { tokenHash?: string; expiresAt?: Date; sentAt?: Date };
  passwordReset?: { tokenHash?: string; expiresAt?: Date; sentAt?: Date };
  passwordChangedAt?: Date;
  /** Las sesiones emitidas antes de esta fecha ya no valen (se fija al restablecer la contraseña). */
  sessionsValidAfter?: Date;
  createdAt: Date;
  lastLogin: Date | null;
  loginTries: number;
}

const UserSchema = new Schema<IUser>({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
  companyIds:   [{ type: Schema.Types.ObjectId, ref: 'Company', index: true }],
  name:         { type: String, required: true },
  email:        {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    index: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Formato de email inválido'],
  },
  passwordHash: { type: String, default: null },
  provider:     { type: String, enum: ['google', 'local'], required: true },
  googleId:     { type: String, sparse: true, index: true },
  avatarUrl:    { type: String },
  // Sin default a propósito: las cuentas existentes no tienen el campo y siguen entrando.
  emailVerified:   { type: Boolean },
  emailVerifiedAt: { type: Date },
  emailVerification: {
    tokenHash: { type: String, index: true, sparse: true },
    expiresAt: { type: Date },
    sentAt:    { type: Date },
  },
  passwordReset: {
    tokenHash: { type: String, index: true, sparse: true },
    expiresAt: { type: Date },
    sentAt:    { type: Date },
  },
  passwordChangedAt:  { type: Date },
  sessionsValidAfter: { type: Date },
  createdAt:    { type: Date, default: Date.now },
  lastLogin:    { type: Date, default: null },
  loginTries:   { type: Number, default: 0 },
});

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
    delete (ret as unknown as Record<string, unknown>).emailVerification;
    delete (ret as unknown as Record<string, unknown>).passwordReset;
    (ret as unknown as Record<string, unknown>).loginTries = undefined;
    return ret;
  },
});

export { SALT_ROUNDS };
export const User = (mongoose.models.User ?? model<IUser>('User', UserSchema)) as Model<IUser>;

// Necesario para el import de mongoose en ESM


