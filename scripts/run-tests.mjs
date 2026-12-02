#!/usr/bin/env node
/**
 * Zero-extra-dependency unit test runner for NodeSeek Theme Suite.
 *
 * Compiles tested TypeScript pure modules into a temporary directory using
 * Vite's bundled esbuild (works identically on Node 20, 22, and 26+), then
 * executes `tests/*.test.mjs` with Node's native `node --test` runner.
 */
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { build as esbuild } from 'esbuild';
import { extRoot, resolveUpstreamRoot } from './discover-upstream.mjs';

const tempDir = mkdtempSync(join(tmpdir(), 'ns-ext-tests-'));
const upstreamRoot = resolveUpstreamRoot();

try {
  await esbuild({
    entryPoints: [
      resolve(extRoot, 'src/shared/ext-enhancements.ts'),
      resolve(extRoot, 'src/shared/cloud-sync.ts'),
      resolve(extRoot, 'src/shared/trade-calc.ts'),
      resolve(extRoot, 'src/shared/backup-merge.ts'),
      resolve(extRoot, 'src/shared/radar-parser.ts'),
    ],
    outdir: tempDir,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    outExtension: { '.js': '.mjs' },
    alias: {
      '@ext': resolve(extRoot, 'src'),
      '@ns-shared': resolve(upstreamRoot, 'shared'),
    },
  });

  const testsDir = join(extRoot, 'tests');
  const testFiles = readdirSync(testsDir)
    .filter((f) => f.endsWith('.test.mjs'))
    .sort()
    .map((f) => join(testsDir, f));

  if (testFiles.length === 0) {
    console.log('[test] No test files found.');
    process.exit(0);
  }

  const res = spawnSync(process.execPath, ['--test', ...testFiles], {
    cwd: extRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      NS_EXT_TEST_BUILD_DIR: tempDir,
    },
  });

  process.exit(res.status ?? 1);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
