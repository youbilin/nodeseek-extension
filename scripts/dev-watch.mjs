#!/usr/bin/env node
/**
 * Smart Incremental Development Watcher for NodeSeek Theme Suite.
 *
 * Watches both `nodeseek-extension/{src,public}` and upstream
 * `../nodeseek-ui/{shared,themes}` and picks the narrowest rebuild scope:
 *   - `ext/src/{sidepanel,background}` or `ext/public` -> `--shell-only`
 *   - `upstream/themes/<id>/**`                        -> `--theme=<id>`
 *   - `ext/src/{runtime,shared}` or `upstream/shared`  -> full rebuild
 */
import { existsSync, watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { extRoot, resolveUpstreamRoot } from './discover-upstream.mjs';

const IGNORE_RE =
  /(^|[\\/])(\.git|node_modules|dist|release)[\\/]|generated-catalog\.ts$|\.(swp|tmp|bak)$|~$/;

let running = false;
let activeChild = null;
let debounceTimer = null;

/**
 * Pending rebuild intent coalesced across rapid file saves:
 *   - full: true         -> full rebuild
 *   - shell: true        -> rebuild shell
 *   - themes: Set<id>    -> rebuild specific themes
 */
const pending = {
  full: false,
  shell: false,
  themes: new Set(),
};

function classifyChange(label, rawFilename) {
  const filename = String(rawFilename || '').replace(/\\/g, '/');
  if (!filename || IGNORE_RE.test(filename)) return null;

  if (label === 'ext/public') {
    return { kind: 'shell', detail: `public/${filename}` };
  }
  if (label === 'ext/src') {
    if (
      filename.startsWith('sidepanel/') ||
      filename.startsWith('background/') ||
      filename.startsWith('runtime/enhancements/') ||
      filename === 'runtime/native-enhancements-entry.ts'
    ) {
      return { kind: 'shell', detail: `src/${filename}` };
    }
    return { kind: 'full', detail: `src/${filename}` };
  }
  if (label === 'upstream/themes') {
    const themeId = filename.split('/')[0];
    if (themeId && !themeId.startsWith('.')) {
      return { kind: 'theme', themeId, detail: `themes/${filename}` };
    }
    return { kind: 'full', detail: `themes/${filename}` };
  }
  return { kind: 'full', detail: `${label}/${filename}` };
}

function enqueueChange(intent) {
  if (intent.kind === 'full') {
    pending.full = true;
    pending.shell = false;
    pending.themes.clear();
  } else if (!pending.full) {
    if (intent.kind === 'shell') {
      pending.shell = true;
    } else if (intent.kind === 'theme' && intent.themeId) {
      pending.themes.add(intent.themeId);
    }
  }
}

function takeNextBuildPlan() {
  if (pending.full) {
    pending.full = false;
    pending.shell = false;
    pending.themes.clear();
    return [{ label: 'full build', args: [] }];
  }

  const steps = [];
  if (pending.shell) {
    pending.shell = false;
    steps.push({ label: 'shell-only', args: ['--shell-only'] });
  }
  if (pending.themes.size > 0) {
    const ids = [...pending.themes];
    pending.themes.clear();
    if (ids.length > 2) {
      steps.push({ label: 'full build', args: [] });
    } else {
      for (const id of ids) {
        steps.push({ label: `theme:${id}`, args: [`--theme=${id}`] });
      }
    }
  }
  return steps;
}

function spawnBuildStep(step) {
  return new Promise((resolve) => {
    console.log(`\n[dev-watch] Running ${step.label}...`);
    const child = spawn(
      process.execPath,
      [join(extRoot, 'scripts', 'build-ext.mjs'), ...step.args],
      { cwd: extRoot, stdio: 'inherit' }
    );
    activeChild = child;
    child.on('exit', (code) => {
      activeChild = null;
      resolve(code ?? 1);
    });
  });
}

async function flushQueue() {
  if (running) return;
  const steps = takeNextBuildPlan();
  if (steps.length === 0) return;

  running = true;
  let allOk = true;
  for (const step of steps) {
    const code = await spawnBuildStep(step);
    if (code !== 0) {
      allOk = false;
      console.error(`[dev-watch] Step "${step.label}" failed with code ${code}.`);
      break;
    }
  }
  running = false;

  if (allOk) {
    console.log('[dev-watch] Build succeeded. Reload extension in chrome://extensions.');
  }

  if (pending.full || pending.shell || pending.themes.size > 0) {
    void flushQueue();
  }
}

function scheduleChange(label, filename) {
  const intent = classifyChange(label, filename);
  if (!intent) return;
  enqueueChange(intent);
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    console.log(`[dev-watch] Change detected: ${intent.detail}`);
    void flushQueue();
  }, 180);
}

const upstreamRoot = resolveUpstreamRoot();
console.log(`[dev-watch] Smart incremental watcher active (upstream: ${upstreamRoot})`);

pending.full = true;
void flushQueue();

const watchTargets = [
  { label: 'ext/src', dir: join(extRoot, 'src') },
  { label: 'ext/public', dir: join(extRoot, 'public') },
  { label: 'upstream/shared', dir: join(upstreamRoot, 'shared') },
  { label: 'upstream/themes', dir: join(upstreamRoot, 'themes') },
];

const watchers = [];
for (const target of watchTargets) {
  if (!existsSync(target.dir)) continue;
  const w = watch(target.dir, { recursive: true }, (_eventType, filename) => {
    scheduleChange(target.label, filename);
  });
  watchers.push(w);
}

function shutdown() {
  console.log('\n[dev-watch] Shutting down watchers...');
  for (const w of watchers) {
    try {
      w.close();
    } catch {
      // ignore
    }
  }
  if (activeChild) {
    try {
      activeChild.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
