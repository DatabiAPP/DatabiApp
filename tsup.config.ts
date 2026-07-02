import { defineConfig } from 'tsup';

export default defineConfig({
  // Punto de entrada: server/index.ts
  entry: ['server/index.ts'],

  // Single file bundle
  format: ['cjs'],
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

  // CRÍTICO: Incluir TODO el código local (controllers, services, routes, models, utils)
  // SOLO excluir node_modules (dependencias externas)
  noExternal: [/.*/],

  // Minificación opcional (mejorar tamaño en Vercel)
  minify: false,
});
