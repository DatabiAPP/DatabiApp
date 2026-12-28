import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { LOG_CATEGORY_PERMISSION } from '@ikxvxn/databi-sharedtypes';
import { companyAuthorizationFacade } from '../services/companyAuthorizationFacade.js';
import * as controller from '../controllers/logController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { requireAllCompanyPermissions, requireCompanyPermission, type AuthorizationTargetResolver } from '../middlewares/authorization.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { logSchemas } from '../schemas/log.js';
import { assertOrThrow, asyncHandler } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { AUTHZ_REVISION_HEADER } from '../utils/authzRevisionHeader.js';

const router = Router();
router.get('/cron/retention', controller.runRetentionCron);
const readCategoryPermissions = Object.values(LOG_CATEGORY_PERMISSION).map(action => ({
  resource: 'log' as const,
  action,
}));

const resolveLogCompany: AuthorizationTargetResolver = async req => {
  const values = [req.query.companyId, req.body?.companyId]
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  const [companyId, ...otherIds] = values;
  assertOrThrow(
    otherIds.every(id => id === companyId),
    403,
    getServerTexts(req.res?.locals?.lang).ERR_COMPANY_ACCESS_DENIED
  );
  return companyId ? { kind: 'company', companyId } : null;
};

const authorizeLogRead = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const session = req.authSession;
  assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
  const target = await resolveLogCompany(req);
  assertOrThrow(target?.kind === 'company', 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
  const response = await companyAuthorizationFacade.getEffectivePermissions({
    actorId: session.user.id,
    companyId: target.companyId,
    lang: res.locals?.lang,
  });
  const permissions = response.permissions.filter(permission => permission.resource === 'log');
  assertOrThrow(
    readCategoryPermissions.some(required => permissions.some(permission => permission.action === required.action)),
    403,
    getServerTexts(res.locals?.lang).ERR_COMPANY_ACCESS_DENIED
  );
  res.locals.authorizedCompany = { companyId: target.companyId };
  res.locals.logPermissions = permissions;
  if (response.authzRevision) {
    res.setHeader(AUTHZ_REVISION_HEADER, response.authzRevision);
    res.locals.authzRevision = response.authzRevision;
  }
  next();
});
router.use(requireAuth);
router.get('/retention', validateRequest(logSchemas.retention), requireCompanyPermission('log', 'read_retention', resolveLogCompany), controller.getRetention);
router.put('/retention', validateRequest(logSchemas.updateRetention), requireAllCompanyPermissions([
  { resource: 'log', action: 'read_retention' },
  { resource: 'log', action: 'configure_retention' },
], resolveLogCompany), controller.updateRetention);
router.post('/:id/restore-preview', validateRequest(logSchemas.restorePreview), requireCompanyPermission('log', 'restore', resolveLogCompany), controller.previewRestore);
router.post('/:id/restore', validateRequest(logSchemas.restore), requireCompanyPermission('log', 'restore', resolveLogCompany), controller.confirmRestore);
router.get('/', validateRequest(logSchemas.list), authorizeLogRead, controller.listLogs);
router.get('/:id/changes', validateRequest(logSchemas.changes), authorizeLogRead, controller.getLogChangePage);
router.get('/:id/viewed-row', validateRequest(logSchemas.detail), authorizeLogRead, controller.getViewedRow);
router.get('/:id', validateRequest(logSchemas.detail), authorizeLogRead, controller.getLog);

export default router;
