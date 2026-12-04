/* ==========================================================================
   Full Native NodeSeek Feature Suite (When Theme Master Switch is OFF)

   Ensures users browsing native NodeSeek with enhancements enabled get ALL
   configured Shared Preferences — not just keyword highlights:
     - Keyword & regex post list filtering (`keywordFilters`)
     - Local blocked user post list filtering (`blockedUsersLocal`)
     - Hide promotion category posts on home feed (`hidePromotionInAll`)
     - Hide sold / closed trade posts (`hideSoldPosts`)
     - Read post tracking & hide read posts (`hideReadPosts`)
     - Show/hide floor signatures (`showSignatures`)
     - Auto-fold long code blocks (`autoFoldLongCode`)
     - Automatic daily check-in UTC+8 (`autoCheckinEnabled` / `autoCheckinMode`)
     - One-click toolbar/floating pill to restore 100% pure native NodeSeek UI
       (or re-enable themes)
   ========================================================================== */

import { isBlockedUserName } from '../../shared/ext-enhancements';
import { showExtToast } from './toast';

export interface NativeSharedPrefsSnapshot {
  adBlockEnabled: boolean;
  hidePromotionInAll: boolean;
  hideSoldPosts: boolean;
  hideReadPosts: boolean;
  showSignatures: boolean;
  autoFoldLongCode: boolean;
  autoCheckinEnabled: boolean;
  autoCheckinMode: 'random' | 'fixed';
  defaultMdExportMode: 'op' | 'op-replies' | 'all';
  nodeImageApiKey: string;
  nodeImageAutoFetchKey: boolean;
  nodeImageFormat: 'markdown' | 'direct';
  enabledThemeStickerGroups: string[];
  keywordFilters: Array<{
    id: string;
    pattern: string;
    isRegex?: boolean;
    target: 'title' | 'author' | 'both';
    enabled: boolean;
  }>;
  blockedUsersLocal: string[];
}

const SOLD_PATTERN =
  /(?:^|[\s[【(（])(?:已出|已售|已收|已满|满了|已结|结束|已交易|出完了?|收到了?|出掉)(?:[\s\]】)）]|$)/i;

const FILTER_HIDDEN_ATTR = 'data-ns-ext-native-hidden';
const FILTER_BANNER_CLASS = 'ns-ext-native-filter-banner';
const RESTORE_BAR_CLASS = 'ns-ext-native-restore-bar';
const POST_TOOLS_CLASS = 'ns-ext-native-post-tools';
const ONLY_OP_HIDDEN_ATTR = 'data-ns-ext-only-op-hidden';
const CODE_FOLD_ATTR = 'data-ns-ext-code-folded';
const SIG_HIDE_STYLE_ID = 'ns-ext-native-sig-css';
const SHARED_READ_MAP_KEY = 'ns_ext_shared_read_map_v1';
const SHARED_CHECKIN_KEY = 'ns_ext_shared_checkin_date_v1';

let tempShowFiltered = false;
let onlyOpActive = false;
let readPostIdsCache = new Set<number>();
let readMapLoaded = false;
let checkinAttempted = false;

function getBeijingDateStr(): string {
  const now = new Date();
  const utc8 = new Date(now.getTime() + 8 * 3_600_000);
  return utc8.toISOString().slice(0, 10);
}

function hydrateReadMapAndRecordCurrentPost(): void {
  if (readMapLoaded) return;
  readMapLoaded = true;
  try {
    chrome.storage.local.get(SHARED_READ_MAP_KEY, (res) => {
      const map =
        res?.[SHARED_READ_MAP_KEY] && typeof res[SHARED_READ_MAP_KEY] === 'object'
          ? (res[SHARED_READ_MAP_KEY] as Record<string, unknown>)
          : {};
      readPostIdsCache = new Set(Object.keys(map).map((k) => Number(k)).filter((n) => n > 0));

      // If currently viewing a post, record it as read
      const m = /^\/post-(\d+)-/.exec(location.pathname);
      if (m) {
        const pid = parseInt(m[1], 10);
        if (Number.isFinite(pid) && pid > 0) {
          readPostIdsCache.add(pid);
          const nextMap = { ...map, [String(pid)]: { comments: 0, at: Date.now() } };
          void chrome.storage.local.set({ [SHARED_READ_MAP_KEY]: nextMap });
        }
      }
    });
  } catch {
    // ignore
  }
}

