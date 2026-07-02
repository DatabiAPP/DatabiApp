import app from '../app';
import { startServer } from '../app';

// Iniciar servidor en Vercel
// En Vercel, este es el entry point para la Serverless Function
startServer().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

export default app;

// Configuración para Vercel
export const config = {
  runtime: 'nodejs',
  maxDuration: 60,
};
