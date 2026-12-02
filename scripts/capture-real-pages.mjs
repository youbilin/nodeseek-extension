#!/usr/bin/env node
/**
 * Real Browser CDP Screenshot Harvester for NodeSeek Theme Suite.
 *
 * Launches Chrome with `--load-extension=dist` and `--remote-debugging-port`,
 * seeds realistic demo preferences in `chrome.storage.local`, then captures
 * genuine 2x Retina screenshots of:
 *   1. Real Extension Side Panel tabs (light mode): Themes, Tools, Settings, Extension
 *   2. Real live `https://www.nodeseek.com/` rendered by our extension themes
 *      (`apple-ui`, `modern-board`, `tg`, `claude-code`) with live enhancements
 *      (keyword highlights, floating navigator, floor block, profile join days)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extRoot } from './discover-upstream.mjs';

const CHROME_BIN =
  process.env.CHROME_BIN ||
  [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].find((p) => existsSync(p));

const distDir = join(extRoot, 'dist');
const rawDir = join(extRoot, 'release', 'screenshots', '_raw');
const CDP_PORT = 9233;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForCdp(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for Chrome CDP on port ${port}`);
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 0;
    const pending = new Map();

    const client = {
      send(method, params = {}) {
        const id = ++nextId;
        ws.send(JSON.stringify({ id, method, params }));
        return new Promise((res, rej) => pending.set(id, { res, rej }));
      },
      async evalIn(expression) {
        const result = await client.send('Runtime.evaluate', {
          expression,
          awaitPromise: true,
          returnByValue: true,
        });
        if (result.exceptionDetails) {
          throw new Error(
            result.exceptionDetails.exception?.description || result.exceptionDetails.text
          );
        }
        return result.result?.value;
      },
      async screenshot(outPath, viewport) {
        if (viewport) {
          await client.send('Emulation.setDeviceMetricsOverride', {
            width: viewport.width,
            height: viewport.height,
            deviceScaleFactor: viewport.dpr ?? 2,
            mobile: false,
          });
          await sleep(250);
        }
        const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(outPath, Buffer.from(data, 'base64'));
        console.log(`[real-capture] Saved ${outPath}`);
      },
      close: () => ws.close(),
    };

    ws.addEventListener('open', () => resolve(client));
    ws.addEventListener('error', (e) => reject(e));
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  });
}

async function createTarget(port, url) {
  const res = await fetch(
    `http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,
    { method: 'PUT' }
  );
  if (!res.ok) throw new Error(`Failed to open tab ${url}: HTTP ${res.status}`);
  return await res.json();
}

async function main() {
  if (!CHROME_BIN) throw new Error('No Chrome/Edge binary found');
  if (!existsSync(join(distDir, 'manifest.json'))) {
    throw new Error('dist/manifest.json missing — run npm run build first');
  }

  mkdirSync(rawDir, { recursive: true });
  const profileDir = mkdtempSync(join(tmpdir(), 'ns-ext-cdp-profile-'));

  console.log(`[real-capture] Launching Chrome with extension: ${distDir}`);
  const chrome = spawn(
    CHROME_BIN,
    [
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${CDP_PORT}`,
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1440,920',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    await waitForCdp(CDP_PORT);

    // Wait for OUR extension service worker (`background.js` with sidepanel/index.html)
    let extId = null;
    let swTarget = null;
    for (let i = 0; i < 30; i++) {
      const targets = await waitForCdp(CDP_PORT);
      const sws = targets.filter(
        (t) => t.url && t.url.startsWith('chrome-extension://') && t.url.endsWith('/background.js')
      );
      for (const cand of sws) {
        try {
          const probe = await connectCdp(cand.webSocketDebuggerUrl);
          await probe.send('Runtime.enable');
          const name = await probe.evalIn(
            `typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().short_name || chrome.runtime.getManifest().name : ''`
          );
          probe.close();
          if (name && name.includes('NodeSeek')) {
            swTarget = cand;
            extId = new URL(cand.url).host;
            break;
          }
        } catch {
          // skip built-in extensions
        }
      }
      if (extId) break;
      await sleep(300);
    }
    if (!extId || !swTarget) throw new Error('Could not resolve extension ID from Service Worker');
    console.log(`[real-capture] Extension active: ${extId}`);

    // Connect to Service Worker to seed demo storage cleanly
    const swClient = await connectCdp(swTarget.webSocketDebuggerUrl);
    await swClient.send('Runtime.enable');

    // 1. Open Side Panel in a dedicated tab
    const spUrl = `chrome-extension://${extId}/sidepanel/index.html`;
    const spTarget = await createTarget(CDP_PORT, spUrl);
    const spClient = await connectCdp(spTarget.webSocketDebuggerUrl);
    await spClient.send('Page.enable');
    await spClient.send('Runtime.enable');
    await spClient.send('Page.navigate', { url: spUrl });
    await sleep(1500);
    console.log('[real-capture] SidePanel URL:', await spClient.evalIn('location.href'));

    await swClient.evalIn(`(async () => {
      await chrome.storage.local.set({
        ns_ext_onboarding_v1: { dismissed: true },
        ns_ext_whats_new_v1: { dismissed: true },
        ns_ext_settings_v1: {
          enabled: true,
          activeThemeId: 'apple-ui',
          colorMode: 'light',
          syncSharedData: true,
          badgePollingEnabled: false,
          badgePollMinutes: 5,
          nativeEnhancementsEnabled: true,
          cloudSyncEnabled: true
        },
        ns_ext_shared_profile_v1: {
          theme: 'light',
          adBlockEnabled: true,
          hidePromotionInAll: false,
          hideSoldPosts: false,
          hideReadPosts: false,
          showSignatures: false,
          autoFoldLongCode: true,
          extendedLevelEnabled: true,
          autoCheckinEnabled: true,
          autoCheckinMode: 'random',
          defaultMdExportMode: 'op-replies',
          lowMemoryMode: false,
          reportRenderSize: 'auto',
          keywordFilters: [
            { id: 'f1', pattern: '推广广告', target: 'title', isRegex: false, enabled: true }
          ],
          blockedUsersLocal: ['SpammerDemo'],
          nodeImageApiKey: '',
          nodeImageAutoFetchKey: true,
          nodeImageFormat: 'markdown',
          pollUnreadSeconds: 90,
          enabledThemeStickerGroups: ['lulu18']
        },
        ns_ext_enhancements_v1: {
          showProfileJoinDays: true,
          newAccountWarnEnabled: true,
          newAccountWarnDays: 30,
          keywordHighlightsEnabled: true,
          keywordHighlightNavEnabled: true,
          keywordHighlights: [
            { id: 'hl1', pattern: 'VPS', target: 'both', color: 'amber', isRegex: false, enabled: true },
            { id: 'hl2', pattern: 'CN2|GIA|DMIT|瓦工|HK|日本', target: 'both', color: 'sky', isRegex: true, enabled: true },
            { id: 'hl3', pattern: '抽奖|免费|出', target: 'title', color: 'rose', isRegex: true, enabled: true }
          ],
          floorQuickBlockEnabled: true,
          dmPinEnabled: true,
          dmSearchEnabled: true,
          pinnedDmUsers: [
            { uid: 1001, name: 'CloudArchitect', pinnedAt: Date.now() },
            { uid: 2048, name: 'VPSDealer', pinnedAt: Date.now() - 1000 }
          ],
          userNotesEnabled: true,
          userNotes: [
            { uid: 1001, name: 'CloudArchitect', note: '靠谱出鸡', tone: 'good', updatedAt: Date.now() },
            { uid: 2048, name: 'NetBenchLab', note: '技术大佬', tone: 'info', updatedAt: Date.now() },
            { uid: 3099, name: 'QuickTrader', note: '谨慎交易', tone: 'warn', updatedAt: Date.now() }
          ],
          quickReplyEnabled: true,
          quickReplySnippets: [
            { id: 'qr_1', label: '分母', shortcut: 'fm', content: '来当分母，祝楼主好运！' },
            { id: 'qr_2', label: '帮顶', shortcut: 'bd', content: '好鸡帮顶，祝早出！' },
            { id: 'qr_3', label: '已 PM', shortcut: 'pm', content: '已私信，请查收。' },
            { id: 'qr_4', label: '绑定', shortcut: 'bind', content: '绑定，路过看看。' }
          ],
          keywordRadarEnabled: true,
          keywordRadarMinutes: 5,
          keywordWatchlist: [
            { id: 'w1', pattern: 'DMIT', category: 'trade', excludePattern: '已出|已收', isRegex: false, enabled: true },
            { id: 'w2', pattern: '抽奖', category: 'lottery', isRegex: false, enabled: true }
          ]
        },
        ns_ext_radar_hits_v1: [
          { postId: 1092412, title: '出 DMIT LAX Pro Wee 传家宝明盘', url: 'https://www.nodeseek.com/post-1092412-1', category: 'trade', matchedRule: 'DMIT', foundAt: Date.now() - 120000 },
          { postId: 1092398, title: '【福利抽奖】送 3 台年付小鸡欢迎分母', url: 'https://www.nodeseek.com/post-1092398-1', category: 'lottery', matchedRule: '抽奖', foundAt: Date.now() - 480000 }
        ]
      });
      return true;
    })()`);

    // Ensure dynamic content scripts are registered for apple-ui via SidePanel UI or SW
    await spClient.send('Page.reload');
    await sleep(1200);
    await spClient.evalIn(`(() => {
      const firstCard = document.querySelector('.sp-theme-main');
      if (firstCard) firstCard.click();
    })()`);
    await sleep(800);

    // 2. Open live NodeSeek tab to capture real themes!
    const nsTarget = await createTarget(CDP_PORT, 'https://www.nodeseek.com/');
    const nsClient = await connectCdp(nsTarget.webSocketDebuggerUrl);
    await nsClient.send('Page.enable');
    await nsClient.send('Runtime.enable');

    const waitForSelector = async (client, selector, maxMs = 15000) => {
      const start = Date.now();
      while (Date.now() - start < maxMs) {
        try {
          const count = await client.evalIn(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
          if (count > 0) return count;
        } catch {
          // navigating
        }
        await sleep(500);
      }
      return 0;
    };

    let rows = await waitForSelector(nsClient, '.ns-post-row', 10000);
    if (rows === 0) {
      // Reload once in case theme script registered right after first document load
      await nsClient.send('Page.reload', { ignoreCache: true });
      rows = await waitForSelector(nsClient, '.ns-post-row', 14000);
    }

    await sleep(1500);
    const nsInfo = await nsClient.evalIn(`({
      url: location.href,
      title: document.title,
      hasApple: !!document.querySelector('.ns-post-row'),
      rows: document.querySelectorAll('.ns-post-row').length,
      hlRows: document.querySelectorAll('[data-ns-ext-hl-row]').length,
      hasHlDock: !!document.querySelector('.ns-ext-hl-dock')
    })`);
    console.log('[real-capture] Live NodeSeek status:', JSON.stringify(nsInfo));

    if (nsInfo.rows > 0) {
      // Capture real Apple UI Feed (light mode, 1180x760 @2x)
      await nsClient.screenshot(join(rawDir, 'live-apple-feed.png'), {
        width: 1180,
        height: 760,
        dpr: 2,
      });

      // Pick a non-pinned post that actually has replies so floors & quick-block buttons shine
      const openedPost = await nsClient.evalIn(`(() => {
        const rows = Array.from(document.querySelectorAll('.ns-post-row'));
        const pick =
          rows.find((r) => {
            if (/置顶/.test(r.textContent || '')) return false;
            const numEl = r.querySelector('.ns-reply-pill, .ns-post-right');
            const m = /(\\d+)/.exec(numEl?.textContent || '');
            return m && parseInt(m[1], 10) >= 6;
          }) || rows[1] || rows[0];
        if (!pick) return false;
        pick.click();
        return true;
      })()`);
      if (openedPost) {
        await waitForSelector(nsClient, '.ns-comment-item', 10000);
        await sleep(1600);
        await nsClient.evalIn(`(() => {
          const scroller = document.querySelector('.ns-sheet-panel .ns-sheet-scroll');
          if (scroller) scroller.scrollTop = Math.min(360, scroller.scrollHeight);
        })()`);
        await sleep(800);
        await nsClient.screenshot(join(rawDir, 'live-apple-post.png'), {
          width: 1180,
          height: 760,
          dpr: 2,
        });

        // Click an author avatar to open real SpaceSheet showing Lv | XXX天 joined pill!
        const openedSpace = await nsClient.evalIn(`(() => {
          const av = document.querySelector('.ns-comment-item .ns-author-line, .ns-sheet-panel .ns-author-line');
          if (!av) return false;
          av.click();
          return true;
        })()`);
        if (openedSpace) {
          await waitForSelector(nsClient, '.ns-ext-join-days-pill', 8000);
          await sleep(1200);
          await nsClient.screenshot(join(rawDir, 'live-apple-space.png'), {
            width: 1180,
            height: 760,
            dpr: 2,
          });
        }
      }

      // Helper to switch theme by clicking real Side Panel theme card
      const switchThemeByIdx = async (idx) => {
        await spClient.evalIn(`(() => {
          const btns = document.querySelectorAll('.sp-tab-btn');
          if (btns[0]) btns[0].click();
        })()`);
        await sleep(250);
        await spClient.evalIn(`(() => {
          const cards = document.querySelectorAll('.sp-theme-main');
          if (cards[${idx}]) cards[${idx}].click();
        })()`);
        await sleep(1200);
      };

      // Modern Board (idx 2)
      await switchThemeByIdx(2);
      await nsClient.send('Page.navigate', { url: 'https://www.nodeseek.com/' });
      await waitForSelector(nsClient, '.wb-thread-row', 14000);
      await sleep(1500);
      await nsClient.screenshot(join(rawDir, 'live-modern-board.png'), {
        width: 1180,
        height: 760,
        dpr: 2,
      });

      // Telegram Style (idx 3)
      await switchThemeByIdx(3);
      await nsClient.send('Page.navigate', { url: 'https://www.nodeseek.com/' });
      await waitForSelector(nsClient, '.tg-chat-row', 14000);
      await sleep(1500);
      await nsClient.screenshot(join(rawDir, 'live-tg.png'), {
        width: 1180,
        height: 760,
        dpr: 2,
      });

      // Claude Code (idx 1)
      await switchThemeByIdx(1);
      await nsClient.send('Page.navigate', { url: 'https://www.nodeseek.com/' });
      await waitForSelector(nsClient, '.ns-claude-code-feed-row', 14000);
      await sleep(1500);
      await nsClient.screenshot(join(rawDir, 'live-claude-code.png'), {
        width: 1180,
        height: 760,
        dpr: 2,
      });

      // Switch back to Apple UI for clean Side Panel "active" indicator
      await switchThemeByIdx(0);
      await nsClient.send('Page.navigate', { url: 'https://www.nodeseek.com/' });
      await waitForSelector(nsClient, '.ns-post-row', 10000);
    }

    // 3. Reload Side Panel and capture all real Side Panel tabs in crisp light mode (390x740 @2x)
    await spClient.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 740,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await spClient.send('Page.reload');
    await sleep(1400);

    const spTabs = [
      { idx: 0, file: 'sp-themes.png' },
      { idx: 1, file: 'sp-tools.png' },
      { idx: 3, file: 'sp-shared.png' },
      { idx: 4, file: 'sp-extension.png' },
    ];

    for (const tab of spTabs) {
      await spClient.evalIn(`(() => {
        const btns = document.querySelectorAll('.sp-tab-btn');
        const target = btns[${tab.idx}];
        if (target) {
          target.click();
          target.blur();
        }
        window.scrollTo(0, 0);
      })()`);
      await sleep(900);
      await spClient.screenshot(join(rawDir, tab.file));
    }

    // Scroll Tools tab down to capture Keyword Radar + Quick Reply
    await spClient.evalIn(`(() => {
      const btns = document.querySelectorAll('.sp-tab-btn');
      if (btns[1]) { btns[1].click(); btns[1].blur(); }
    })()`);
    await sleep(600);
    await spClient.evalIn(`window.scrollTo(0, 440)`);
    await sleep(450);
    await spClient.screenshot(join(rawDir, 'sp-tools-radar.png'));

    swClient.close();
    spClient.close();
    nsClient.close();
  } finally {
    try {
      chrome.kill();
    } catch {
      // ignore
    }
    await sleep(600);
    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // ignore locked profile files on Windows
    }
  }
}

main().catch((err) => {
  console.error('[real-capture] FAILED:', err);
  process.exit(1);
});
