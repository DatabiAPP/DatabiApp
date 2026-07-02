import { defineConfig } from 'tsup';

export default defineConfig({
  // Usar api/index.ts como punto de entrada principal (Vercel serverless)
  entry: ['api/index.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  // BUNDLING COMPLETO - Todo se empaqueta en un único archivo
  bundle: true,
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false, // No generar .d.ts en producción con bundling
  // Las extensiones se manejan automáticamente con bundling
  esbuildOptions(options) {
    options.outExtension = {
      '.js': '.js',
    };
  },
});


