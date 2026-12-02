/* ==========================================================================
   Enhancement 3: In-Floor Quick Block User & Inline Blocked Floor Folding

   Supports all 4 upstream themes (Zero-Diff Upstream):
     - apple-ui / modern-board: `.ns-comment-item[data-floor]`
     - tg:                      `.tg-msg-row[data-floor]`
     - claude-code:             `section.ns-claude-code-floor[data-floor]`
                                + `.ns-claude-code-thread-meta` (OP author)

   Capabilities:
     1. Injects a theme-native "屏蔽" button into every non-self floor action bar.
     2. One click adds the author to `SHARED_PROFILE_KEY.blockedUsersLocal`
        (0ms synced to Side Panel & all tabs) and shows an Undo toast.
     3. Immediately folds all replies by locally blocked users into a compact
        placeholder bar with `[临时查看]` and `[取消屏蔽]` actions.
   ========================================================================== */

import { isBlockedUserName } from '../../shared/ext-enhancements';

const BLOCK_BTN_CLASS = 'ns-ext-block-btn';
const BLOCKED_ATTR = 'data-ns-ext-blocked-floor';
const BLOCKED_BAR_CLASS = 'ns-ext-blocked-floor-bar';

const SVG_BLOCK_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"></line></svg>`;

/** Floors temporarily expanded by the user via "[临时查看]" (keyed by commentId or floor). */
const tempExpandedKeys = new Set<string>();

interface FloorDescriptor {
  floorEl: HTMLElement;
  floorKey: string;
  floorLabel: string;
  authorName: string;
  isSelf: boolean;
  actionBar: HTMLElement | null;
  themeKind: 'apple' | 'tg' | 'cc';
}

function hasEditButton(container: Element | null): boolean {
  if (!container) return false;
  const buttons = container.querySelectorAll('button');
  for (const btn of buttons) {
    if (btn.classList.contains(BLOCK_BTN_CLASS)) continue;
    const text = (btn.textContent || '').trim();
    const title = (btn.getAttribute('title') || '').trim();
    if (text === '编辑' || text === '编辑主帖' || title === '编辑') {
      return true;
    }
  }
  return false;
}

function hasExistingBlockButton(container: Element | null): boolean {
  if (!container) return false;
  const buttons = container.querySelectorAll('button');
  for (const btn of buttons) {
    if (btn.classList.contains(BLOCK_BTN_CLASS)) continue;
    const text = (btn.textContent || '').trim();
    const title = (btn.getAttribute('title') || '').trim();
    if (text.includes('屏蔽') || title.includes('屏蔽')) {
      return true;
    }
  }
  return false;
}

