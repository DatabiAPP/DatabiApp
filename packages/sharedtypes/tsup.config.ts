export default {
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'es2022',
  // Keep the existing CommonJS files and per-module declarations from tsc.
  onSuccess: 'npx --yes --package typescript@5.9.3 tsc -p tsconfig.json',
};
