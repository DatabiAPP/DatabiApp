import type { Request, Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import * as geoQueryService from '../services/geoQueryService.js';
import { syncGeoData, isGeoDataLoaded } from '../services/geoSyncService.js';
import { syncPostalCodes } from '../services/postalCodeSyncService.js';

// GET /geo/provincias
export const getProvincias = asyncHandler(async (_req: Request, res: Response) => {
  const data = await geoQueryService.getProvincias();
  res.json({ data });
});

// GET /geo/provincias/:idProvincia/cantones
export const getCantonesByProvincia = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const idProvincia = Number(req.params.idProvincia);
  assertOrThrow(!isNaN(idProvincia), 400, t.GEO_INVALID_PROVINCIA_ID);

  const data = await geoQueryService.getCantonesDeProvncia(idProvincia);
  assertOrThrow(data.length > 0, 404, t.GEO_PROVINCIA_NOT_FOUND);

  res.json({ data });
});

// GET /geo/cantones/:idCanton/distritos
export const getDistritosByCanton = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const idCanton = Number(req.params.idCanton);
  assertOrThrow(!isNaN(idCanton), 400, t.GEO_INVALID_CANTON_ID);

  const data = await geoQueryService.getDistritosDelCanton(idCanton);
  assertOrThrow(data.length > 0, 404, t.GEO_CANTON_NOT_FOUND);

  res.json({ data });
});

// GET /geo/distritos/:idDistrito/ancestry
export const getDistritoAncestry = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const idDistrito = Number(req.params.idDistrito);
  assertOrThrow(!isNaN(idDistrito), 400, t.GEO_INVALID_DISTRITO_ID);

  const ancestry = await geoQueryService.getDistritoAncestry(idDistrito);
  assertOrThrow(ancestry, 404, t.GEO_DISTRITO_NOT_FOUND);

  res.json(ancestry);
});

// GET /geo/codigos-postales/:codigoPostal
export const getAncestryByCodigoPostal = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const codigoPostal = Number(req.params.codigoPostal);
  assertOrThrow(!isNaN(codigoPostal), 400, t.GEO_INVALID_CODIGO_POSTAL);

  const ancestry = await geoQueryService.getAncestryByCodigoPostal(codigoPostal);
  assertOrThrow(ancestry, 404, t.GEO_CODIGO_POSTAL_NOT_FOUND);

  res.json(ancestry);
});

// POST /geo/codigos-postales/sync (sin auth por ahora, igual que /geo/sync)
export const syncCodigosPostales = asyncHandler(async (_req: Request, res: Response) => {
  const result = await syncPostalCodes();
  res.status(201).json(result);
});

// POST /geo/sync  (sin auth por ahora — ver requerimiento §8.3)
// Query param ?force=true para forzar resincronización
export const syncGeo = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const forceSync = req.query.force === 'true';

  if (!forceSync) {
    const alreadyLoaded = await isGeoDataLoaded();
    assertOrThrow(!alreadyLoaded, 409, t.GEO_ALREADY_SYNCED);
  }

  const result = await syncGeoData();
  res.status(201).json(result);
});
