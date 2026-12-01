#!/usr/bin/env node
/**
 * Packages `dist/` into a Chrome Web Store / GitHub Release zip archive.
 * Uses platform-native zip (`Compress-Archive` on Windows, `zip` on Unix)
 * to keep zero extra npm dependencies.
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { extRoot } from './discover-upstream.mjs';

const pkg = JSON.parse(readFileSync(join(extRoot, 'package.json'), 'utf8'));
const distDir = join(extRoot, 'dist');
const releaseDir = join(extRoot, 'release');

if (!existsSync(join(distDir, 'manifest.json'))) {
  throw new Error('[pack-zip] dist/manifest.json 不存在，请先运行 npm run build');
}

mkdirSync(releaseDir, { recursive: true });
const zipName = `nodeseek-extension-v${pkg.version}.zip`;
const zipPath = join(releaseDir, zipName);
if (existsSync(zipPath)) rmSync(zipPath, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${distDir}\\*' -DestinationPath '${zipPath}' -Force`,
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });
}

console.log(`[pack-zip] Created release archive: ${zipPath}`);
