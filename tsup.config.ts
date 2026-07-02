import { defineConfig } from 'tsup';

export default defineConfig({
  // Punto de entrada: server/index.ts
  entry: ['server/index.ts'],

  // Single file bundle
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  outExtension: () => ({ js: '.js' }),

  // Limpieza y bundling completo
  clean: true,
  bundle: true,
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false,

  // Incluir TODO el código local (controllers, services, routes, models, utils)
  // Las dependencias npm se cargan en tiempo de ejecución (NO se bundlearn)
  // Esto evita conflictos con require() dinámico en librerías como mongoose, dotenv, express, etc.
  // Comportamiento por defecto de tsup: excluye node_modules automáticamente

  // Minificación opcional (mejorar tamaño en Vercel)
  minify: false,
});
