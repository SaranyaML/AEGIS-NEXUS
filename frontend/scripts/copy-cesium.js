/**
 * Copies CesiumJS runtime assets (web workers, widgets, third-party libs, assets)
 * into public/cesium so Vite serves them in dev and includes them in the build.
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import { cpSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const version = require('cesium/package.json').version;

const source = join(root, 'node_modules', 'cesium', 'Build', 'Cesium');
const target = join(root, 'public', 'cesium');
const stamp = join(target, '.version');

if (existsSync(stamp) && readFileSync(stamp, 'utf8') === version) {
  console.log(`[cesium] assets for ${version} already in place`);
} else {
  mkdirSync(target, { recursive: true });
  for (const dir of ['Workers', 'ThirdParty', 'Assets', 'Widgets']) {
    cpSync(join(source, dir), join(target, dir), { recursive: true });
  }
  writeFileSync(stamp, version);
  console.log(`[cesium] copied ${version} assets to public/cesium`);
}
