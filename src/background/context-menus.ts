/* ==========================================================================
   Selection Context Menus (NodeSeek Pages Only)

   Lets users highlight any text on NodeSeek and right-click to:
     - Add as keyword highlight rule
     - Add as keyword filter (hide) rule
     - Block selected username locally
     - Pin selected username in DM list
   ========================================================================== */

import {
  addBlockedUserName,
  loadExtEnhancements,
  saveExtEnhancements,
  togglePinnedDmUser,
  type KeywordHighlightRule,
} from '../shared/ext-enhancements';
import { UPSTREAM_ORIGINS } from '../shared/generated-catalog';
import { loadSharedProfile, saveSharedProfile } from '../shared/preferences-store';

const MENU_ROOT_ID = 'ns-ext-ctx-root';
const MENU_HIGHLIGHT_ID = 'ns-ext-ctx-highlight';
const MENU_FILTER_ID = 'ns-ext-ctx-filter';
const MENU_BLOCK_USER_ID = 'ns-ext-ctx-block-user';
const MENU_PIN_DM_ID = 'ns-ext-ctx-pin-dm';

function buildDocumentUrlPatterns(): string[] {
  return UPSTREAM_ORIGINS.map((o) => `${o.replace(/\/+$/, '')}/*`);
}

function notifyTabToast(tabId: number | undefined, text: string): void {
  if (typeof tabId !== 'number') return;
  void chrome.tabs
    .sendMessage(tabId, {
      type: 'NS_EXT_SHOW_TOAST',
      payload: { text },
    })
    .catch(() => {
      // Tab may not have content script mounted
    });
}

export async function registerNodeSeekContextMenus(): Promise<void> {
  if (!chrome.contextMenus) return;
  try {
    await new Promise<void>((resolve) => {
      chrome.contextMenus.removeAll(() => {
        void chrome.runtime.lastError;
        resolve();
      });
    });

    const patterns = buildDocumentUrlPatterns();
    const create = (props: chrome.contextMenus.CreateProperties) =>
      new Promise<void>((resolve) => {
        chrome.contextMenus.create(props, () => {
          void chrome.runtime.lastError;
          resolve();
        });
      });

    await create({
      id: MENU_ROOT_ID,
      title: 'NodeSeek 增强操作',
      contexts: ['selection'],
      documentUrlPatterns: patterns,
    });

    await create({
      id: MENU_HIGHLIGHT_ID,
      parentId: MENU_ROOT_ID,
      title: '✨ 高亮关键词「%s」',
      contexts: ['selection'],
      documentUrlPatterns: patterns,
    });

    await create({
      id: MENU_FILTER_ID,
      parentId: MENU_ROOT_ID,
      title: '🚫 屏蔽关键词「%s」',
      contexts: ['selection'],
      documentUrlPatterns: patterns,
    });

    await create({
      id: MENU_BLOCK_USER_ID,
      parentId: MENU_ROOT_ID,
      title: '👤 本地屏蔽用户「%s」',
      contexts: ['selection'],
      documentUrlPatterns: patterns,
    });

    await create({
      id: MENU_PIN_DM_ID,
      parentId: MENU_ROOT_ID,
      title: '📌 置顶私信联系人「%s」',
      contexts: ['selection'],
      documentUrlPatterns: patterns,
    });
  } catch {
    // Ignore context menu setup errors on restricted profiles
  }
}

export async function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab
): Promise<void> {
  const selected = (info.selectionText || '').trim().replace(/\s+/g, ' ').slice(0, 64);
  if (!selected) return;

  if (info.menuItemId === MENU_HIGHLIGHT_ID) {
    const enh = await loadExtEnhancements();
    const exists = enh.keywordHighlights.some(
      (r) => !r.isRegex && r.pattern.toLowerCase() === selected.toLowerCase()
    );
    if (exists) {
      notifyTabToast(tab?.id, `关键词「${selected}」已在高亮列表中`);
      return;
    }
    const rule: KeywordHighlightRule = {
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pattern: selected,
      isRegex: false,
      target: 'both',
      color: 'amber',
      enabled: true,
    };
    await saveExtEnhancements({
      keywordHighlightsEnabled: true,
      keywordHighlights: [...enh.keywordHighlights, rule],
    });
    notifyTabToast(tab?.id, `已添加高亮关键词「${selected}」`);
    return;
  }

  if (info.menuItemId === MENU_FILTER_ID) {
    const profile = await loadSharedProfile();
    const exists = profile.keywordFilters.some(
      (r) => !r.isRegex && r.pattern.toLowerCase() === selected.toLowerCase()
    );
    if (exists) {
      notifyTabToast(tab?.id, `屏蔽词「${selected}」已存在`);
      return;
    }
    await saveSharedProfile({
      keywordFilters: [
        ...profile.keywordFilters,
        {
          id: `kw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          pattern: selected,
          isRegex: false,
          target: 'both',
          enabled: true,
        },
      ],
    });
    notifyTabToast(tab?.id, `已添加本地屏蔽词「${selected}」`);
    return;
  }

  if (info.menuItemId === MENU_BLOCK_USER_ID) {
    const profile = await loadSharedProfile();
    const next = addBlockedUserName(profile.blockedUsersLocal, selected);
    if (next.length === profile.blockedUsersLocal.length) {
      notifyTabToast(tab?.id, `用户「${selected}」已在本地屏蔽列表中`);
      return;
    }
    await saveSharedProfile({ blockedUsersLocal: next });
    notifyTabToast(tab?.id, `已本地屏蔽用户「${selected}」`);
    return;
  }

  if (info.menuItemId === MENU_PIN_DM_ID) {
    const enh = await loadExtEnhancements();
    const { next, pinned } = togglePinnedDmUser(enh.pinnedDmUsers, { name: selected });
    await saveExtEnhancements({
      dmPinEnabled: true,
      pinnedDmUsers: next,
    });
    notifyTabToast(
      tab?.id,
      pinned ? `已置顶私信联系人「${selected}」` : `已取消置顶私信联系人「${selected}」`
    );
  }
}
