import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['api/index.ts'],
  format: ['cjs'],
  target: 'node20',
  outDir: 'dist',
  outExtension: () => ({ js: '.js' }),
  clean: true,
  bundle: true,
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false,
  // Incluir TODO el código local en el bundle, excluyendo solo node_modules
  noExternal: [/^(?!node_modules)/],
});
