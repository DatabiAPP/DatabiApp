import { defineConfig } from 'tsup';
import type { Plugin } from 'esbuild';
import fs from 'fs';
import path from 'path';

/**
 * Plugin esbuild personalizado que reescribe imports de .ts a .js
 * Esto es necesario para Serverless Functions en Vercel (ESM nativo)
 */
const extRewriterPlugin: Plugin = {
  name: 'ext-rewriter',
  setup(build) {
    build.onLoad({ filter: /\.[tj]s$/ }, async args => {
      let contents = await fs.promises.readFile(args.path, 'utf8');

      // Reescribir: import X from './path' -> import X from './path.js'
      // Solo si no terminan ya en .js o .json
      contents = contents.replace(
        /from\s+['"`](\.\.?\/[^'"`.]+)(?<!\.js)(?<!\.json)(['"`])/g,
        "from '$1.js'$2"
      );

      return { contents, loader: 'ts' };
    });
  },
};

export default defineConfig({
  // Procesar archivos individuales de api/
  entry: ['api/index.ts'],

  // Sin bundling - cada archivo se transpila independientemente
  format: ['esm'],
  target: 'node20',
  outDir: 'dist/api',
  outExtension: () => ({ js: '.js' }),

  // Configuración para Serverless Functions
  clean: true,
  bundle: false,
  splitting: false,
  sourcemap: false,
  shims: true,
  dts: false,

  // Procesar con plugin de reescritura de extensiones
  esbuildOptions(options) {
    options.plugins = [extRewriterPlugin];
  },

  minify: false,
});
