#!/usr/bin/env node
/**
 * Brand Icons & Pure-White Gallery Store Screenshots Renderer
 *
 * Uses local Chrome/Edge `--headless=new` to:
 *   1. Rasterize `public/icons/logo.svg` into transparent 16/32/48/128 PNG icons
 *   2. Composite genuine live screenshots from `release/screenshots/_raw/`
 *      onto crisp, Apple-grade pure white (`#FFFFFF`) 1280x800 Chrome Web Store
 *      slides + 440x280 Small Promo Tile.
 *
 * Flags:
 *   --icons-only        Only regenerate `public/icons/icon-*.png`
 *   --screenshots-only  Only compose `release/screenshots/*.png`
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extRoot } from './discover-upstream.mjs';

const CHROME_CANDIDATES =
  process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ]
    : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge',
        ];

function findBrowserBin() {
  if (process.env.CHROME_BIN && existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  for (const p of CHROME_CANDIDATES) {
    if (existsSync(p)) return p;
  }
  throw new Error('[brand-assets] 未找到本机 Chrome / Edge 浏览器。');
}

function captureHtml(browserBin, tempDir, name, html, width, height, outPath, transparent = false) {
  const htmlPath = join(tempDir, `${name}.html`);
  writeFileSync(htmlPath, html, 'utf8');
  const url = pathToFileURL(htmlPath).href;

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=${width},${height}`,
    `--screenshot=${outPath}`,
    ...(transparent ? ['--default-background-color=00000000'] : []),
    url,
  ];

  execFileSync(browserBin, args, { stdio: 'ignore' });
}

function renderIcons(browserBin, tempDir) {
  const iconsDir = join(extRoot, 'public', 'icons');
  const svgPath = join(iconsDir, 'logo.svg');
  const svgRaw = readFileSync(svgPath, 'utf8');

  for (const size of [16, 32, 48, 128]) {
    const html = `<!doctype html>
<html>
<head><meta charset="utf-8">
<style>
  html, body { margin:0; padding:0; width:${size}px; height:${size}px; background:transparent !important; overflow:hidden; }
  svg { display:block; width:${size}px; height:${size}px; }
</style>
</head>
<body>${svgRaw}</body>
</html>`;
    const outPath = join(iconsDir, `icon-${size}.png`);
    captureHtml(browserBin, tempDir, `icon-${size}`, html, size, size, outPath, true);
    console.log(`[brand-assets] Rendered ${outPath}`);
  }
}

function loadRawDataUri(rawDir, fileName) {
  const abs = join(rawDir, fileName);
  if (!existsSync(abs)) {
    throw new Error(
      `[brand-assets] 缺少真实截图素材 ${abs}，请先运行 node scripts/capture-real-pages.mjs`
    );
  }
  return `data:image/png;base64,${readFileSync(abs).toString('base64')}`;
}

const WHITE_GALLERY_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1280px; height: 800px; overflow: hidden;
    background: #FFFFFF;
    color: #0F172A;
    font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative; width: 1280px; height: 800px; overflow: hidden;
    background: #FFFFFF;
    padding: 46px 56px 38px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .eyebrow {
    display: inline-flex; align-items: center; gap: 7px;
    font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    color: #1D4ED8;
    padding: 5px 12px; border-radius: 999px;
    background: #EFF6FF;
    border: 1px solid #DBEAFE;
    width: fit-content;
  }
  .headline {
    font-size: 38px; font-weight: 800; letter-spacing: -0.028em; line-height: 1.18;
    color: #0F172A;
  }
  .headline span { color: #2563EB; }
  .subhead {
    font-size: 15.5px; line-height: 1.62; color: #475569; font-weight: 450;
  }
  .shot-frame {
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 16px;
    overflow: hidden;
    box-shadow:
      0 22px 54px -16px rgba(15, 23, 42, 0.14),
      0 6px 18px -6px rgba(15, 23, 42, 0.07);
    display: flex; flex-direction: column;
  }
  .win-bar {
    height: 32px; padding: 0 14px;
    background: #F8FAFC;
    border-bottom: 1px solid #E2E8F0;
    display: flex; align-items: center; justify-content: space-between;
    flex-shrink: 0;
  }
  .win-dots { display: flex; gap: 6px; }
  .win-dot { width: 9px; height: 9px; border-radius: 50%; }
  .win-dot.r { background: #FF5F56; }
  .win-dot.y { background: #FFBD2E; }
  .win-dot.g { background: #27C93F; }
  .win-url {
    font-size: 11px; color: #64748B; font-weight: 500;
    background: #FFFFFF; border: 1px solid #E2E8F0;
    padding: 2px 14px; border-radius: 6px;
  }
  .shot-img {
    display: block; width: 100%; height: 100%; object-fit: cover; object-position: top left;
  }
  .shot-img-fit-w {
    display: block; width: 100%; height: auto;
  }
  .pill {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 6px 13px; border-radius: 999px;
    font-size: 12.5px; font-weight: 600;
    background: #F8FAFC; border: 1px solid #E2E8F0; color: #334155;
  }
  .pill .dot { width: 7px; height: 7px; border-radius: 50%; }
  .feature-card {
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 15px;
    padding: 18px 20px;
    display: flex; flex-direction: column; gap: 6px;
  }
  .feature-card h3 { font-size: 15.5px; font-weight: 700; color: #0F172A; }
  .feature-card p { font-size: 13px; color: #475569; line-height: 1.55; }
  .footer-bar {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 12px; color: #94A3B8; font-weight: 500;
    padding-top: 10px;
  }
`;

function wrapWhite(bodyHtml) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${WHITE_GALLERY_CSS}</style></head><body>${bodyHtml}</body></html>`;
}

function buildSlide01(logoSvg, img) {
  return wrapWhite(`
    <div class="canvas">
      <div style="display:grid;grid-template-columns:390px 1fr;gap:38px;align-items:center;flex:1;min-height:0;">
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div style="display:flex;align-items:center;gap:13px;">
            <div style="width:52px;height:52px;flex-shrink:0;">${logoSvg.replace('width="512" height="512"', 'width="52" height="52"')}</div>
            <div>
              <div style="font-size:18px;font-weight:800;color:#0F172A;letter-spacing:-0.01em;">NodeSeek Theme Suite</div>
              <div style="font-size:12.5px;color:#64748B;margin-top:2px;">Chrome · Edge · Firefox MV3</div>
            </div>
          </div>
          <div class="eyebrow">ALL-IN-ONE STUDIO · v0.2</div>
          <h1 class="headline">为 NodeSeek 打造的<br><span>精工主题与增强工作台</span></h1>
          <p class="subhead">集成 4 套旗舰社区主题与原版轻量增强模式。document_start 首帧零闪现，右侧 Side Panel 0ms 实时热同步。</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
            <span class="pill"><span class="dot" style="background:#2563EB;"></span>Zero-FOUC 零闪现</span>
            <span class="pill"><span class="dot" style="background:#10B981;"></span>4 套主题 + 原版增强</span>
            <span class="pill"><span class="dot" style="background:#F59E0B;"></span>关键词高亮 & 交易工具</span>
          </div>
        </div>

        <!-- Genuine Live Browser + Genuine Live Side Panel -->
        <div class="shot-frame" style="height:640px;">
          <div class="win-bar">
            <div class="win-dots"><span class="win-dot r"></span><span class="win-dot y"></span><span class="win-dot g"></span></div>
            <div class="win-url">https://www.nodeseek.com/</div>
            <div style="width:18px;height:18px;">${logoSvg.replace('width="512" height="512"', 'width="18" height="18"')}</div>
          </div>
          <div style="flex:1;display:grid;grid-template-columns:1fr 276px;min-height:0;background:#FFFFFF;">
            <div style="overflow:hidden;border-right:1px solid #E2E8F0;height:100%;">
              <img class="shot-img" style="object-position:15% top;" src="${img.appleFeed}" alt="Apple UI Live" />
            </div>
            <div style="overflow:hidden;height:100%;background:#F5F5F7;">
              <img class="shot-img-fit-w" src="${img.spThemes}" alt="Side Panel Themes" />
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>NodeSeek Theme Suite · 真实运行实景截图</span>
        <span>Zero-FOUC · Manifest V3 · Pure Local Privacy</span>
      </div>
    </div>
  `);
}

function buildSlide02(logoSvg, img) {
  const card = (title, desc, tag, src) => `
    <div class="shot-frame" style="height:100%;">
      <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:8px;">
          <strong style="font-size:13.5px;color:#0F172A;">${title}</strong>
          <span style="font-size:11.5px;color:#64748B;">${desc}</span>
        </div>
        <span style="font-size:11px;font-weight:650;color:#2563EB;background:#EFF6FF;border:1px solid #DBEAFE;padding:2px 8px;border-radius:999px;">${tag}</span>
      </div>
      <div style="flex:1;overflow:hidden;min-height:0;background:#FFFFFF;">
        <img class="shot-img" src="${src}" alt="${title}" />
      </div>
    </div>
  `;

  return wrapWhite(`
    <div class="canvas">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
        <div>
          <div class="eyebrow" style="margin-bottom:8px;">FOUR FLAGSHIP THEMES</div>
          <h1 class="headline" style="font-size:34px;">四套旗舰社区主题，<span>一键 0ms 无缝切换</span></h1>
        </div>
        <div style="width:46px;height:46px;">${logoSvg.replace('width="512" height="512"', 'width="46" height="46"')}</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:20px;flex:1;min-height:0;">
        ${card('Apple UI', '极简玻璃顶栏 · 抽屉阅读', '旗舰默认', img.appleFeed)}
        ${card('Modern Board', 'Linear 风格双栏极速工作台', '效率分屏', img.modernBoard)}
        ${card('Telegram Style', '经典涂鸦壁纸 · 气泡式讨论流', '即时通讯感', img.tg)}
        ${card('Claude Code', '暖白编辑风 · Artifact 测评侧栏', '沉浸阅读', img.claudeCode)}
      </div>

      <div class="footer-bar">
        <span>同时支持「原版 NodeSeek 轻量增强模式」，不换肤也能使用全部效率功能</span>
        <span>全部主题实景采集自 nodeseek.com</span>
      </div>
    </div>
  `);
}

function buildSlide03(logoSvg, img) {
  return wrapWhite(`
    <div class="canvas">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
        <div>
          <div class="eyebrow" style="margin-bottom:8px;">LIVE ENHANCEMENTS</div>
          <h1 class="headline" style="font-size:34px;">主页连体天数、<span>楼中快捷屏蔽与 5 色高亮</span></h1>
        </div>
        <div style="width:46px;height:46px;">${logoSvg.replace('width="512" height="512"', 'width="46" height="46"')}</div>
      </div>

      <div style="display:grid;grid-template-columns:346px 1fr 296px;gap:20px;flex:1;min-height:0;">
        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#0F172A;">
            用户主页 · 等级旁连体显示加入天数
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;">
            <img class="shot-img" style="object-position:right top;" src="${img.appleSpace}" alt="Profile Join Days" />
          </div>
        </div>

        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#0F172A;">
            帖子楼层 · 一键屏蔽用户、折叠回复与用户备注
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;background:#FFFFFF;">
            <img class="shot-img" style="object-position:28% top;" src="${img.applePost}" alt="Floor Quick Block" />
          </div>
        </div>

        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#2563EB;">
            侧边栏 · 关键词高亮规则
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;background:#F5F5F7;">
            <img class="shot-img-fit-w" src="${img.spShared}" alt="Side Panel Keyword Highlight" />
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>原生 CSS.highlights 零 DOM 侵入 · 右下角悬浮条支持一键「仅看高亮」与上下跳转</span>
        <span>全 4 套主题 + 原版通用</span>
      </div>
    </div>
  `);
}

function buildSlide04(logoSvg, img) {
  return wrapWhite(`
    <div class="canvas">
      <div style="display:grid;grid-template-columns:322px 322px 1fr;gap:24px;align-items:stretch;flex:1;min-height:0;">
        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#0F172A;">
            工具箱 · VPS 剩余价值计算器
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;background:#F5F5F7;">
            <img class="shot-img-fit-w" src="${img.spTools}" alt="VPS Calculator" />
          </div>
        </div>

        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#0F172A;">
            工具箱 · 监控雷达 & 快捷回复
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;background:#F5F5F7;">
            <img class="shot-img-fit-w" src="${img.spToolsRadar}" alt="Keyword Radar & Quick Reply" />
          </div>
        </div>

        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:16px;padding:6px 0;">
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div class="eyebrow">TRADE & PRODUCTIVITY</div>
              <div style="width:42px;height:42px;">${logoSvg.replace('width="512" height="512"', 'width="42" height="42"')}</div>
            </div>
            <h1 class="headline" style="font-size:34px;">交易区与社区<br><span>高效率工具全家桶</span></h1>
            <p class="subhead">打开侧边栏「工具」标签页，核算残值、盯守新帖、键盘流快捷回复一步到位。</p>
          </div>

          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="feature-card">
              <h3>正向 / 反算剩余价值 + 实时汇率</h3>
              <p>支持 6 种币种与计费周期，可已知报价反算溢价率与日均成本，一键复制格式化 Markdown 交易说明。</p>
            </div>
            <div class="feature-card">
              <h3>关键词监控雷达（桌面通知）</h3>
              <p>可选后台低频监测官方 RSS 新帖，支持限定版块与排除词（如排除「已出|已收」），命中直达帖子。</p>
            </div>
            <div class="feature-card">
              <h3>快捷短语条 + /斜杠 秒展开</h3>
              <p>回复与私信框支持一键插入常用短语，或键入 <strong>/fm + 空格/Tab</strong> 瞬间展开为完整回复。</p>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>同步内置：私信联系人置顶与备注搜索 · 划词右键快捷菜单 · 低龄新号交易预警</span>
        <span>Side Panel Studio</span>
      </div>
    </div>
  `);
}

function buildSlide05(logoSvg, img) {
  return wrapWhite(`
    <div class="canvas">
      <div style="display:grid;grid-template-columns:356px 1fr;gap:38px;align-items:stretch;flex:1;min-height:0;">
        <div class="shot-frame">
          <div style="padding:10px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0;font-size:12.5px;font-weight:700;color:#0F172A;">
            扩展与备份 · 云同步 / WebDAV / 原版增强
          </div>
          <div style="flex:1;overflow:hidden;min-height:0;background:#F5F5F7;">
            <img class="shot-img-fit-w" src="${img.spExtension}" alt="Extension Sync & Backup" />
          </div>
        </div>

        <div style="display:flex;flex-direction:column;justify-content:center;gap:26px;padding:6px 0;">
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div class="eyebrow">CLOUD SYNC · PRIVACY FIRST</div>
              <div style="width:46px;height:46px;">${logoSvg.replace('width="512" height="512"', 'width="46" height="46"')}</div>
            </div>
            <h1 class="headline" style="font-size:36px;">跨设备无缝同步，<br><span>零数据收集的隐私架构</span></h1>
            <p class="subhead">坚持纯本地优先与最小权限设计。所有云同步与 WebDAV 备份均由用户自主启用，零开发者服务器、零第三方埋点。</p>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="feature-card">
              <h3>Chrome 账号跨设备同步</h3>
              <p>核心偏好、过滤词、高亮规则、用户备注与私信置顶分键同步，支持「智能合并」去重不丢数据。</p>
            </div>
            <div class="feature-card">
              <h3>WebDAV 定时自动快照</h3>
              <p>兼容坚果云 / Alist / Nextcloud，按需动态授权单域名，支持定时备份与按日快照自动轮转清理。</p>
            </div>
            <div class="feature-card">
              <h3>原版 NodeSeek 轻量增强</h3>
              <p>关闭主题主开关后自动切换 64 kB 独立增强包，不改原站样式仍可使用高亮、备注、屏蔽与置顶。</p>
            </div>
            <div class="feature-card">
              <h3>安全隔离 · 全平台开源</h3>
              <p>登录、注册与安全验证页强制零注入；一套代码覆盖 Chrome、Edge 与 Firefox，MIT 协议开源。</p>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>NodeSeek Theme Suite v0.2.0 · MIT Open Source</span>
        <span>Zero Telemetry · Minimal Permissions · Chrome / Edge / Firefox</span>
      </div>
    </div>
  `);
}

function buildPromoTile440x280(logoSvg) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 440px; height: 280px; overflow: hidden;
    background: #FFFFFF; color: #0F172A;
    font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif;
  }
  .tile {
    width: 440px; height: 280px; padding: 28px 30px;
    background: #FFFFFF;
    border: 1px solid #F1F5F9;
    display: flex; flex-direction: column; justify-content: space-between;
  }
</style>
</head>
<body>
  <div class="tile">
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <div style="width:68px;height:68px;">${logoSvg.replace('width="512" height="512"', 'width="68" height="68"')}</div>
      <div style="display:flex;gap:6px;padding:6px 11px;border-radius:999px;background:#F8FAFC;border:1px solid #E2E8F0;">
        <span style="width:10px;height:10px;border-radius:50%;background:#2563EB;"></span>
        <span style="width:10px;height:10px;border-radius:50%;background:#38BDF8;"></span>
        <span style="width:10px;height:10px;border-radius:50%;background:#F97316;"></span>
        <span style="width:10px;height:10px;border-radius:50%;background:#10B981;"></span>
      </div>
    </div>
    <div>
      <div style="font-size:24px;font-weight:800;letter-spacing:-0.025em;color:#0F172A;">NodeSeek Theme Suite</div>
      <div style="font-size:13px;color:#475569;margin-top:6px;">四套零闪现主题 · 关键词高亮 · 社区交易工作台</div>
    </div>
    <div style="display:flex;gap:8px;font-size:11.5px;color:#2563EB;font-weight:650;">
      <span>Zero-FOUC</span>
      <span style="color:#CBD5E1;">·</span>
      <span>Side Panel Studio</span>
      <span style="color:#CBD5E1;">·</span>
      <span>MV3</span>
    </div>
  </div>
</body>
</html>`;
}

function renderScreenshots(browserBin, tempDir) {
  const logoSvg = readFileSync(join(extRoot, 'public', 'icons', 'logo.svg'), 'utf8');
  const outDir = join(extRoot, 'release', 'screenshots');
  const rawDir = join(outDir, '_raw');
  mkdirSync(outDir, { recursive: true });

  const img = {
    appleFeed: loadRawDataUri(rawDir, 'live-apple-feed.png'),
    applePost: loadRawDataUri(rawDir, 'live-apple-post.png'),
    appleSpace: loadRawDataUri(rawDir, 'live-apple-space.png'),
    modernBoard: loadRawDataUri(rawDir, 'live-modern-board.png'),
    tg: loadRawDataUri(rawDir, 'live-tg.png'),
    claudeCode: loadRawDataUri(rawDir, 'live-claude-code.png'),
    spThemes: loadRawDataUri(rawDir, 'sp-themes.png'),
    spTools: loadRawDataUri(rawDir, 'sp-tools.png'),
    spToolsRadar: loadRawDataUri(rawDir, 'sp-tools-radar.png'),
    spShared: loadRawDataUri(rawDir, 'sp-shared.png'),
    spExtension: loadRawDataUri(rawDir, 'sp-extension.png'),
  };

  const slides = [
    { name: '01-hero-themes-1280x800.png', w: 1280, h: 800, html: buildSlide01(logoSvg, img) },
    { name: '02-four-themes-gallery-1280x800.png', w: 1280, h: 800, html: buildSlide02(logoSvg, img) },
    { name: '03-floor-profile-enhancements-1280x800.png', w: 1280, h: 800, html: buildSlide03(logoSvg, img) },
    { name: '04-tools-calculator-radar-1280x800.png', w: 1280, h: 800, html: buildSlide04(logoSvg, img) },
    { name: '05-sync-privacy-1280x800.png', w: 1280, h: 800, html: buildSlide05(logoSvg, img) },
    { name: 'promo-small-440x280.png', w: 440, h: 280, html: buildPromoTile440x280(logoSvg) },
  ];

  // Clean up any legacy dark-mode screenshot names so folder stays tidy
  for (const legacy of [
    '02-community-enhancements-1280x800.png',
    '03-trade-tools-1280x800.png',
    '04-dm-and-native-1280x800.png',
  ]) {
    rmSync(join(outDir, legacy), { force: true });
  }

  for (const s of slides) {
    const outPath = join(outDir, s.name);
    captureHtml(browserBin, tempDir, s.name.replace('.png', ''), s.html, s.w, s.h, outPath, false);
    console.log(`[brand-assets] Rendered ${outPath}`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const iconsOnly = args.includes('--icons-only');
  const screenshotsOnly = args.includes('--screenshots-only');

  const browserBin = findBrowserBin();
  const tempDir = mkdtempSync(join(tmpdir(), 'ns-ext-brand-'));

  try {
    if (!screenshotsOnly) renderIcons(browserBin, tempDir);
    if (!iconsOnly) renderScreenshots(browserBin, tempDir);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

main();
