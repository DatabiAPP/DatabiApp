import { Router } from 'express';
import * as geoController from '../controllers/geoController.js';

const router = Router();

// GETS - Obtiene todas las provincias, cantones por provincia y distritos por canton. Pueden guardar en cache en el cliente.
// Valorar si luego  separar en rutas distintas (p.ej. /provincias, /cantones, /distritos) o dejar anidados como ahora.
// Por ahora los dejo anidados por uso en dropdowns
router.get('/provincias', geoController.getProvincias);
router.get('/provincias/:idProvincia/cantones', geoController.getCantonesByProvincia);
router.get('/cantones/:idCanton/distritos', geoController.getDistritosByCanton);
router.get('/distritos/:idDistrito/ancestry', geoController.getDistritoAncestry);

// Para sync inicial
router.post('/sync', geoController.syncGeo);

export default router;
