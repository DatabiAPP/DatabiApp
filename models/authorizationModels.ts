import mongoose, { Schema, model, type Document, type Model, type Types } from 'mongoose';

export interface IAuthorizationRole extends Document {
  key: string;
  name: string;
  hierarchyLevel: number;
  active: boolean;
  companyId?: Types.ObjectId;
  permissions?: { resourceKey: string; actionKey: string }[];
  createdAt: Date;
}

const AuthorizationRoleSchema = new Schema<IAuthorizationRole>({
  key: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  hierarchyLevel: { type: Number, required: true, min: 1 },
  active: { type: Boolean, default: true, required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
  permissions: {
    type: [{ _id: false, resourceKey: String, actionKey: String }],
    default: undefined,
  },
  createdAt: { type: Date, default: Date.now, required: true },
});

export interface IAuthorizationAssignment extends Document {
  userId: Types.ObjectId;
  companyId: Types.ObjectId;
  roleKey: string;
  actorId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AuthorizationAssignmentSchema = new Schema<IAuthorizationAssignment>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  roleKey: { type: String, required: true, trim: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now, required: true },
  updatedAt: { type: Date, default: Date.now, required: true },
});
AuthorizationAssignmentSchema.index({ userId: 1, companyId: 1 }, { unique: true });
AuthorizationAssignmentSchema.index({ companyId: 1, roleKey: 1 });

export interface IAuthorizationAssignmentAudit extends Document {
  actorId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  companyId: Types.ObjectId;
  action: 'assign' | 'change' | 'revoke' | 'sales_scope'; // Keep historical audit records readable.
  oldRoleKey?: string;
  newRoleKey?: string;
  oldSalesScope?: { externalDbId: Types.ObjectId; salesRepId: string };
  newSalesScope?: { externalDbId: Types.ObjectId; salesRepId: string };
  createdAt: Date;
}

const AuthorizationAssignmentAuditSchema = new Schema<IAuthorizationAssignmentAudit>({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  targetUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  action: { type: String, enum: ['assign', 'change', 'revoke', 'sales_scope'], required: true },
  oldRoleKey: { type: String },
  newRoleKey: { type: String },
  oldSalesScope: { externalDbId: Schema.Types.ObjectId, salesRepId: String },
  newSalesScope: { externalDbId: Schema.Types.ObjectId, salesRepId: String },
  createdAt: { type: Date, default: Date.now, required: true },
});
AuthorizationAssignmentAuditSchema.index({ companyId: 1, createdAt: -1 });

export interface AuthorizationGrantRecord {
  roleKey: string;
  resourceKey: string;
  actionKey: string;
}

export interface AuthorizationPolicyRevisionRecord {
  revision: number;
  grants: AuthorizationGrantRecord[];
  actorId: string;
  createdAt: Date;
}

export interface IAuthorizationPolicy extends Document {
  revision: number;
  companyMemberRolesMigrated?: boolean;
  analystRoleMigrated?: boolean;
  companyProfileAccessMigrated?: boolean;
  grants: AuthorizationGrantRecord[];
  history: AuthorizationPolicyRevisionRecord[];
  updatedAt: Date;
  updatedBy: string;
}

const GrantSchema = new Schema<AuthorizationGrantRecord>(
  {
    roleKey: { type: String, required: true },
    resourceKey: { type: String, required: true },
    actionKey: { type: String, required: true },
  },
  { _id: false }
);

const PolicyRevisionSchema = new Schema<AuthorizationPolicyRevisionRecord>(
  {
    revision: { type: Number, required: true },
    grants: { type: [GrantSchema], required: true },
    actorId: { type: String, required: true },
    createdAt: { type: Date, required: true },
  },
  { _id: false }
);

const AuthorizationPolicySchema = new Schema<IAuthorizationPolicy>({
  _id: { type: String, default: 'active' },
  revision: { type: Number, required: true },
  grants: { type: [GrantSchema], required: true },
  history: { type: [PolicyRevisionSchema], default: [] },
  companyMemberRolesMigrated: Boolean,
  analystRoleMigrated: Boolean,
  companyProfileAccessMigrated: Boolean,
  updatedAt: { type: Date, required: true },
  updatedBy: { type: String, required: true },
});

export type PlatformCapability =
  | 'users:manage'
  | 'policy:manage'
  | 'companies:create'
  | 'company_required_parameters:manage'
  | 'memberships:manage:any_company';

export interface IPlatformAdmin extends Document {
  userId: Types.ObjectId;
  capabilities: PlatformCapability[];
  createdAt: Date;
  createdBy: Types.ObjectId;
}

const PlatformAdminSchema = new Schema<IPlatformAdmin>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  capabilities: {
    type: [String],
    enum: [
      'users:manage',
      'policy:manage',
      'companies:create',
      'company_required_parameters:manage',
      'memberships:manage:any_company',
    ],
    required: true,
  },
  createdAt: { type: Date, default: Date.now, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
});

export const AuthorizationRole = (mongoose.models.AuthorizationRole ??
  model<IAuthorizationRole>('AuthorizationRole', AuthorizationRoleSchema)) as Model<IAuthorizationRole>;
export const AuthorizationAssignment = (mongoose.models.AuthorizationAssignment ??
  model<IAuthorizationAssignment>('AuthorizationAssignment', AuthorizationAssignmentSchema)) as Model<IAuthorizationAssignment>;
export const AuthorizationAssignmentAudit = (mongoose.models.AuthorizationAssignmentAudit ??
  model<IAuthorizationAssignmentAudit>('AuthorizationAssignmentAudit', AuthorizationAssignmentAuditSchema)) as Model<IAuthorizationAssignmentAudit>;
export const AuthorizationPolicy = (mongoose.models.AuthorizationPolicy ??
  model<IAuthorizationPolicy>('AuthorizationPolicy', AuthorizationPolicySchema)) as Model<IAuthorizationPolicy>;
export const PlatformAdmin = (mongoose.models.PlatformAdmin ??
  model<IPlatformAdmin>('PlatformAdmin', PlatformAdminSchema)) as Model<IPlatformAdmin>;
