import { defineConfig } from 'tsup';

export default defineConfig({
  // Procesar archivos individuales de api/ sin bundling
  entry: ['api/index.ts'],

  // Sin bundling - cada archivo se transpila independientemente
  format: ['esm'],
  target: 'node20',
  outDir: 'dist/api',
  outExtension: () => ({ js: '.js' }),

  // Configuración para Serverless Functions de Vercel
  clean: true,
  bundle: false,
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false,

  minify: false,
});
