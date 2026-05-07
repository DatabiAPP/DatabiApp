import express from 'express';
import data from '../data.js';
import companyRoutes from './companyRoutes.ts';
import externalDbRoutes from './externalDbRoutes.ts';
import tableDataRoutes from './tableDataRoutes.ts';
import authRoutes from './authRoutes.ts';
import geoRoutes from './geoRoutes.ts';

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
