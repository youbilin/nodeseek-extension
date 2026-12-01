#!/usr/bin/env node
/**
 * Development watcher for NodeSeek Theme Suite.
 *
 * Watches both `nodeseek-extension/src` and upstream `../nodeseek-ui/{shared,themes}`
 * and triggers an incremental rebuild into `dist/` so you can simply click
 * "Reload" in `chrome://extensions`.
 */
import { watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { extRoot, resolveUpstreamRoot } from './discover-upstream.mjs';

let running = false;
let pending = false;
let debounceTimer = null;

function runBuild() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  pending = false;

  console.log('\n[dev-watch] Rebuilding extension...');
  const child = spawn(process.execPath, [join(extRoot, 'scripts', 'build-ext.mjs')], {
    cwd: extRoot,
    stdio: 'inherit',
  });

  child.on('exit', (code) => {
    running = false;
    if (code === 0) {
      console.log('[dev-watch] Build succeeded. Reload extension in chrome://extensions.');
    } else {
      console.error(`[dev-watch] Build failed with code ${code}.`);
    }
    if (pending) runBuild();
  });
}

function scheduleBuild(label, filename) {
  if (!filename || filename.includes('generated-catalog.ts')) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    console.log(`[dev-watch] Change detected (${label}): ${filename}`);
    runBuild();
  }, 200);
}

const upstreamRoot = resolveUpstreamRoot();
console.log(`[dev-watch] Watching extension src & upstream (${upstreamRoot})...`);

runBuild();

const watchTargets = [
  { label: 'ext/src', dir: join(extRoot, 'src') },
  { label: 'upstream/shared', dir: join(upstreamRoot, 'shared') },
  { label: 'upstream/themes', dir: join(upstreamRoot, 'themes') },
];

for (const target of watchTargets) {
  watch(target.dir, { recursive: true }, (_eventType, filename) => {
    scheduleBuild(target.label, filename);
  });
}