function maybeRunNativeAutoCheckin(prefs: NativeSharedPrefsSnapshot): void {
  if (!prefs.autoCheckinEnabled || checkinAttempted) return;
  // Detect logged-in state on native NodeSeek (absence of signIn link or presence of profile/notification link)
  const loggedIn =
    Boolean(document.querySelector('a[href^="/notification"], .user-head a[href^="/space/"], a[href="/setting"]')) &&
    !document.querySelector('#nsk-head a[href="/signIn.html"]');
  if (!loggedIn) return;

  checkinAttempted = true;
  const today = getBeijingDateStr();

  try {
    chrome.storage.local.get(SHARED_CHECKIN_KEY, async (res) => {
      if (res?.[SHARED_CHECKIN_KEY] === today) return;
      try {
        const random = prefs.autoCheckinMode !== 'fixed';
        const resp = await fetch(`/api/attendance?random=${random ? 'true' : 'false'}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        });
        let body: { success?: boolean; message?: string; gain?: number } | null = null;
        try {
          body = (await resp.json()) as { success?: boolean; message?: string; gain?: number };
        } catch {
          body = null;
        }
        const msg = body?.message || '';
        const already = /已.*签|重复|completed|already/i.test(msg);
        if (body?.success || already) {
          await chrome.storage.local.set({ [SHARED_CHECKIN_KEY]: today });
          if (body?.success) {
            showExtToast({
              text: body.gain ? `自动签到成功，获得 +${body.gain} 鸡腿` : '每日自动签到成功',
            });
          }
        }
      } catch {
        // ignore network errors
      }
    });
  } catch {
    // ignore
  }
}

function matchesKeywordFilter(
  title: string,
  author: string,
  filters: NativeSharedPrefsSnapshot['keywordFilters']
): boolean {
  for (const rule of filters) {
    if (!rule.enabled) continue;
    const pat = rule.pattern.trim();
    if (!pat) continue;
    const hay =
      rule.target === 'title' ? title : rule.target === 'author' ? author : `${title}\n${author}`;
    if (rule.isRegex) {
      try {
        if (new RegExp(pat, 'i').test(hay)) return true;
      } catch {
        // ignore invalid regex
      }
    } else if (hay.toLowerCase().includes(pat.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function applyNativeFeedFilters(prefs: NativeSharedPrefsSnapshot, onRerender: () => void): void {
  const listEl = document.querySelector<HTMLElement>('ul.post-list');
  if (!listEl) return;

  const isHomeAll =
    location.pathname === '/' ||
    location.pathname.startsWith('/page-') ||
    location.pathname === '/categories/all';

  let hiddenCount = 0;
  const rows = listEl.querySelectorAll<HTMLElement>(':scope > li.post-list-item');

  for (const row of rows) {
    const titleEl = row.querySelector<HTMLAnchorElement>('.post-title a');
    const title = (titleEl?.textContent || '').trim();
    const href = titleEl?.getAttribute('href') || '';
    const pidMatch = /\/post-(\d+)-/.exec(href);
    const postId = pidMatch ? parseInt(pidMatch[1], 10) : 0;

    const author = (row.querySelector('.info-author a')?.textContent || '').trim();
    const catLink = row.querySelector<HTMLAnchorElement>('.post-category, a[href^="/categories/"]');
    const catHref = catLink?.getAttribute('href') || '';
    const catText = (catLink?.textContent || '').trim();
    const isPinned = Boolean(row.querySelector('.pined, [title*="置顶"]'));

    let shouldHide = false;
    if (!tempShowFiltered) {
      if (author && isBlockedUserName(prefs.blockedUsersLocal, author)) {
        shouldHide = true;
      } else if (
        prefs.adBlockEnabled &&
        prefs.hidePromotionInAll &&
        isHomeAll &&
        (catHref.includes('/categories/promotion') || catText === '推广')
      ) {
        shouldHide = true;
      } else if (prefs.hideSoldPosts && !location.pathname.includes('/lottery') && SOLD_PATTERN.test(title)) {
        shouldHide = true;
      } else if (matchesKeywordFilter(title, author, prefs.keywordFilters)) {
        shouldHide = true;
      } else if (prefs.hideReadPosts && !isPinned && postId > 0 && readPostIdsCache.has(postId)) {
        shouldHide = true;
      }
    }

    if (shouldHide) {
      hiddenCount += 1;
      if (row.getAttribute(FILTER_HIDDEN_ATTR) !== '1') {
        row.setAttribute(FILTER_HIDDEN_ATTR, '1');
      }
    } else if (row.hasAttribute(FILTER_HIDDEN_ATTR)) {
      row.removeAttribute(FILTER_HIDDEN_ATTR);
    }
  }

  let banner = document.querySelector<HTMLDivElement>(`.${FILTER_BANNER_CLASS}`);
  if (hiddenCount === 0 && !tempShowFiltered) {
    banner?.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement('div');
    banner.className = FILTER_BANNER_CLASS;
    listEl.insertAdjacentElement('beforebegin', banner);
  }
  banner.innerHTML = '';
  const txt = document.createElement('span');
  txt.textContent = tempShowFiltered
    ? '当前已临时显示被过滤的帖子'
    : `NodeSeek 增强已按共同设置隐藏 ${hiddenCount} 条帖子`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ns-ext-mini-btn';
  btn.textContent = tempShowFiltered ? '恢复过滤' : '临时显示';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    tempShowFiltered = !tempShowFiltered;
    onRerender();
  });
  banner.appendChild(txt);
  banner.appendChild(btn);
}

function applyNativeSignatureToggle(showSignatures: boolean): void {
  let styleEl = document.getElementById(SIG_HIDE_STYLE_ID) as HTMLStyleElement | null;
  if (showSignatures) {
    styleEl?.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = SIG_HIDE_STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = `.signature, .nsk-content-signature { display: none !important; }`;
}

function applyNativeCodeFold(autoFold: boolean): void {
  const pres = document.querySelectorAll<HTMLElement>('.post-content pre');
  for (const pre of pres) {
    if (!autoFold) {
      pre.removeAttribute(CODE_FOLD_ATTR);
      pre.nextElementSibling?.classList.contains('ns-ext-code-toggle') &&
        pre.nextElementSibling.remove();
      continue;
    }
    if (pre.hasAttribute(CODE_FOLD_ATTR)) continue;
    const lines = (pre.textContent || '').split('\n').length;
    if (lines < 18) continue;

    pre.setAttribute(CODE_FOLD_ATTR, 'folded');
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'ns-ext-mini-btn ns-ext-code-toggle';
    toggleBtn.textContent = `展开长代码（共 ${lines} 行）`;
    toggleBtn.addEventListener('click', () => {
      const folded = pre.getAttribute(CODE_FOLD_ATTR) === 'folded';
      pre.setAttribute(CODE_FOLD_ATTR, folded ? 'open' : 'folded');
      toggleBtn.textContent = folded ? '收起代码' : `展开长代码（共 ${lines} 行）`;
    });
    pre.insertAdjacentElement('afterend', toggleBtn);
  }
}

/**
 * Renders a sleek restore bar on Native NodeSeek pages (when native enhancements
 * are active) letting users restore 100% pure original NodeSeek UI or switch
 * back to their selected theme in one click.
 */
function ensureNativeRestoreControl(): void {
  if (document.querySelector(`.${RESTORE_BAR_CLASS}`)) return;

  const bar = document.createElement('div');
  bar.className = RESTORE_BAR_CLASS;

  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.className = 'ns-ext-restore-btn';
  restoreBtn.title = '关闭所有主题与原生增强脚本，恢复 100% 纯净原版 NodeSeek UI';
  restoreBtn.textContent = '恢复原版 UI';
  restoreBtn.addEventListener('click', () => {
    void chrome.runtime.sendMessage({
      type: 'NS_EXT_RESTORE_PURE_NATIVE',
    });
  });

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'ns-ext-restore-btn is-accent';
  themeBtn.title = '重新启用 NodeSeek Theme Suite 主题界面';
  themeBtn.textContent = '开启主题';
  themeBtn.addEventListener('click', () => {
    void chrome.runtime.sendMessage({
      type: 'NS_EXT_TOGGLE_ENABLED',
      payload: { enabled: true, forceReload: false },
    });
  });

  bar.appendChild(restoreBtn);
  bar.appendChild(themeBtn);
  document.body.appendChild(bar);
}

function applyNativeOnlyOpFilter(): void {
  const items = document.querySelectorAll<HTMLElement>('.content-item');
  if (items.length === 0) return;
  const opAuthor = (
    items[0].querySelector('.author-info a.author-name')?.textContent || ''
  ).trim().toLowerCase();

  items.forEach((item, idx) => {
    if (!onlyOpActive || idx === 0) {
      item.removeAttribute(ONLY_OP_HIDDEN_ATTR);
      return;
    }
    const isPoster = Boolean(item.querySelector('.author-info .is-poster'));
    const author = (
      item.querySelector('.author-info a.author-name')?.textContent || ''
    ).trim().toLowerCase();
    if (isPoster || (opAuthor && author === opAuthor)) {
      item.removeAttribute(ONLY_OP_HIDDEN_ATTR);
    } else {
      item.setAttribute(ONLY_OP_HIDDEN_ATTR, '1');
    }
  });
}

function exportNativePostMarkdown(mode: 'op' | 'op-replies' | 'all'): void {
  const title = (document.querySelector('.nsk-post h1, h1')?.textContent || document.title).trim();
  const url = location.href.split('#')[0];
  const items = Array.from(document.querySelectorAll<HTMLElement>('.content-item'));
  if (items.length === 0) return;
  const opAuthor = (
    items[0].querySelector('.author-info a.author-name')?.textContent || ''
  ).trim().toLowerCase();

  const lines: string[] = [`# ${title}`, '', `> 原帖链接：${url}`, ''];

  items.forEach((item, idx) => {
    const author = (item.querySelector('.author-info a.author-name')?.textContent || '未知').trim();
    const isOp = idx === 0 || Boolean(item.querySelector('.is-poster')) || author.toLowerCase() === opAuthor;
    if (mode === 'op' && idx > 0) return;
    if (mode === 'op-replies' && !isOp) return;

    const floor = (item.querySelector('.floor-link')?.textContent || `#${idx}`).trim();
    const time = (item.querySelector('time')?.getAttribute('title') || item.querySelector('time')?.textContent || '').trim();
    const bodyText = (item.querySelector('article.post-content, .post-content')?.textContent || '').trim();

    lines.push(`## ${floor} · ${author}${isOp ? '（楼主）' : ''}${time ? ` · ${time}` : ''}`, '', bodyText, '', '---', '');
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const dlUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || 'nodeseek-post';
  a.href = dlUrl;
  a.download = `${safeName}.md`;
  a.click();
  URL.revokeObjectURL(dlUrl);
  showExtToast({ text: '已导出当前帖子 Markdown 文件' });
}

function ensureNativePostActionBar(prefs: NativeSharedPrefsSnapshot): void {
  if (!/^\/post-\d+-/.test(location.pathname)) return;
  const titleH1 = document.querySelector<HTMLElement>('.nsk-post h1, #nsk-body-left h1');
  if (!titleH1 || !titleH1.parentElement) return;

  let bar = titleH1.parentElement.querySelector<HTMLDivElement>(`.${POST_TOOLS_CLASS}`);
  if (!bar) {
    bar = document.createElement('div');
    bar.className = POST_TOOLS_CLASS;

    const onlyOpBtn = document.createElement('button');
    onlyOpBtn.type = 'button';
    onlyOpBtn.className = 'ns-ext-native-ed-btn';
    onlyOpBtn.dataset.role = 'only-op';
    onlyOpBtn.textContent = '只看楼主';
    onlyOpBtn.addEventListener('click', () => {
      onlyOpActive = !onlyOpActive;
      onlyOpBtn.classList.toggle('is-primary', onlyOpActive);
      onlyOpBtn.textContent = onlyOpActive ? '显示全部楼层' : '只看楼主';
      applyNativeOnlyOpFilter();
    });

    const mdBtn = document.createElement('button');
    mdBtn.type = 'button';
    mdBtn.className = 'ns-ext-native-ed-btn';
    mdBtn.textContent = '导出 Markdown';
    mdBtn.addEventListener('click', () => exportNativePostMarkdown(prefs.defaultMdExportMode));

    const copyLinkBtn = document.createElement('button');
    copyLinkBtn.type = 'button';
    copyLinkBtn.className = 'ns-ext-native-ed-btn';
    copyLinkBtn.textContent = '复制 MD 链接';
    copyLinkBtn.addEventListener('click', () => {
      const title = (titleH1.textContent || document.title).trim();
      const md = `[${title}](${location.href.split('#')[0]})`;
      void navigator.clipboard?.writeText(md).then(() => {
        showExtToast({ text: '已复制 Markdown 帖子链接' });
      });
    });

    bar.appendChild(onlyOpBtn);
    bar.appendChild(mdBtn);
    bar.appendChild(copyLinkBtn);

    // Quick jump to the last comment page on multi-page native threads
    const pathMatch = /^\/post-(\d+)-(\d+)/.exec(location.pathname);
    if (pathMatch) {
      const pid = pathMatch[1];
      const curPage = parseInt(pathMatch[2], 10) || 1;
      let maxPage = curPage;
      document.querySelectorAll('.nsk-pager .pager-pos, .nsk-pager a[href]').forEach((el) => {
        const href = el.getAttribute('href') || '';
        const hm = /\/post-\d+-(\d+)/.exec(href);
        if (hm) {
          const n = parseInt(hm[1], 10);
          if (n > maxPage) maxPage = n;
        }
        if (
          el.classList.contains('pager-pos') &&
          !el.classList.contains('pager-next') &&
          !el.classList.contains('pager-prev')
        ) {
          const n = parseInt((el.textContent || '').trim(), 10);
          if (Number.isFinite(n) && n > maxPage) maxPage = n;
        }
      });
      if (maxPage > curPage) {
        const lastLink = document.createElement('a');
        lastLink.className = 'ns-ext-native-ed-btn is-primary';
        lastLink.href = `/post-${pid}-${maxPage}`;
        lastLink.textContent = `直达末页 (第 ${maxPage} 页) ↓`;
        lastLink.title = `直接跳转到第 ${maxPage} 页最新评论`;
        bar.appendChild(lastLink);
      }
    }

    titleH1.insertAdjacentElement('afterend', bar);
  }

  applyNativeOnlyOpFilter();
}

export function applyNativeFullSuite(
  prefs: NativeSharedPrefsSnapshot,
  onRerender: () => void
): void {
  if ((window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) {
    return;
  }
  hydrateReadMapAndRecordCurrentPost();
  applyNativeFeedFilters(prefs, onRerender);
  applyNativeSignatureToggle(prefs.showSignatures);
  applyNativeCodeFold(prefs.autoFoldLongCode);
  ensureNativePostActionBar(prefs);
  maybeRunNativeAutoCheckin(prefs);
  ensureNativeRestoreControl();
}
