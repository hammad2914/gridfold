import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The repository root. Naming it keeps Next from guessing when a parent folder has a lockfile of its own.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
