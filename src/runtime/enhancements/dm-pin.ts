/* ==========================================================================
   Enhancement 4: DM Conversation Pinning + Inline Search & Pinned/Unread Filter

   Supports all 4 upstream themes + Native NodeSeek:
     - apple-ui / modern-board: `.ns-dm-list > button.ns-menu-item`
     - tg:                      `.tg-chat-rows > button.tg-chat-row`
     - claude-code:             `.ns-claude-code-dm-peers > button.ns-claude-code-dm-peer`
     - native:                  `.message-list / .dm-list / .talk-list`

   Design:
     - Uses CSS flexbox `order` for pinning and `data-ns-ext-dm-filtered="1"`
       for filtering (zero DOM node reordering/removal -> 100% Preact-safe).
     - Search matches both peer display name AND local user notes.
   ========================================================================== */

import {
  findPinnedDmIndex,
  findUserNote,
  type DmPeerIdentity,
  type PinnedDmUser,
  type UserNoteEntry,
} from '../../shared/ext-enhancements';

const DM_LIST_ATTR = 'data-ns-ext-dm-list';
const DM_ITEM_ATTR = 'data-ns-ext-dm-item';
const DM_PINNED_ATTR = 'data-ns-ext-dm-pinned';
const DM_FILTERED_ATTR = 'data-ns-ext-dm-filtered';
const PIN_BTN_CLASS = 'ns-ext-dm-pin-btn';
const SEARCH_BAR_CLASS = 'ns-ext-dm-search-bar';

const SVG_PIN_OUTLINE = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>`;
const SVG_PIN_FILLED = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>`;

type DmFilterMode = 'all' | 'pinned' | 'unread';

interface DmSearchState {
  query: string;
  mode: DmFilterMode;
}

const listSearchStates = new WeakMap<HTMLElement, DmSearchState>();

interface DmRowEntry {
  listEl: HTMLElement;
  itemEl: HTMLElement;
  peer: DmPeerIdentity;
  hasUnread: boolean;
}

function parseUidFromAvatar(el: Element): number | undefined {
  const img = el.querySelector<HTMLImageElement>('img[src*="/avatar/"]');
  const src = img?.getAttribute('src') || '';
  const m = /\/avatar\/(\d+)\.png/.exec(src);
  if (!m) return undefined;
  const uid = parseInt(m[1], 10);
  return Number.isFinite(uid) && uid > 0 ? uid : undefined;
}

function detectUnread(itemEl: HTMLElement): boolean {
  if (itemEl.querySelector('.tg-unread-pill, .ns-claude-code-unread-dot')) return true;
  // apple-ui / modern-board renders an inline 7x7 accent dot span inside unread DM rows
  const spans = itemEl.querySelectorAll<HTMLElement>('span');
  for (const s of spans) {
    if (s.style.borderRadius === '50%' && s.style.width === '7px') return true;
  }
  return false;
}

function collectDmRows(): DmRowEntry[] {
  const out: DmRowEntry[] = [];

  // 1. apple-ui & modern-board (`InboxSheet`)
  document.querySelectorAll<HTMLElement>('.ns-dm-list').forEach((listEl) => {
    listEl.querySelectorAll<HTMLElement>(':scope > button.ns-menu-item').forEach((itemEl) => {
      const uid = parseUidFromAvatar(itemEl);
      const imgAlt = (itemEl.querySelector('img.ns-avatar')?.getAttribute('alt') || '').trim();
      const fallbackName = (itemEl.querySelector('span')?.textContent || '').trim();
      const name = imgAlt || fallbackName;
      if (!name && !uid) return;
      out.push({
        listEl,
        itemEl,
        peer: { uid, name: name || `UID ${uid}` },
        hasUnread: detectUnread(itemEl),
      });
    });
  });

  // 2. tg (`TgChatListPane` in inbox DM mode — DM items are `<button class="tg-chat-row">`)
  document.querySelectorAll<HTMLElement>('.tg-chat-rows').forEach((listEl) => {
    const dmBtns = listEl.querySelectorAll<HTMLElement>(':scope > button.tg-chat-row');
    if (dmBtns.length === 0) return;
    dmBtns.forEach((itemEl) => {
      const uid = parseUidFromAvatar(itemEl);
      const name = (itemEl.querySelector('.tg-chat-name')?.textContent || '').trim();
      if (!name && !uid) return;
      out.push({
        listEl,
        itemEl,
        peer: { uid, name: name || `UID ${uid}` },
        hasUnread: detectUnread(itemEl),
      });
    });
  });

  // 3. claude-code (`InboxStage`)
  document.querySelectorAll<HTMLElement>('.ns-claude-code-dm-peers').forEach((listEl) => {
    listEl
      .querySelectorAll<HTMLElement>(':scope > button.ns-claude-code-dm-peer')
      .forEach((itemEl) => {
        const name = (itemEl.querySelector('strong')?.textContent || '').trim();
        if (!name) return;
        out.push({
          listEl,
          itemEl,
          peer: { name },
          hasUnread: detectUnread(itemEl),
        });
      });
  });

  // 4. Native NodeSeek `/notification#/message` conversation list fallback
  document.querySelectorAll<HTMLElement>('.message-list, .dm-list, .talk-list').forEach((listEl) => {
    listEl.querySelectorAll<HTMLElement>(':scope > li, :scope > .talk-item').forEach((itemEl) => {
      const uid = parseUidFromAvatar(itemEl);
      const name = (
        itemEl.querySelector('.Username, .name, strong, a[href^="/space/"]')?.textContent || ''
      ).trim();
      if (!name && !uid) return;
      out.push({
        listEl,
        itemEl,
        peer: { uid, name: name || `UID ${uid}` },
        hasUnread: detectUnread(itemEl),
      });
    });
  });

  return out;
}

