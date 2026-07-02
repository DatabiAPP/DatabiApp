import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['app.ts', 'api/index.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  splitting: false,
  sourcemap: false,
  shims: true,
  // Mantener extensiones de archivos en imports
  esbuildOptions(options) {
    options.outExtension = {
      '.js': '.js',
    };
  },
});
