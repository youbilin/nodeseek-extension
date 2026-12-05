/* ==========================================================================
   Enhancement 1: Joined Level + Registration Days Badge (Profiles, Feeds & Floors)

   Renders registration days seamlessly joined right beside every Lv badge:
     - User profiles: SpaceSheet (apple-ui / modern-board / tg), claude-code
       Side Peek InspectorPane, and native `/space/<uid>`
     - Inline next to avatars/usernames across feeds & post floors: attaches
       `N天` right onto `.ns-user-lv-tag` / `.ns-claude-code-lv` as soon as
       `user-badges-bridge.ts` fetches `/api/account/getInfo/<uid>` (0 extra calls!)
     - Native NodeSeek posts & floors: renders a compact joined `LvX | N天` badge.
   ========================================================================== */

import { openUserRulingModal } from '@ns-shared/services/user-ruling-modal';
import {
  computeJoinDays,
  resolveDaysTier,
  resolveLevelTier,
} from '../../shared/ext-enhancements';
import {
  fetchJoinMeta,
  peekJoinMeta,
  setJoinMetaCache,
  type CachedJoinMeta,
} from './user-meta-cache';

const PILL_CLASS = 'ns-ext-join-days-pill';
const RULING_BTN_CLASS = 'ns-ext-ruling-btn';
const NATIVE_LV_CLASS = 'ns-ext-native-lv-pill';
const LV_JOINED_ATTR = 'data-ns-ext-lv-joined';
const REPLACED_DAYS_ATTR = 'data-ns-ext-replaced-days';
const HIDE_DAYS_ROOT_ATTR = 'data-ns-ext-hide-join-days';

function hasNativeUpstreamDaysSibling(lvEl: HTMLElement): boolean {
  const nextSib = lvEl.nextElementSibling as HTMLElement | null;
  if (nextSib && nextSib.classList.contains('ns-join-days-tag')) return true;
  const pair = lvEl.closest('.ns-badge-pair');
  return Boolean(pair?.querySelector('.ns-join-days-tag'));
}

function isDedicatedLevelEl(el: HTMLElement): boolean {
  return (
    el.classList.contains('ns-user-lv-tag') ||
    el.classList.contains('ns-claude-code-lv') ||
    el.classList.contains(NATIVE_LV_CLASS)
  );
}

/**
 * Themes already paint one joined Lv + `N天` nameplate. Drop the extension's
 * second pill and any tier/joined attrs that were stamped on the pair shell
 * (that shell was matching `/^Lv/` and picked up the lv-10 black plate).
 */
function releaseUpstreamJoinDays(root: ParentNode): void {
  const stripShell = (el: HTMLElement): void => {
    if (isDedicatedLevelEl(el)) return;
    el.removeAttribute(LV_JOINED_ATTR);
    if (!el.hasAttribute('data-ns-lv-tier')) el.removeAttribute('data-ns-ext-lv-tier');
  };

  root.querySelectorAll<HTMLElement>(`.${PILL_CLASS}`).forEach((el) => {
    const prev = el.previousElementSibling;
    if (
      prev?.classList.contains('ns-join-days-tag') ||
      prev?.classList.contains('ns-badge-pair') ||
      Boolean(prev?.querySelector('.ns-join-days-tag')) ||
      el.closest('.ns-badge-pair, section[aria-label="用户主页"], .ns-claude-code-inspector')
    ) {
      el.remove();
    }
  });
  root.querySelectorAll<HTMLElement>(`.${RULING_BTN_CLASS}`).forEach((el) => {
    if (el.parentElement?.querySelector('.ns-ruling-trigger-btn, .ns-join-days-tag')) el.remove();
  });
  if (root instanceof HTMLElement) stripShell(root);
  root.querySelectorAll<HTMLElement>(`[${LV_JOINED_ATTR}]`).forEach(stripShell);
}

