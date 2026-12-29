import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  target: 'es2020',
  sourcemap: true,
  // While watching, keep the type declarations a full build put in dist.
  clean: !options.watch,
  dts: false,
}));
