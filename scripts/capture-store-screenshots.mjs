#!/usr/bin/env node
/**
 * Automated Store Screenshot Generator (1280x800 PNGs for Chrome Web Store & Edge Add-ons).
 *
 * Requires `playwright` installed in your environment (`npm i -D playwright`).
 * Loads the built extension from `dist/`, captures light & dark views of each
 * Side Panel tab, and saves them under `release/screenshots/`.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { extRoot } from './discover-upstream.mjs';

const distDir = join(extRoot, 'dist');
const outDir = join(extRoot, 'release', 'screenshots');

async function main() {
  if (!existsSync(join(distDir, 'manifest.json'))) {
    throw new Error('[screenshots] dist/manifest.json 不存在，请先运行 npm run build');
  }

  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.log(
      '[screenshots] 未检测到 playwright。如需自动生成 1280×800 商店宣传截图，请先运行:\n' +
        '  npm i -D playwright && npx playwright install chromium\n' +
        '然后再次执行 npm run screenshots'
    );
    return;
  }

  mkdirSync(outDir, { recursive: true });
  const { chromium } = playwright;
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 1280, height: 800 },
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
    const page = await context.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto(`chrome-extension://${extId}/sidepanel/index.html`, {
      waitUntil: 'networkidle',
    });
    await page.waitForSelector('.sp-tabs', { timeout: 5000 });

    const tabs = [
      { idx: 0, name: '01-themes' },
      { idx: 1, name: '02-tools' },
      { idx: 3, name: '03-shared-prefs' },
      { idx: 4, name: '04-extension-sync' },
    ];

    for (const theme of ['light', 'dark']) {
      await page.evaluate((mode) => {
        document.documentElement.setAttribute('data-sp-theme', mode);
      }, theme);
      for (const t of tabs) {
        const btn = page.locator('.sp-tab-btn').nth(t.idx);
        await btn.click();
        await page.waitForTimeout(220);
        const filePath = join(outDir, `${t.name}-${theme}-1280x800.png`);
        await page.screenshot({ path: filePath });
        console.log(`[screenshots] Saved ${filePath}`);
      }
    }
  } finally {
    await context.close();
  }
}

main().catch((err) => {
  console.error('[screenshots] FAILED:', err);
  process.exit(1);
});