function extractUidFromUrl(str: string | null | undefined): number | null {
  if (!str) return null;
  const m = /\/(?:space|avatar)\/(\d+)/.exec(str);
  if (!m) return null;
  const uid = parseInt(m[1], 10);
  return Number.isFinite(uid) && uid > 0 ? uid : null;
}

function parseLevelNumberFromEl(lvEl: HTMLElement): number | null {
  const m = /Lv\s*(\d+)/i.exec(lvEl.textContent || '');
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

function applyLevelTierAttr(lvEl: HTMLElement, explicitLevel?: number | null): void {
  const parsed = explicitLevel ?? parseLevelNumberFromEl(lvEl);
  if (parsed === null || parsed === undefined) return;
  const tier = resolveLevelTier(parsed);
  if (lvEl.getAttribute('data-ns-ext-lv-tier') !== tier) {
    lvEl.setAttribute('data-ns-ext-lv-tier', tier);
  }
}

function upsertRulingButton(
  daysPill: HTMLElement,
  uid: number,
  userName: string | undefined,
  variant: 'sheet' | 'cc' | 'inline'
): void {
  const parent = daysPill.parentElement;
  if (parent?.querySelector('.ns-ruling-trigger-btn')) return;

  const uidStr = String(uid);
  const resolvedName = (userName || peekJoinMeta(uid)?.name || '').trim();
  const title = `查看 ${resolvedName || `UID ${uid}`} 的管理记录`;

  const next = daysPill.nextElementSibling as HTMLElement | null;
  if (next && next.classList.contains(RULING_BTN_CLASS)) {
    next.dataset.nsExtRulingUid = uidStr;
    if (resolvedName) next.dataset.nsExtRulingName = resolvedName;
    if (next.title !== title) next.title = title;
    return;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${RULING_BTN_CLASS}${variant === 'inline' ? ' is-inline' : ''}`;
  btn.dataset.nsExtRulingUid = uidStr;
  if (resolvedName) btn.dataset.nsExtRulingName = resolvedName;
  btn.textContent = '管理记录';
  btn.title = title;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const targetUid = Number(btn.dataset.nsExtRulingUid) || uid;
    const targetName = (btn.dataset.nsExtRulingName || peekJoinMeta(targetUid)?.name || '').trim();
    openUserRulingModal({ uid: targetUid, name: targetName || undefined });
  });
  daysPill.insertAdjacentElement('afterend', btn);
}

function upsertJoinedPill(
  lvEl: HTMLElement,
  uid: number,
  meta: { days: number; dateStr: string | null },
  variant: 'sheet' | 'cc' | 'inline',
  userName?: string
): void {
  const uidStr = String(uid);
  const label = `${meta.days}天`;
  const daysTier = resolveDaysTier(meta.days);
  const tooltip = meta.dateStr
    ? `注册于 ${meta.dateStr} · 已加入 NodeSeek ${meta.days} 天`
    : `已加入 NodeSeek ${meta.days} 天`;

  lvEl.setAttribute(LV_JOINED_ATTR, variant === 'inline' ? 'inline' : '1');
  applyLevelTierAttr(lvEl);

  const nextSib = lvEl.nextElementSibling as HTMLElement | null;
  if (nextSib && nextSib.classList.contains(PILL_CLASS)) {
    if (nextSib.dataset.nsExtJoinUid !== uidStr || nextSib.textContent !== label) {
      nextSib.dataset.nsExtJoinUid = uidStr;
      nextSib.textContent = label;
    }
    if (nextSib.getAttribute('data-ns-ext-days-tier') !== daysTier) {
      nextSib.setAttribute('data-ns-ext-days-tier', daysTier);
    }
    if (nextSib.title !== tooltip) nextSib.title = tooltip;
    upsertRulingButton(nextSib, uid, userName, variant);
    return;
  }

  const pill = document.createElement('span');
  pill.className = `${PILL_CLASS}${variant === 'cc' ? ' is-cc' : variant === 'inline' ? ' is-inline' : ''}`;
  pill.dataset.nsExtJoinUid = uidStr;
  pill.setAttribute('data-ns-ext-days-tier', daysTier);
  pill.textContent = label;
  pill.title = tooltip;
  lvEl.insertAdjacentElement('afterend', pill);
  upsertRulingButton(pill, uid, userName, variant);
}

/**
 * 1. Attaches level color tier AND registration days (200-day buckets)
 *    ONLY inside opened posts / floors (never feed list rows!) when upstream
 *    has not already rendered its native `.ns-join-days-tag`.
 */
function enhanceInlineLevelTags(): void {
  const lvTags = document.querySelectorAll<HTMLElement>('.ns-user-lv-tag, .ns-claude-code-lv');
  for (const lvEl of lvTags) {
    applyLevelTierAttr(lvEl);
    if (lvEl.closest('.ns-claude-code-inspector, section[aria-label="用户主页"]')) continue;
    // Never attach badges on feed/post-list rows (rate-limit safety: only inside opened posts)
    if (lvEl.closest('.ns-post-row, .wb-thread-row, .tg-chat-row, .ns-claude-code-feed-row')) continue;
    // Skip if upstream theme already rendered native `.ns-join-days-tag` beside this Lv tag
    if (hasNativeUpstreamDaysSibling(lvEl)) {
      const extra = lvEl.nextElementSibling?.nextElementSibling;
      if (extra?.classList.contains(PILL_CLASS)) extra.remove();
      const pair = lvEl.parentElement;
      if (pair) releaseUpstreamJoinDays(pair);
      continue;
    }

    // Resolve UID from nearest post/floor author container
    const host = lvEl.closest<HTMLElement>(
      '[data-author-uid], .ns-author-line, .ns-comment-item, .tg-msg-row, .tg-op-author-bar, .ns-claude-code-floor, .ns-claude-code-thread-meta'
    );
    if (!host) continue;

    let uid: number | null = null;
    const dataUid = Number(host.dataset.authorUid);
    if (Number.isFinite(dataUid) && dataUid > 0) {
      uid = dataUid;
    } else {
      const imgSrc = host.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
      uid = extractUidFromUrl(imgSrc);
    }
    if (!uid) continue;

    const meta = peekJoinMeta(uid);
    if (!meta) continue;

    upsertJoinedPill(lvEl, uid, meta, 'inline');
  }
}

/**
 * 2. SpaceSheet user profile (apple-ui / modern-board / tg)
 */
function enhanceSpaceSheet(onAsyncData: () => void): void {
  const sheets = document.querySelectorAll<HTMLElement>('section[aria-label="用户主页"]');
  for (const sheet of sheets) {
    if (sheet.querySelector('.ns-join-days-tag')) {
      releaseUpstreamJoinDays(sheet);
      continue;
    }

    const spaceLink = sheet.querySelector<HTMLAnchorElement>('a[href^="/space/"]');
    const uid = extractUidFromUrl(spaceLink?.getAttribute('href'));
    if (!uid) {
      sheet.querySelectorAll(`.${PILL_CLASS}`).forEach((el) => el.remove());
      continue;
    }

    const statRow = sheet.querySelector<HTMLElement>('.ns-sheet-scroll .ns-num');
    if (!statRow) {
      sheet.querySelectorAll(`.${PILL_CLASS}`).forEach((el) => el.remove());
      continue;
    }

    let lvEl: HTMLElement | null = statRow.querySelector<HTMLElement>('.ns-user-lv-tag');
    let looseDaysEl: HTMLElement | null = null;
    let parsedDaysFromDom: number | null = null;

    for (const child of Array.from(statRow.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.classList.contains(PILL_CLASS) || child.classList.contains('ns-badge-pair')) continue;
      const txt = (child.textContent || '').trim();
      if (!lvEl && /^(?:等级\s*)?Lv\s*\d+\s*$/i.test(txt)) {
        lvEl = child;
      } else if (/^加入\s*(\d+)\s*天$/.test(txt)) {
        looseDaysEl = child;
        const m = /^加入\s*(\d+)\s*天$/.exec(txt);
        if (m) parsedDaysFromDom = parseInt(m[1], 10);
      }
    }

    if (!lvEl) {
      statRow.querySelectorAll(`.${PILL_CLASS}`).forEach((el) => el.remove());
      continue;
    }

    if (hasNativeUpstreamDaysSibling(lvEl)) {
      continue;
    }

    const cached = peekJoinMeta(uid);
    if (cached) {
      upsertJoinedPill(lvEl, uid, cached, 'sheet');
      if (looseDaysEl) looseDaysEl.setAttribute(REPLACED_DAYS_ATTR, '1');
      continue;
    }

    if (parsedDaysFromDom && parsedDaysFromDom > 0) {
      upsertJoinedPill(lvEl, uid, { days: parsedDaysFromDom, dateStr: null }, 'sheet');
      if (looseDaysEl) looseDaysEl.setAttribute(REPLACED_DAYS_ATTR, '1');
      void fetchJoinMeta(uid).then((meta) => {
        if (meta) onAsyncData();
      });
      continue;
    }

    void fetchJoinMeta(uid).then((meta) => {
      if (meta) onAsyncData();
    });
  }
}

/**
 * 3. Claude Code Side Peek profile
 */
function enhanceClaudeCodePeek(onAsyncData: () => void): void {
  const spaceLinks = document.querySelectorAll<HTMLAnchorElement>(
    '.ns-claude-code-inspector a[href^="/space/"], [class*="ns-claude-code"] a[href^="/space/"]'
  );
  for (const link of spaceLinks) {
    const uid = extractUidFromUrl(link.getAttribute('href'));
    if (!uid) continue;

    const container = link.closest('.ns-claude-code-inspector-body, .ns-claude-code-inspector, aside');
    if (!container) continue;

    const lvEl = container.querySelector<HTMLElement>('.ns-claude-code-lv');
    if (!lvEl) {
      container.querySelectorAll(`.${PILL_CLASS}`).forEach((el) => el.remove());
      continue;
    }
    if (container.querySelector('.ns-join-days-tag') || hasNativeUpstreamDaysSibling(lvEl)) {
      releaseUpstreamJoinDays(container);
      continue;
    }

    const cached = peekJoinMeta(uid);
    if (cached) {
      upsertJoinedPill(lvEl, uid, cached, 'cc');
      continue;
    }

    const subEl = container.querySelector<HTMLElement>('.ns-claude-code-feed-sub');
    const subText = subEl?.textContent || '';
    const dateMatch = /加入\s*(\d{4}-\d{2}-\d{2})/.exec(subText);
    if (dateMatch) {
      const days = computeJoinDays(dateMatch[1]);
      if (days) {
        const meta: CachedJoinMeta = { days, dateStr: dateMatch[1], fetchedAt: Date.now() };
        setJoinMetaCache(uid, meta);
        upsertJoinedPill(lvEl, uid, meta, 'cc');
        continue;
      }
    }

    void fetchJoinMeta(uid).then((meta) => {
      if (meta) onAsyncData();
    });
  }
}

/**
 * 4. Native NodeSeek pages (profile + post list + post floors when theme is OFF)
 */
function enhanceNativePages(onAsyncData: () => void): void {
  if ((window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) return;

  // Native `/space/<uid>` profile
  const pathMatch = /^\/space\/(\d+)/.exec(location.pathname);
  if (pathMatch) {
    const uid = parseInt(pathMatch[1], 10);
    if (Number.isFinite(uid) && uid > 0) {
      const profileName = (
        document.querySelector('.nsk-profile .Username, .user-head .Username, .member-info .Username')
          ?.textContent || ''
      ).trim();
      const statCandidates = document.querySelectorAll<HTMLElement>(
        '.nsk-profile .user-stat span, .user-card .user-stat span, .member-info span'
      );
      for (const el of statCandidates) {
        if (el.classList.contains(PILL_CLASS)) continue;
        if (/^(?:等级\s*)?Lv\s*\d+\s*$/i.test((el.textContent || '').trim())) {
          const cached = peekJoinMeta(uid);
          if (cached) upsertJoinedPill(el, uid, cached, 'sheet', profileName || cached.name);
          else void fetchJoinMeta(uid).then((m) => m && onAsyncData());
          break;
        }
      }
    }
  }

  // Native post detail floors ONLY (never request or display on feed `.post-list-item` rows!)
  const isPostPage = /^\/post-\d+/.test(location.pathname);
  if (!isPostPage) return;

  const authorLinks = document.querySelectorAll<HTMLAnchorElement>(
    '.content-item .author-info a.author-name[href^="/space/"], .nsk-content-meta-info .author-info a[href^="/space/"]'
  );
  const toFetch = new Set<number>();
  for (const a of authorLinks) {
    const uid = extractUidFromUrl(a.getAttribute('href'));
    if (!uid) continue;

    const cached = peekJoinMeta(uid);
    if (!cached) {
      if (toFetch.size < 20) toFetch.add(uid);
      continue;
    }

    // Place right after `.is-poster` badge if present (e.g. "江鸟 [楼主] [Lv6|1000天]"), else after author name
    const nextIsPoster =
      a.nextElementSibling?.classList.contains('is-poster') ||
      a.nextElementSibling?.classList.contains('role-tag');
    const anchorEl = (nextIsPoster ? a.nextElementSibling : a) as HTMLElement;

    let lvSpan = anchorEl.nextElementSibling as HTMLElement | null;
    if (!lvSpan || !lvSpan.classList.contains(NATIVE_LV_CLASS)) {
      lvSpan = document.createElement('span');
      lvSpan.className = NATIVE_LV_CLASS;
      anchorEl.insertAdjacentElement('afterend', lvSpan);
    }
    const extLv =
      typeof cached.coin === 'number' && cached.coin >= 3600
        ? Math.floor(Math.sqrt(cached.coin / 100))
        : cached.rank;
    const displayLv = typeof extLv === 'number' ? Math.max(extLv, cached.rank ?? 0) : cached.rank;
    const lvText = typeof displayLv === 'number' ? `Lv${displayLv}` : 'Lv?';
    if (lvSpan.textContent !== lvText) lvSpan.textContent = lvText;
    const authorName = (a.textContent || '').trim() || cached.name;
    upsertJoinedPill(lvSpan, uid, cached, 'inline', authorName);
  }

  for (const uid of toFetch) {
    void fetchJoinMeta(uid).then((m) => {
      if (m) onAsyncData();
    });
  }
}

export function clearProfileJoinDaysEnhancements(): void {
  document
    .querySelectorAll<HTMLElement>(`.${PILL_CLASS}, .${RULING_BTN_CLASS}, .${NATIVE_LV_CLASS}`)
    .forEach((el) => el.remove());
  document.querySelectorAll<HTMLElement>(`[${LV_JOINED_ATTR}]`).forEach((el) => {
    el.removeAttribute(LV_JOINED_ATTR);
  });
  document.querySelectorAll<HTMLElement>(`[${REPLACED_DAYS_ATTR}]`).forEach((el) => {
    el.removeAttribute(REPLACED_DAYS_ATTR);
  });
}

export function applyProfileJoinDays(enabled: boolean, onAsyncData: () => void): void {
  if (!enabled) {
    document.documentElement?.setAttribute(HIDE_DAYS_ROOT_ATTR, '1');
    clearProfileJoinDaysEnhancements();
    return;
  }
  document.documentElement?.removeAttribute(HIDE_DAYS_ROOT_ATTR);
  enhanceInlineLevelTags();
  enhanceSpaceSheet(onAsyncData);
  enhanceClaudeCodePeek(onAsyncData);
  enhanceNativePages(onAsyncData);
}
