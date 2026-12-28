import express from 'express';
import data from '../data.js';
import companyRoutes from './companyRoutes.js';
import externalDbRoutes from './externalDbRoutes.js';
import tableDataRoutes from './tableDataRoutes.js';
import authRoutes from './authRoutes.js';
import geoRoutes from './geoRoutes.js';
import virtualParamRoutes from './virtualParamRoutes.js';
import reportRoutes from './reportRoutes.js';
import reportTemplateRoutes from './reportTemplateRoutes.js';
import userViewPreferenceRoutes from './userViewPreferenceRoutes.js';
import countryRoutes from './countryRoutes.js';
import logRoutes from './logRoutes.js';
import authorizationRoutes from './authorizationRoutes.js';
import { requireAuth } from '../middlewares/requireAuth.js';

const router = express.Router();

// Montar rutas de autenticación en /auth
router.use('/auth', authRoutes);
router.use('/authorization', authorizationRoutes);

// Montar rutas de datos geográficos en /geo
router.use('/geo', geoRoutes);

// Montar rutas de compañías en /companies (sesión + pertenencia a la empresa)
router.use('/companies', requireAuth, companyRoutes);

// Montar rutas de external DBs en /external-dbs
router.use('/external-dbs', externalDbRoutes);

// Montar rutas de consulta de datos de tablas en /table-data
router.use('/table-data', requireAuth, tableDataRoutes);

// Montar rutas de parámetros enriquecidos en /virtual-params
router.use('/virtual-params', requireAuth, virtualParamRoutes);

// Reportes sobre datos de la conexión externa configurada para reportes
router.use('/reports', requireAuth, reportRoutes);
router.use('/report-templates', requireAuth, reportTemplateRoutes);
router.use('/reports/templates', requireAuth, reportTemplateRoutes);
router.use('/view-preferences', requireAuth, userViewPreferenceRoutes);
router.use('/logs', logRoutes);
router.use('/countries', requireAuth, countryRoutes);

if (process.env.NODE_ENV !== 'production') {
  // GET para devolver toda la lista (solo desarrollo/pruebas)
  router.get('/items', requireAuth, (req, res) => {
    res.json(data);
  });

  // GET por ID
  router.get('/items/:id', requireAuth, (req, res) => {
    const id = parseInt(String(req.params.id), 10);
    const item = data.find(d => d.Id === id.toString());
    if (item) {
      res.json(item);
    } else {
      res.status(404).json({ error: 'Item not found' });
    }
  });

  // POST para recibir y devolver un objeto
  router.post('/demo-object', requireAuth, (req, res) => {
    const body = req.body;
    res.json(body);
  });
}

export default router;
