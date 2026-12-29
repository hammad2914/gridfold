import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  target: 'es2020',
  sourcemap: true,
  // While watching, keep the type declarations a full build put in dist.
  clean: !options.watch,
  dts: false,
  external: ['react', 'react-dom', 'react/jsx-runtime', '@gridfold/core'],
  // Every component here uses state or effects, so the whole entry is a client module for Next.js.
  banner: { js: "'use client';" },
  // The stylesheet is not imported by the code, so it is copied beside the bundle after each build.
  onSuccess: 'node scripts/copy-styles.mjs',
}));
