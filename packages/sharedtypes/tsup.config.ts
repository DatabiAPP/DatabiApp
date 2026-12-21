export default {
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'es2022',
  // Keep the existing CommonJS files and per-module declarations from tsc.
  onSuccess: 'tsc -p tsconfig.json',
};
