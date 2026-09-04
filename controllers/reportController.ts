import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as reportService from '../services/reportService.js';
import { getServerTexts } from '../i18n/index.js';

export const getInvoiceReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';

  assertOrThrow(startDate, 400, t.REPORT_START_DATE_REQUIRED);
  assertOrThrow(endDate, 400, t.REPORT_END_DATE_REQUIRED);

  const result = await reportService.getInvoiceReport({ startDate, endDate }, res.locals.lang);
  res.json(result);
});
