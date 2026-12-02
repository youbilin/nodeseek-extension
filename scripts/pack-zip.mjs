#!/usr/bin/env node
/**
 * Packages `dist/` (Chrome/Edge) or `dist-firefox/` (Firefox) into a store-ready
 * zip archive under `release/`. Uses platform-native zip (`Compress-Archive` on
 * Windows, `zip` on Unix) to keep zero extra npm dependencies.
 *
 * Flags:
 *   --target=chrome|firefox  (default: chrome)
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { extRoot } from './discover-upstream.mjs';

const args = process.argv.slice(2);
const target = args.find((a) => a.startsWith('--target='))?.slice('--target='.length) || 'chrome';
if (target !== 'chrome' && target !== 'firefox') {
  throw new Error(`[pack-zip] 不支持的打包目标 "${target}"`);
}

const pkg = JSON.parse(readFileSync(join(extRoot, 'package.json'), 'utf8'));
const distDir = join(extRoot, target === 'firefox' ? 'dist-firefox' : 'dist');
const releaseDir = join(extRoot, 'release');

if (!existsSync(join(distDir, 'manifest.json'))) {
  throw new Error(`[pack-zip] ${distDir}/manifest.json 不存在，请先运行对应构建命令`);
}

mkdirSync(releaseDir, { recursive: true });
const suffix = target === 'firefox' ? '-firefox' : '';
const zipName = `nodeseek-extension${suffix}-v${pkg.version}.zip`;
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

console.log(`[pack-zip] Created release archive (${target}): ${zipPath}`);
