import { Router } from 'express';
import * as geoController from '../controllers/geoController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { heavyLimiter } from '../middlewares/rateLimiters.js';

const router = Router();

// GETS - Obtiene todas las provincias, cantones por provincia y distritos por canton. Pueden guardar en cache en el cliente.
// Valorar si luego  separar en rutas distintas (p.ej. /provincias, /cantones, /distritos) o dejar anidados como ahora.
// Por ahora los dejo anidados por uso en dropdowns
router.get('/provincias', geoController.getProvincias);
router.get('/provincias/:idProvincia/cantones', geoController.getCantonesByProvincia);
router.get('/cantones/:idCanton/distritos', geoController.getDistritosByCanton);
router.get('/distritos/:idDistrito/ancestry', geoController.getDistritoAncestry);
router.get('/codigos-postales/:codigoPostal', geoController.getAncestryByCodigoPostal);

// Para sync inicial
router.post('/sync', requireAuth, heavyLimiter, geoController.syncGeo);
router.post('/codigos-postales/sync', requireAuth, heavyLimiter, geoController.syncCodigosPostales);

export default router;
