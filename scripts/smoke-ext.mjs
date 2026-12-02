#!/usr/bin/env node
/**
 * Extension Build Smoke & Optional Real-Browser Verification Script.
 *
 * Supports `--target=chrome|firefox` and optional `--browser` (Playwright).
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';
import { extRoot, inspectUpstream } from './discover-upstream.mjs';

const args = process.argv.slice(2);
const target = args.find((a) => a.startsWith('--target='))?.slice('--target='.length) || 'chrome';
const distDir = join(extRoot, target === 'firefox' ? 'dist-firefox' : 'dist');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function runStaticSmoke() {
  const manifestPath = join(distDir, 'manifest.json');
  assert.ok(existsSync(manifestPath), `${manifestPath} must exist`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  // 1. Manifest V3 contract checks
  assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
  assert.equal(manifest.default_locale, 'zh_CN', 'default_locale must be zh_CN');

  const isFirefox = target === 'firefox';
  if (isFirefox) {
    assert.ok(Array.isArray(manifest.background?.scripts), 'Firefox background.scripts required');
    assert.ok(manifest.sidebar_action?.default_panel, 'Firefox sidebar_action required');
    assert.ok(manifest.browser_specific_settings?.gecko?.id, 'Firefox gecko.id required');
    assert.equal(manifest.permissions.includes('sidePanel'), false, 'Firefox must omit sidePanel permission');
  } else {
    assert.ok(manifest.background?.service_worker, 'background.service_worker required');
    assert.ok(manifest.side_panel?.default_path, 'side_panel.default_path required');
  }

  assert.ok(Array.isArray(manifest.permissions), 'permissions must be an array');
  assert.ok(manifest.permissions.includes('storage'), 'storage permission required');
  assert.ok(manifest.permissions.includes('scripting'), 'scripting permission required');
  assert.ok(manifest.permissions.includes('contextMenus'), 'contextMenus permission required');
  assert.ok(manifest.permissions.includes('notifications'), 'notifications permission required');
  assert.ok(
    Array.isArray(manifest.optional_host_permissions) &&
      manifest.optional_host_permissions.includes('https://*/*'),
    'optional_host_permissions must guard dynamic host access'
  );

  // 2. i18n `_locales` validation for every __MSG_*__ key in manifest
  const manifestRaw = readFileSync(manifestPath, 'utf8');
  const msgKeys = new Set();
  const msgRe = /__MSG_([a-zA-Z0-9_]+)__/g;
  let mm;
  while ((mm = msgRe.exec(manifestRaw)) !== null) msgKeys.add(mm[1]);

  for (const locale of ['zh_CN', 'en']) {
    const locPath = join(distDir, '_locales', locale, 'messages.json');
    assert.ok(existsSync(locPath), `Missing locale file: _locales/${locale}/messages.json`);
    const messages = JSON.parse(readFileSync(locPath, 'utf8'));
    for (const key of msgKeys) {
      assert.ok(
        messages[key]?.message && messages[key].message.trim().length > 0,
        `Missing i18n key "${key}" in _locales/${locale}/messages.json`
      );
    }
  }

  // 3. Icons PNG header validation
  for (const [size, rel] of Object.entries(manifest.icons || {})) {
    const abs = join(distDir, rel);
    assert.ok(existsSync(abs), `Icon ${size}px missing: ${rel}`);
    const buf = readFileSync(abs);
    assert.ok(
      buf.length > 8 && buf.subarray(0, 8).equals(PNG_MAGIC),
      `Icon ${rel} is not a valid PNG`
    );
  }

  // 4. DNR rules JSON validation
  for (const res of manifest.declarative_net_request?.rule_resources || []) {
    const abs = join(distDir, res.path);
    assert.ok(existsSync(abs), `DNR resource missing: ${res.path}`);
    const rules = JSON.parse(readFileSync(abs, 'utf8'));
    assert.ok(Array.isArray(rules) && rules.length > 0, `DNR rules must be non-empty in ${res.path}`);
    for (const r of rules) {
      assert.equal(typeof r.id, 'number');
      assert.ok(r.action && r.condition);
    }
  }

  // 5. Side Panel HTML referenced assets exist
  const spRel = manifest.side_panel?.default_path || manifest.sidebar_action?.default_panel;
  const spAbs = join(distDir, spRel);
  assert.ok(existsSync(spAbs), `Side Panel HTML missing: ${spRel}`);
  const spHtml = readFileSync(spAbs, 'utf8');
  const assetRe = /(?:src|href)="([^"]+)"/g;
  let m;
  let checkedAssets = 0;
  while ((m = assetRe.exec(spHtml)) !== null) {
    const ref = m[1];
    if (/^(https?:|data:|#)/.test(ref)) continue;
    const resolved = ref.startsWith('/')
      ? join(distDir, ref.slice(1))
      : resolve(dirname(spAbs), ref);
    assert.ok(existsSync(resolved) && statSync(resolved).size > 0, `Missing sidepanel asset: ${ref}`);
    checkedAssets += 1;
  }
  assert.ok(checkedAssets >= 2, 'Side Panel HTML should reference bundled JS and CSS');

  // 6. Syntax-compile all classic IIFE content scripts using node:vm
  const upstream = inspectUpstream();
  const iifeScripts = [
    'enhancements.js',
    ...upstream.themes.map((t) => t.bundleRelPath),
  ];

  for (const rel of iifeScripts) {
    const abs = join(distDir, rel);
    assert.ok(existsSync(abs), `Content script missing: ${rel}`);
    const code = readFileSync(abs, 'utf8');
    assert.ok(code.length > 200, `Content script unexpectedly tiny: ${rel}`);
    new vm.Script(code, { filename: rel });
  }

  // 7. Background bundle exists and is non-empty
  const bgFile = manifest.background?.service_worker || manifest.background?.scripts?.[0];
  const swAbs = join(distDir, bgFile);
  assert.ok(existsSync(swAbs) && statSync(swAbs).size > 500, 'background.js must be valid');

  // 8. Sticker directory sanity check
  const stickersDir = join(distDir, 'assets', 'stickers');
  if (upstream.stickersDir) {
    assert.ok(existsSync(stickersDir) && readdirSync(stickersDir).length > 0, 'Stickers must be copied');
  }

  console.log(
    `[smoke] Static MV3 smoke (${target}) PASSED (${iifeScripts.length} IIFE scripts, ${msgKeys.size} i18n keys × 2 locales, ${checkedAssets} sidepanel assets)`
  );
}

async function runBrowserSmoke() {
  if (target !== 'chrome') {
    console.log('[smoke] --browser smoke is only supported for --target=chrome.');
    return;
  }
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.log('[smoke] Skipping --browser smoke: `playwright` package is not installed.');
    return;
  }

  const { chromium } = playwright;
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
    ],
  });

  try {
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 10_000 });
    }
    const extId = new URL(sw.url()).host;
    assert.ok(extId, 'Extension ID should be resolved from active Service Worker');

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`chrome-extension://${extId}/sidepanel/index.html`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('.sp-tabs', { timeout: 5000 });

    const tabBtns = await page.locator('.sp-tab-btn').all();
    assert.equal(tabBtns.length, 5, 'Side Panel should render 5 main tabs');
    for (const btn of tabBtns) {
      await btn.click();
      await page.waitForTimeout(120);
    }

    assert.deepEqual(errors, [], `Side Panel emitted runtime errors: ${errors.join('; ')}`);
    console.log(`[smoke] Browser smoke PASSED (extId=${extId}, 5 tabs rendered with 0 errors)`);
  } finally {
    await context.close();
  }
}

async function main() {
  const withBrowser = args.includes('--browser');
  runStaticSmoke();
  if (withBrowser) {
    await runBrowserSmoke();
  }
}

main().catch((err) => {
  console.error('[smoke] FAILED:', err);
  process.exit(1);
});