function getSearchState(listEl: HTMLElement): DmSearchState {
  let st = listSearchStates.get(listEl);
  if (!st) {
    st = { query: '', mode: 'all' };
    listSearchStates.set(listEl, st);
  }
  return st;
}

function ensureDmSearchBar(
  listEl: HTMLElement,
  enabled: boolean,
  onFilterUpdate: () => void
): DmSearchState {
  const state = getSearchState(listEl);
  const existing = listEl.querySelector<HTMLDivElement>(`:scope > .${SEARCH_BAR_CLASS}`);

  if (!enabled) {
    existing?.remove();
    state.query = '';
    state.mode = 'all';
    return state;
  }

  if (existing) return state;

  const bar = document.createElement('div');
  bar.className = SEARCH_BAR_CLASS;
  // Pin search bar at the very top above all pinned conversations
  bar.style.order = '-20000';

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'ns-ext-dm-search-input';
  input.placeholder = '搜联系人或备注…';
  input.value = state.query;
  input.addEventListener('input', () => {
    state.query = input.value;
    onFilterUpdate();
  });

  const tabs = document.createElement('div');
  tabs.className = 'ns-ext-dm-filter-tabs';

  const modes: Array<{ id: DmFilterMode; label: string }> = [
    { id: 'all', label: '全' },
    { id: 'pinned', label: '顶' },
    { id: 'unread', label: '未' },
  ];

  const btns: HTMLButtonElement[] = [];
  const syncModeUi = () => {
    for (const b of btns) {
      b.classList.toggle('is-active', b.dataset.mode === state.mode);
    }
  };

  for (const m of modes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ns-ext-dm-filter-btn';
    b.dataset.mode = m.id;
    b.textContent = m.label;
    b.title = m.id === 'all' ? '全部联系人' : m.id === 'pinned' ? '仅看已置顶' : '仅看未读';
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      state.mode = m.id;
      syncModeUi();
      onFilterUpdate();
    });
    btns.push(b);
    tabs.appendChild(b);
  }
  syncModeUi();

  bar.appendChild(input);
  bar.appendChild(tabs);
  listEl.appendChild(bar);
  return state;
}

export function clearDmPinEnhancements(): void {
  document.querySelectorAll<HTMLElement>(`.${PIN_BTN_CLASS}, .${SEARCH_BAR_CLASS}`).forEach((el) =>
    el.remove()
  );
  document.querySelectorAll<HTMLElement>(`[${DM_ITEM_ATTR}]`).forEach((el) => {
    el.removeAttribute(DM_ITEM_ATTR);
    el.removeAttribute(DM_PINNED_ATTR);
    el.removeAttribute(DM_FILTERED_ATTR);
    el.style.order = '';
  });
  document.querySelectorAll<HTMLElement>(`[${DM_LIST_ATTR}]`).forEach((el) => {
    el.removeAttribute(DM_LIST_ATTR);
  });
}

