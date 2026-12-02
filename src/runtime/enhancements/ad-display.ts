/* ==========================================================================
   Ad-Block Toggle Coherence (Both Native NodeSeek & All 4 Theme SPAs)

   Fixes the issue where turning OFF "屏蔽原站横幅与推广广告位" (`adBlockEnabled: false`)
   showed nothing inside the 4 custom themes (because custom themes hide the
   original `#nsk-body` DOM where NodeSeek's `.promotation-item` banners live).

   - Native mode: toggles a clean `<style id="ns-ext-native-adblock-css">` rule.
   - Theme mode: when `adBlockEnabled === false`, extracts original sponsor
     banners from hidden native DOM and renders a neat, unobtrusive sponsor strip
     at the top of the feed (with a quick "屏蔽广告" button); when enabled, removes it.
   ========================================================================== */

const NATIVE_ADBLOCK_STYLE_ID = 'ns-ext-native-adblock-css';
const THEME_AD_STRIP_CLASS = 'ns-ext-sponsor-strip';

interface SponsorBanner {
  href: string;
  imgSrc: string;
  alt: string;
}

let cachedBanners: SponsorBanner[] | null = null;
let ssrFetchAttempted = false;

function extractBannersFromRoot(root: Document | Element): SponsorBanner[] {
  const found: SponsorBanner[] = [];
  const seenHref = new Set<string>();

  const candidates = root.querySelectorAll<HTMLAnchorElement>(
    'a.promotation-item[href], .promotation-item a[href], .promotation-panel a[href], .promotion-panel a[href], #nsk-right-panel-container a[href*="referrer=nodeseek"], #nsk-right-panel-container a[href*="utm_source=nodeseek"], #nsk-right-panel-container a[href*="utm-source=nodeseek"], .nsk-panel a[href*="referrer=nodeseek"], .nsk-panel a[href*="utm_source=nodeseek"]'
  );

  for (const a of candidates) {
    if (a.closest('[data-ns-theme-root]')) continue;
    const href = (a.getAttribute('href') || '').trim();
    if (!href || /^javascript:/i.test(href) || seenHref.has(href)) continue;
    const img = a.querySelector<HTMLImageElement>('img');
    const imgSrc = (img?.getAttribute('src') || img?.dataset?.src || '').trim();
    const alt = (
      img?.getAttribute('alt') ||
      a.getAttribute('title') ||
      a.textContent ||
      '社区赞助商'
    ).trim();
    if (!imgSrc && !alt) continue;
    seenHref.add(href);
    found.push({ href, imgSrc, alt });
  }

  return found;
}

function extractNativeSponsorBanners(onAsyncLoaded?: () => void): SponsorBanner[] {
  if (cachedBanners !== null && cachedBanners.length > 0) return cachedBanners;
  const fromDom = extractBannersFromRoot(document);
  if (fromDom.length > 0) {
    cachedBanners = fromDom;
    return fromDom;
  }

  if (!ssrFetchAttempted && onAsyncLoaded) {
    ssrFetchAttempted = true;
    void fetch('/', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => {
        if (!html) return;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const fromSsr = extractBannersFromRoot(doc);
        if (fromSsr.length > 0) {
          cachedBanners = fromSsr;
          onAsyncLoaded();
        }
      })
      .catch(() => {
        // ignore network errors
      });
  }
  return [];
}

function applyNativeAdBlockCss(enabled: boolean): void {
  let styleEl = document.getElementById(NATIVE_ADBLOCK_STYLE_ID) as HTMLStyleElement | null;
  if (!enabled) {
    styleEl?.remove();
    document.getElementById('ns-theme-adblock-css')?.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = NATIVE_ADBLOCK_STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = `
    .promotation-item,
    .promotation-panel,
    .promotion-panel,
    .nsk-panel:has(.promotation-item),
    a[href*="referrer=nodeseek"],
    a[href*="utm-source=nodeseek"],
    a[href*="utm_source=nodeseek"] {
      display: none !important;
    }
  `;
}

function findThemeFeedHost(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('#ns-apple-root .ns-feed-container') ||
    document.querySelector<HTMLElement>('#ns-board-root .wb-stream-scroll') ||
    document.querySelector<HTMLElement>('#ns-tg-root .tg-chat-rows') ||
    document.querySelector<HTMLElement>('#ns-claude-code-root .ns-claude-code-feed-list')
  );
}

export function applyAdDisplayControl(
  adBlockEnabled: boolean,
  onEnableAdBlock: () => void,
  onAsyncLoaded?: () => void
): void {
  const isThemeActive = Boolean(
    (window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__
  );

  // 1. Native mode: directly hide/show native ad slots
  if (!isThemeActive) {
    document.querySelectorAll(`.${THEME_AD_STRIP_CLASS}`).forEach((el) => el.remove());
    applyNativeAdBlockCss(adBlockEnabled);
    return;
  }

  // 2. Theme SPA mode
  if (adBlockEnabled) {
    document.querySelectorAll(`.${THEME_AD_STRIP_CLASS}`).forEach((el) => el.remove());
    return;
  }

  document.getElementById('ns-theme-adblock-css')?.remove();
  const banners = extractNativeSponsorBanners(onAsyncLoaded);
  if (banners.length === 0) return;

  const host = findThemeFeedHost();
  if (!host) return;
  if (host.querySelector(`:scope > .${THEME_AD_STRIP_CLASS}`)) return;

  const strip = document.createElement('div');
  strip.className = THEME_AD_STRIP_CLASS;

  const head = document.createElement('div');
  head.className = 'ns-ext-sponsor-head';
  const label = document.createElement('span');
  label.textContent = `原站赞助商推广（${banners.length}）`;
  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.className = 'ns-ext-mini-btn';
  hideBtn.textContent = '开启屏蔽';
  hideBtn.title = '重新开启「屏蔽原站横幅与推广广告位」';
  hideBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onEnableAdBlock();
  });
  head.appendChild(label);
  head.appendChild(hideBtn);

  const grid = document.createElement('div');
  grid.className = 'ns-ext-sponsor-grid';
  for (const b of banners.slice(0, 6)) {
    const a = document.createElement('a');
    a.className = 'ns-ext-sponsor-item';
    a.href = b.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    a.title = b.alt;
    if (b.imgSrc) {
      const img = document.createElement('img');
      img.src = b.imgSrc;
      img.alt = b.alt;
      img.loading = 'lazy';
      a.appendChild(img);
    } else {
      a.textContent = b.alt;
    }
    grid.appendChild(a);
  }

  strip.appendChild(head);
  strip.appendChild(grid);

  // For apple-ui, insert right after `.ns-feed-header`; for others, prepend cleanly
  const feedHeader = host.querySelector(':scope > .ns-feed-header');
  if (feedHeader) {
    feedHeader.insertAdjacentElement('afterend', strip);
  } else {
    host.prepend(strip);
  }
}
