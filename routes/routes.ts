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

const router = express.Router();

// Montar rutas de autenticación en /auth
router.use('/auth', authRoutes);

// Montar rutas de datos geográficos en /geo
router.use('/geo', geoRoutes);

// Montar rutas de compañías en /companies
router.use('/companies', companyRoutes);

// Montar rutas de external DBs en /external-dbs
router.use('/external-dbs', externalDbRoutes);

// Montar rutas de consulta de datos de tablas en /table-data
router.use('/table-data', tableDataRoutes);

// Montar rutas de parámetros enriquecidos en /virtual-params
router.use('/virtual-params', virtualParamRoutes);

// Reportes sobre datos de la conexión externa configurada para reportes
router.use('/reports', reportRoutes);
router.use('/report-templates', reportTemplateRoutes);
router.use('/reports/templates', reportTemplateRoutes);

// GET para devolver toda la lista
router.get('/items', (req, res) => {
  res.json(data);
});

// GET por ID
router.get('/items/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const item = data.find(d => d.Id === id.toString());
  if (item) {
    res.json(item);
  } else {
    res.status(404).json({ error: 'Item not found' });
  }
});

// POST para recibir y devolver un objeto
router.post('/demo-object', (req, res) => {
  const body = req.body;
  res.json(body);
});

export default router;
