import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The repository root. Naming it keeps Next from guessing when a parent folder has a lockfile of its own.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Plain files in `out/`, so any static host can serve the demo.
  output: 'export',
  // Set by .github/workflows/pages.yml, because GitHub Pages serves the site under the repository's name.
  basePath: process.env.DEMO_BASE_PATH || undefined,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
