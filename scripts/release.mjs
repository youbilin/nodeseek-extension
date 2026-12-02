#!/usr/bin/env node
/**
 * One-command Release Orchestrator for NodeSeek Theme Suite.
 *
 * Usage:
 *   node scripts/release.mjs                  # Verify & pack current version
 *   node scripts/release.mjs --version=0.2.0  # Bump version, verify & pack
 *   node scripts/release.mjs --dry-run        # Preview checks without writing
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { extRoot } from './discover-upstream.mjs';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const versionArg = args.find((a) => a.startsWith('--version='))?.slice('--version='.length);

const pkgPath = join(extRoot, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));

if (versionArg) {
  if (!/^\d+\.\d+\.\d+$/.test(versionArg)) {
    throw new Error(`[release] 版本号格式无效: "${versionArg}"，应为 x.y.z（例如 0.2.0）`);
  }
  console.log(`[release] Version bump: ${pkg.version} -> ${versionArg}`);
  if (!dryRun) {
    pkg.version = versionArg;
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  }
}

const targetVersion = versionArg || pkg.version;

// Check privacy policy & changelog presence
const privacyPath = join(extRoot, 'PRIVACY.md');
const changelogPath = join(extRoot, 'CHANGELOG.md');
if (!existsSync(privacyPath)) {
  throw new Error('[release] 缺少 PRIVACY.md，无法执行商店发版');
}
if (!existsSync(changelogPath)) {
  console.warn('[release] WARNING: 尚未创建 CHANGELOG.md');
}

function runNodeScript(label, scriptRelPath, scriptArgs = []) {
  console.log(`\n[release] Step: ${label}`);
  if (dryRun) return;
  const res = spawnSync(process.execPath, [join(extRoot, scriptRelPath), ...scriptArgs], {
    cwd: extRoot,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`[release] Step "${label}" failed with exit code ${res.status}`);
  }
}

function runTsc() {
  console.log('\n[release] Step: TypeScript check (tsc --noEmit)');
  if (dryRun) return;
  const tscBin = join(extRoot, 'node_modules', 'typescript', 'bin', 'tsc');
  const res = spawnSync(process.execPath, [tscBin, '--noEmit'], {
    cwd: extRoot,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`[release] TypeScript check failed with exit code ${res.status}`);
  }
}

runNodeScript('Update upstream catalog', 'scripts/build-ext.mjs', ['--catalog-only']);
runTsc();
runNodeScript('Unit & upstream contract tests', 'scripts/run-tests.mjs');
runNodeScript('Full parallel MV3 build (Chrome/Edge)', 'scripts/build-ext.mjs');
runNodeScript('Static MV3 smoke verification (Chrome/Edge)', 'scripts/smoke-ext.mjs');
runNodeScript('Full parallel MV3 build (Firefox)', 'scripts/build-ext.mjs', ['--target=firefox']);
runNodeScript('Static MV3 smoke verification (Firefox)', 'scripts/smoke-ext.mjs', ['--target=firefox']);
runNodeScript('Pack Chrome/Edge archive', 'scripts/pack-zip.mjs', ['--target=chrome']);
runNodeScript('Pack Firefox archive', 'scripts/pack-zip.mjs', ['--target=firefox']);

const manifestPath = join(extRoot, 'dist', 'manifest.json');
if (!dryRun && existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  console.log('\n============================================================');
  console.log(`Release Ready : NodeSeek Theme Suite v${manifest.version}`);
  console.log(`Chrome / Edge : release/nodeseek-extension-v${manifest.version}.zip`);
  console.log(`Firefox MV3   : release/nodeseek-extension-firefox-v${manifest.version}.zip`);
  console.log(`Permissions   : ${(manifest.permissions || []).join(', ')}`);
  console.log(
    `Optional Host : ${(manifest.optional_host_permissions || []).join(', ') || '(none)'}`
  );
  console.log('============================================================\n');
} else if (dryRun) {
  console.log(`[release] Dry-run complete for v${targetVersion}.`);
}
