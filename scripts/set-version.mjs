// Writes one version into the root, both packages and the demo, and into every dependency one of
// them has on an @opengrid package. Run it as: npm run version:set -- 0.2.0
import { readFileSync, writeFileSync } from 'node:fs';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version ?? '')) {
  console.error('Give the new version, for example: npm run version:set -- 0.2.0');
  process.exit(1);
}

const files = ['package.json', 'packages/core/package.json', 'packages/react/package.json', 'apps/demo/package.json'];

for (const file of files) {
  const url = new URL(`../${file}`, import.meta.url);
  const manifest = JSON.parse(readFileSync(url, 'utf8'));
  // The demo is never published and keeps its own version.
  if (file !== 'apps/demo/package.json') manifest.version = version;
  for (const name of Object.keys(manifest.dependencies ?? {})) {
    if (name.startsWith('@opengrid/')) manifest.dependencies[name] = version;
  }
  writeFileSync(url, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${file} -> ${version}`);
}

console.log('Now run npm install to refresh the lock file.');