export function applyDmPinEnhancements(options: {
  enabled: boolean;
  searchEnabled: boolean;
  pinnedUsers: readonly PinnedDmUser[];
  userNotes: readonly UserNoteEntry[];
  onTogglePin: (peer: DmPeerIdentity) => void;
  onFilterChanged: () => void;
}): void {
  if (!options.enabled && !options.searchEnabled) {
    clearDmPinEnhancements();
    return;
  }

  const rows = collectDmRows();
  const activeLists = new Set(rows.map((r) => r.listEl));
  document.querySelectorAll<HTMLElement>(`[${DM_LIST_ATTR}="1"]`).forEach((el) => {
    if (!activeLists.has(el)) {
      el.removeAttribute(DM_LIST_ATTR);
      el.querySelector(`:scope > .${SEARCH_BAR_CLASS}`)?.remove();
    }
  });
  if (rows.length === 0) return;

  const listStates = new Map<HTMLElement, DmSearchState>();
  for (const listEl of activeLists) {
    if (listEl.getAttribute(DM_LIST_ATTR) !== '1') {
      listEl.setAttribute(DM_LIST_ATTR, '1');
    }
    listStates.set(
      listEl,
      ensureDmSearchBar(listEl, options.searchEnabled, options.onFilterChanged)
    );
  }

  for (const { listEl, itemEl, peer, hasUnread } of rows) {
    if (itemEl.getAttribute(DM_ITEM_ATTR) !== '1') {
      itemEl.setAttribute(DM_ITEM_ATTR, '1');
    }

    const pinIdx = options.enabled ? findPinnedDmIndex(options.pinnedUsers, peer) : -1;
    const isPinned = pinIdx >= 0;

    // 1. Order & pinned styling
    const desiredOrder = isPinned ? String(-10000 + pinIdx) : '0';
    if (itemEl.style.order !== desiredOrder) {
      itemEl.style.order = desiredOrder;
    }

    if (isPinned) {
      if (itemEl.getAttribute(DM_PINNED_ATTR) !== '1') {
        itemEl.setAttribute(DM_PINNED_ATTR, '1');
      }
    } else if (itemEl.hasAttribute(DM_PINNED_ATTR)) {
      itemEl.removeAttribute(DM_PINNED_ATTR);
    }

    // 2. Search & mode filter (name + user note + pinned/unread)
    const searchState = listStates.get(listEl);
    let hidden = false;
    if (searchState && options.searchEnabled) {
      if (searchState.mode === 'pinned' && !isPinned) hidden = true;
      if (searchState.mode === 'unread' && !hasUnread) hidden = true;
      const q = searchState.query.trim().toLowerCase();
      if (!hidden && q) {
        const note = findUserNote(options.userNotes, peer);
        const hay = `${peer.name} ${peer.uid ?? ''} ${note?.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) hidden = true;
      }
    }
    if (hidden) {
      if (itemEl.getAttribute(DM_FILTERED_ATTR) !== '1') {
        itemEl.setAttribute(DM_FILTERED_ATTR, '1');
      }
    } else if (itemEl.hasAttribute(DM_FILTERED_ATTR)) {
      itemEl.removeAttribute(DM_FILTERED_ATTR);
    }

    // 3. Pin button
    if (!options.enabled) {
      itemEl.querySelector(`:scope > .${PIN_BTN_CLASS}`)?.remove();
      continue;
    }

    let pinBtn = itemEl.querySelector<HTMLSpanElement>(`:scope > .${PIN_BTN_CLASS}`);
    if (!pinBtn) {
      pinBtn = document.createElement('span');
      pinBtn.className = PIN_BTN_CLASS;
      pinBtn.setAttribute('role', 'button');
      pinBtn.tabIndex = 0;

      const trigger = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        const uidRaw = Number(pinBtn?.dataset.nsExtPeerUid);
        const targetPeer: DmPeerIdentity = {
          ...(Number.isFinite(uidRaw) && uidRaw > 0 ? { uid: uidRaw } : {}),
          name: pinBtn?.dataset.nsExtPeerName || '',
        };
        if (targetPeer.name || targetPeer.uid) {
          options.onTogglePin(targetPeer);
        }
      };

      pinBtn.addEventListener('click', trigger);
      pinBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') trigger(e);
      });
      itemEl.appendChild(pinBtn);
    }

    const uidStr = peer.uid ? String(peer.uid) : '';
    const pinnedFlag = isPinned ? '1' : '0';
    if (
      pinBtn.dataset.nsExtPeerUid !== uidStr ||
      pinBtn.dataset.nsExtPeerName !== peer.name ||
      pinBtn.dataset.nsExtPinned !== pinnedFlag
    ) {
      pinBtn.dataset.nsExtPeerUid = uidStr;
      pinBtn.dataset.nsExtPeerName = peer.name;
      pinBtn.dataset.nsExtPinned = pinnedFlag;
      pinBtn.classList.toggle('is-pinned', isPinned);
      pinBtn.title = isPinned ? `取消置顶「${peer.name}」` : `置顶私信「${peer.name}」`;
      pinBtn.setAttribute('aria-label', pinBtn.title);
      pinBtn.innerHTML = isPinned ? SVG_PIN_FILLED : SVG_PIN_OUTLINE;
    }
  }
}
