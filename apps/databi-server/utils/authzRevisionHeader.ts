import type { Response } from 'express';
import { type ClientSession, Types } from 'mongoose';
import { Organization } from '../models/organizationModel.js';
import { Company } from '../models/companyModel.js';
import { User } from '../models/userModel.js';
import { AuthorizationAssignment } from '../models/authorizationModels.js';

export const AUTHZ_REVISION_HEADER = 'X-Databi-Authz-Rev';

export function formatAuthzRevision(organizationId: string, revision: number): string {
  const safeRevision = Number.isInteger(revision) && revision > 0 ? revision : 1;
  return `${organizationId}:${safeRevision}`;
}

export function setAuthzRevisionHeader(
  res: Response,
  organizationId: string,
  revision: number
): string {
  const formatted = formatAuthzRevision(organizationId, revision);
  if (typeof res.setHeader === 'function') {
    res.setHeader(AUTHZ_REVISION_HEADER, formatted);
  }
  if (res.locals) {
    res.locals.authzRevision = formatted;
  }
  return formatted;
}

export async function bumpOrganizationAuthzRevision(
  organizationId: string | Types.ObjectId,
  session?: ClientSession
): Promise<number> {
  const id = String(organizationId);
  if (!Types.ObjectId.isValid(id)) return 1;
  const updated = await Organization.findOneAndUpdate(
    { _id: id },
    { $inc: { authzRevision: 1 } },
    { new: true, session, projection: { authzRevision: 1 } }
  )
    .lean<{ authzRevision?: number } | null>()
    .exec();
  return updated?.authzRevision ?? 1;
}

export async function resolveOrganizationRevisionByOrgId(
  organizationId: string
): Promise<{ organizationId: string; revision: number; formatted: string } | null> {
  if (!Types.ObjectId.isValid(organizationId)) return null;
  const org = await Organization.findById(organizationId)
    .select('authzRevision')
    .lean<{ authzRevision?: number } | null>()
    .exec();
  if (!org) return null;
  const revision = org.authzRevision ?? 1;
  return {
    organizationId,
    revision,
    formatted: formatAuthzRevision(organizationId, revision),
  };
}

export async function resolveOrganizationRevisionByCompanyId(
  companyId: string
): Promise<{ organizationId: string; revision: number; formatted: string } | null> {
  if (!Types.ObjectId.isValid(companyId)) return null;
  const company = await Company.findById(companyId)
    .select('organizationId')
    .lean<{ organizationId?: Types.ObjectId } | null>()
    .exec();
  if (!company?.organizationId) return null;
  return resolveOrganizationRevisionByOrgId(String(company.organizationId));
}

async function canActorReadCompanyRevision(
  userId: string,
  companyId: string,
  organizationId: string
): Promise<boolean> {
  if (!Types.ObjectId.isValid(userId)) return false;
  const [hasAssignment, isOwner, user] = await Promise.all([
    AuthorizationAssignment.exists({ userId, companyId }),
    Organization.exists({ _id: organizationId, ownerUserId: userId }),
    User.findById(userId).select('organizationId').lean<{ organizationId?: Types.ObjectId } | null>().exec(),
  ]);
  if (hasAssignment || isOwner) return true;
  if (user?.organizationId && String(user.organizationId) === organizationId) return true;
  const orgCompanyIds = await Company.distinct('_id', { organizationId }).exec();
  if (orgCompanyIds.length === 0) return false;
  return Boolean(await AuthorizationAssignment.exists({ userId, companyId: { $in: orgCompanyIds } }));
}

export async function resolveOrganizationRevisionForActor(input: {
  userId?: string;
  companyId?: string;
  organizationId?: string;
}): Promise<{ organizationId: string; revision: number; formatted: string } | null> {
  if (input.organizationId) {
    return resolveOrganizationRevisionByOrgId(input.organizationId);
  }
  if (input.companyId && Types.ObjectId.isValid(input.companyId)) {
    const company = await Company.findById(input.companyId)
      .select('organizationId')
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    if (company?.organizationId) {
      const companyOrgId = String(company.organizationId);
      if (!input.userId || (await canActorReadCompanyRevision(input.userId, input.companyId, companyOrgId))) {
        return resolveOrganizationRevisionByOrgId(companyOrgId);
      }
    }
  }
  if (input.userId && Types.ObjectId.isValid(input.userId)) {
    const user = await User.findById(input.userId)
      .select('organizationId')
      .lean<{ organizationId?: Types.ObjectId } | null>()
      .exec();
    if (user?.organizationId) {
      return resolveOrganizationRevisionByOrgId(String(user.organizationId));
    }
  }
  return null;
}

export async function attachAuthzRevisionHeader(
  res: Response,
  input: { userId?: string; companyId?: string; organizationId?: string }
): Promise<string | undefined> {
  const resolved = await resolveOrganizationRevisionForActor(input);
  if (!resolved) return undefined;
  return setAuthzRevisionHeader(res, resolved.organizationId, resolved.revision);
}
