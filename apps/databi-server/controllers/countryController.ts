import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { listActiveCountries } from '../services/countryService.js';

export const listCountries = asyncHandler(async (_req: Request, res: Response) => {
  const data = await listActiveCountries();
  res.json({ data });
});
