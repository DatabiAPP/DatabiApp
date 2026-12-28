import { Router } from 'express';
import * as geoController from '../controllers/geoController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { heavyLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { geoSchemas } from '../schemas/geo.js';

const router = Router();

// GETS - Obtiene todas las provincias, cantones por provincia y distritos por canton. Pueden guardar en cache en el cliente.
// Valorar si luego  separar en rutas distintas (p.ej. /provincias, /cantones, /distritos) o dejar anidados como ahora.
// Por ahora los dejo anidados por uso en dropdowns
router.get('/provincias', geoController.getProvincias);
router.get('/provincias/:idProvincia/cantones', validateRequest(geoSchemas.provincia), geoController.getCantonesByProvincia);
router.get('/cantones/:idCanton/distritos', validateRequest(geoSchemas.canton), geoController.getDistritosByCanton);
router.get('/distritos/:idDistrito/ancestry', validateRequest(geoSchemas.distrito), geoController.getDistritoAncestry);
router.get('/codigos-postales/:codigoPostal', validateRequest(geoSchemas.codigoPostal), geoController.getAncestryByCodigoPostal);

// Para sync inicial / mantenimiento programado (protegido con CRON_SECRET en el controlador)
router.post('/sync', heavyLimiter, validateRequest(geoSchemas.sync), geoController.syncGeo);
router.post('/codigos-postales/sync', heavyLimiter, geoController.syncCodigosPostales);

export default router;
