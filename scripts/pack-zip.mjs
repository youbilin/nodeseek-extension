#!/usr/bin/env node
/**
 * Packages `dist/` (Chrome/Edge) or `dist-firefox/` (Firefox) into a store-ready
 * POSIX-compliant zip archive under `release/`.
 *
 * On Windows, uses .NET `ZipArchive` with explicit forward-slash (`/`) entry
 * names (instead of `Compress-Archive`, which writes Windows `\` separators that
 * can fail Linux-hosted Chrome Web Store / Firefox AMO unpackers).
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
  const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$srcRoot = (Resolve-Path '${distDir.replace(/'/g, "''")}').Path
$zipFile = '${zipPath.replace(/'/g, "''")}'
$archive = [System.IO.Compression.ZipFile]::Open($zipFile, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem -Path $srcRoot -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($srcRoot.Length).TrimStart('\\', '/') -replace '\\\\', '/'
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $archive,
      $_.FullName,
      $rel,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $archive.Dispose()
}
`;
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });
}

console.log(`[pack-zip] Created POSIX release archive (${target}): ${zipPath}`);