function collectFloors(): FloorDescriptor[] {
  const floors: FloorDescriptor[] = [];

  // 1. apple-ui & modern-board reply floors
  document.querySelectorAll<HTMLElement>('.ns-comment-item[data-floor]').forEach((el) => {
    const authorName = (el.querySelector('.ns-author-name')?.textContent || '').trim();
    if (!authorName) return;
    const floorNum = el.getAttribute('data-floor') || '';
    const commentId = el.getAttribute('data-comment-id') || floorNum;
    const groups = el.querySelectorAll<HTMLElement>('.ns-reaction-bar .ns-reaction-group');
    const actionBar = groups.length > 0 ? groups[groups.length - 1] : null;
    floors.push({
      floorEl: el,
      floorKey: `apple:${commentId}:${authorName}`,
      floorLabel: floorNum ? `#${floorNum}` : '',
      authorName,
      isSelf: hasEditButton(actionBar),
      actionBar,
      themeKind: 'apple',
    });
  });

  // 2. tg reply bubbles
  document.querySelectorAll<HTMLElement>('.tg-msg-row[data-floor]').forEach((el) => {
    const authorName = (el.querySelector('.tg-peer-name')?.textContent || '').trim();
    if (!authorName) return;
    const floorNum = el.getAttribute('data-floor') || '';
    const commentId = el.getAttribute('data-comment-id') || floorNum;
    const actionBar = el.querySelector<HTMLElement>('.tg-bubble-acts');
    const isSelf = el.classList.contains('is-out') || hasEditButton(actionBar);
    floors.push({
      floorEl: el,
      floorKey: `tg:${commentId}:${authorName}`,
      floorLabel: floorNum ? `#${floorNum}` : '',
      authorName,
      isSelf,
      actionBar,
      themeKind: 'tg',
    });
  });

  // 3. claude-code reply floors
  document.querySelectorAll<HTMLElement>('section.ns-claude-code-floor[data-floor]').forEach((el) => {
    const authorName = (
      el.querySelector('.ns-claude-code-floor-author .ns-claude-code-author-trigger strong')
        ?.textContent || ''
    ).trim();
    if (!authorName) return;
    const floorNum = el.getAttribute('data-floor') || '';
    const actionBar = el.querySelector<HTMLElement>('.ns-claude-code-floor-actions');
    floors.push({
      floorEl: el,
      floorKey: `cc:${floorNum}:${authorName}`,
      floorLabel: floorNum ? `#${floorNum}` : '',
      authorName,
      isSelf: hasEditButton(actionBar),
      actionBar,
      themeKind: 'cc',
    });
  });

  // 4. Native NodeSeek post floors (`.content-item` — covers both #0 OP and all reply floors)
  if (!(window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) {
    document.querySelectorAll<HTMLElement>('.content-item').forEach((el, idx) => {
      const authorEl = el.querySelector<HTMLElement>(
        '.author-info a.author-name, .author-name, .nsk-content-meta-info a.author-name'
      );
      const authorName = (authorEl?.textContent || '').trim();
      if (!authorName) return;
      const floorLink = el.querySelector<HTMLElement>('.floor-link');
      const floorLabel = (floorLink?.textContent || `#${idx}`).trim();
      // Place block button in `.floor-link-wrapper` (always present top-right next to #N)
      const actionBar =
        el.querySelector<HTMLElement>('.floor-link-wrapper') ||
        el.querySelector<HTMLElement>('.comment-menu') ||
        el.querySelector<HTMLElement>('.author-info');
      const isSelf =
        hasEditButton(el.querySelector('.comment-menu')) ||
        Boolean(el.querySelector('a[href*="/edit"], button[title*="编辑"]'));
      floors.push({
        floorEl: el,
        floorKey: `native:${el.id || floorLabel}:${authorName}`,
        floorLabel,
        authorName,
        isSelf,
        actionBar,
        themeKind: 'apple',
      });
    });
  }

  return floors;
}

function ensureFloorBlockButton(
  desc: FloorDescriptor,
  isBlocked: boolean,
  onBlock: (authorName: string) => void,
  onUnblock: (authorName: string) => void
): void {
  const { actionBar, authorName, isSelf, themeKind } = desc;
  if (!actionBar || isSelf) {
    actionBar?.querySelector(`.${BLOCK_BTN_CLASS}`)?.remove();
    return;
  }
  if (hasExistingBlockButton(actionBar)) return;

  let btn = actionBar.querySelector<HTMLButtonElement>(`.${BLOCK_BTN_CLASS}`);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    if (themeKind === 'apple') {
      btn.className = `ns-react-btn ${BLOCK_BTN_CLASS}`;
    } else if (themeKind === 'tg') {
      btn.className = `tg-msg-act is-sm ${BLOCK_BTN_CLASS} is-tg`;
    } else {
      btn.className = `ns-claude-code-react-btn ${BLOCK_BTN_CLASS}`;
    }
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetUser = btn?.dataset.nsExtTargetUser || '';
      const currentlyBlocked = btn?.dataset.nsExtIsBlocked === '1';
      if (!targetUser) return;
      if (currentlyBlocked) {
        onUnblock(targetUser);
      } else {
        onBlock(targetUser);
      }
    });
    actionBar.appendChild(btn);
  }

  const blockedFlag = isBlocked ? '1' : '0';
  if (btn.dataset.nsExtTargetUser !== authorName || btn.dataset.nsExtIsBlocked !== blockedFlag) {
    btn.dataset.nsExtTargetUser = authorName;
    btn.dataset.nsExtIsBlocked = blockedFlag;
    btn.title = isBlocked ? `取消屏蔽用户「${authorName}」` : `本地屏蔽用户「${authorName}」`;
    btn.setAttribute('aria-label', btn.title);
    if (themeKind === 'tg') {
      btn.innerHTML = SVG_BLOCK_ICON;
    } else {
      btn.innerHTML = `${SVG_BLOCK_ICON}<span>${isBlocked ? '取消屏蔽' : '屏蔽'}</span>`;
    }
  }
}

