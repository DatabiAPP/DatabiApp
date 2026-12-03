import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger.js';

export function requestLogging(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID();
  const startedAt = process.hrtime.bigint();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.once('finish', () => {
    const path = req.route
      ? `${req.baseUrl}${String(req.route.path)}`
      : 'unmatched';
    if (path === '/' || path === '/health') return;

    const statusCode = res.statusCode;
    if (statusCode < 400) return;
    const level = statusCode >= 500 ? 'error' : 'warn';
    logger.log({
      level,
      message: 'http.request.completed',
      event: 'http_request',
      requestId,
      method: req.method,
      route: path,
      statusCode,
      durationMs: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
      ...(res.locals.logErrorCode ? { errorCode: res.locals.logErrorCode } : {}),
      ...(req.authSession?.user?.id ? { actorId: String(req.authSession.user.id) } : {}),
      ...(res.locals.authorizedCompany?.companyId
        ? { companyId: String(res.locals.authorizedCompany.companyId) }
        : {}),
    });
  });

  next();
}