/**
 * Also adds a quick-block pill next to OP author in claude-code thread header
 * (apple-ui / modern-board / tg already have native OP block buttons).
 */
function ensureClaudeCodeOpBlockButton(
  blockedUsers: readonly string[],
  onBlock: (authorName: string) => void,
  onUnblock: (authorName: string) => void
): void {
  const metas = document.querySelectorAll<HTMLElement>('.ns-claude-code-thread-meta');
  for (const meta of metas) {
    const authorName = (
      meta.querySelector('.ns-claude-code-author-trigger strong')?.textContent || ''
    ).trim();
    if (!authorName) continue;

    // Detect if current user is OP (ThreadCanvas renders edit icon button when isMyPost)
    const threadBar = meta.closest('.ns-claude-code-thread-shell')?.querySelector('.ns-claude-code-thread-tools');
    if (threadBar?.querySelector('button[title="编辑主帖"]')) {
      meta.querySelector(`.${BLOCK_BTN_CLASS}`)?.remove();
      continue;
    }

    const blocked = isBlockedUserName(blockedUsers, authorName);
    let btn = meta.querySelector<HTMLButtonElement>(`.${BLOCK_BTN_CLASS}`);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${BLOCK_BTN_CLASS} is-cc-op`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const u = btn?.dataset.nsExtTargetUser || '';
        if (!u) return;
        if (btn?.dataset.nsExtIsBlocked === '1') onUnblock(u);
        else onBlock(u);
      });
      meta.appendChild(btn);
    }

    const flag = blocked ? '1' : '0';
    if (btn.dataset.nsExtTargetUser !== authorName || btn.dataset.nsExtIsBlocked !== flag) {
      btn.dataset.nsExtTargetUser = authorName;
      btn.dataset.nsExtIsBlocked = flag;
      btn.title = blocked ? `取消屏蔽楼主「${authorName}」` : `本地屏蔽楼主「${authorName}」`;
      btn.innerHTML = `${SVG_BLOCK_ICON}<span>${blocked ? '已屏蔽' : '屏蔽楼主'}</span>`;
    }
  }
}

function syncBlockedFloorFold(
  desc: FloorDescriptor,
  isBlocked: boolean,
  onUnblock: (authorName: string) => void,
  onRerender: () => void
): void {
  const { floorEl, floorKey, floorLabel, authorName } = desc;
  const shouldFold = isBlocked && !tempExpandedKeys.has(floorKey);

  if (!shouldFold) {
    if (floorEl.hasAttribute(BLOCKED_ATTR)) {
      floorEl.removeAttribute(BLOCKED_ATTR);
    }
    floorEl.querySelector(`:scope > .${BLOCKED_BAR_CLASS}`)?.remove();
    return;
  }

  floorEl.setAttribute(BLOCKED_ATTR, '1');
  let bar = floorEl.querySelector<HTMLDivElement>(`:scope > .${BLOCKED_BAR_CLASS}`);
  if (bar && bar.dataset.nsExtBlockedKey !== floorKey) {
    bar.remove();
    bar = null;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.className = BLOCKED_BAR_CLASS;
    bar.dataset.nsExtBlockedKey = floorKey;

    const info = document.createElement('span');
    info.className = 'ns-ext-blocked-floor-info';
    info.textContent = `已屏蔽用户 ${authorName} 的回复${floorLabel ? ` (${floorLabel})` : ''}`;

    const actions = document.createElement('span');
    actions.className = 'ns-ext-blocked-floor-actions';

    const peekBtn = document.createElement('button');
    peekBtn.type = 'button';
    peekBtn.className = 'ns-ext-mini-btn';
    peekBtn.textContent = '临时查看';
    peekBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      tempExpandedKeys.add(floorKey);
      onRerender();
    });

    const unblockBtn = document.createElement('button');
    unblockBtn.type = 'button';
    unblockBtn.className = 'ns-ext-mini-btn is-unblock';
    unblockBtn.textContent = '取消屏蔽';
    unblockBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      tempExpandedKeys.delete(floorKey);
      onUnblock(authorName);
    });

    actions.appendChild(peekBtn);
    actions.appendChild(unblockBtn);
    bar.appendChild(info);
    bar.appendChild(actions);
    floorEl.appendChild(bar);
  }
}

export function clearFloorBlockEnhancements(): void {
  document.querySelectorAll<HTMLElement>(`.${BLOCK_BTN_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll<HTMLElement>(`.${BLOCKED_BAR_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll<HTMLElement>(`[${BLOCKED_ATTR}]`).forEach((el) => {
    el.removeAttribute(BLOCKED_ATTR);
  });
}

export function applyFloorBlockEnhancements(options: {
  enabled: boolean;
  blockedUsers: readonly string[];
  onBlock: (authorName: string) => void;
  onUnblock: (authorName: string) => void;
  onRerender: () => void;
}): void {
  if (!options.enabled) {
    clearFloorBlockEnhancements();
    return;
  }

  const floors = collectFloors();
  for (const desc of floors) {
    const blocked = !desc.isSelf && isBlockedUserName(options.blockedUsers, desc.authorName);
    ensureFloorBlockButton(desc, blocked, options.onBlock, options.onUnblock);
    syncBlockedFloorFold(desc, blocked, options.onUnblock, options.onRerender);
  }

  ensureClaudeCodeOpBlockButton(options.blockedUsers, options.onBlock, options.onUnblock);
  ensureNativeFeedQuickBlockButtons(options.blockedUsers, options.onBlock);
}

/**
 * Adds a subtle hover quick-block button on every native NodeSeek home/category
 * post list item so users can block annoying authors directly from the feed.
 */
function ensureNativeFeedQuickBlockButtons(
  blockedUsers: readonly string[],
  onBlock: (authorName: string) => void
): void {
  if ((window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) return;
  document.querySelectorAll<HTMLElement>('ul.post-list > li.post-list-item').forEach((row) => {
    const infoAuthor = row.querySelector<HTMLElement>('.info-author');
    const authorName = (infoAuthor?.querySelector('a')?.textContent || '').trim();
    if (!infoAuthor || !authorName) return;
    if (isBlockedUserName(blockedUsers, authorName)) return;

    let btn = infoAuthor.querySelector<HTMLButtonElement>(`.${BLOCK_BTN_CLASS}`);
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${BLOCK_BTN_CLASS} is-native-feed`;
      btn.innerHTML = `${SVG_BLOCK_ICON}<span>屏蔽</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const u = btn?.dataset.nsExtTargetUser || '';
        if (u) onBlock(u);
      });
      infoAuthor.appendChild(btn);
    }
    if (btn.dataset.nsExtTargetUser !== authorName) {
      btn.dataset.nsExtTargetUser = authorName;
      btn.title = `本地屏蔽用户「${authorName}」`;
    }
  });
}
