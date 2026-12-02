/* ==========================================================================
   Extension Runtime Enhancement Engine (Dirty-Bit Incremental Scheduler)

   Orchestrates:
     - Joined Level + Registration Days (profiles, feeds, floors, native)
     - New Account Trade Safety Warnings
     - Local User Notes & Reputation Tags (trailing end of author row)
     - In-Floor Quick Block User & Folded Replies
     - DM Pinning + Inline Search & Pinned/Unread Filter
     - Quick Reply Snippets & `/shortcut` Slash Expander
     - Zero-DOM-Mutation Keyword Highlighting + Floating Navigator
     - Claude Code Quote-Reply & Rich HTML Signature Rendering
     - Ad-Block Toggle Coherence (Sponsor strip when adBlockEnabled is OFF)
     - Full Native NodeSeek Shared Preferences Suite + "恢复原版 UI" button
   ========================================================================== */

import {
  addBlockedUserName,
  DEFAULT_EXT_ENHANCEMENTS,
  EXT_ENHANCEMENTS_KEY,
  normalizeExtEnhancements,
  removeBlockedUserName,
  removeUserNote,
  togglePinnedDmUser,
  upsertUserNote,
  type DmPeerIdentity,
  type ExtEnhancements,
  type UserNoteTone,
} from '../../shared/ext-enhancements';
import { applyAdDisplayControl } from './ad-display';
import { applyClaudeCodeFixes } from './claude-code-fixes';
import { applyDmPinEnhancements } from './dm-pin';
import { applyFloorBlockEnhancements } from './floor-block-user';
import { applyKeywordHighlights } from './keyword-highlight';
import { applyNativeEditorSuite } from './native-editor-suite';
import {
  applyNativeFullSuite,
  type NativeSharedPrefsSnapshot,
} from './native-full-suite';
import { applyNewAccountWarnings } from './new-account-warn';
import { applyQuickReplyBars } from './quick-reply';
import { ensureEnhancementStyles } from './styles';
import { showExtToast } from './toast';
import { applyProfileJoinDays } from './user-join-days';
import { USER_META_SEEDED_EVENT } from './user-meta-cache';
import { applyUserNotes } from './user-notes';

/** Keep key literal decoupled from `preferences-store` so bundle stays lightweight. */
const SHARED_PROFILE_KEY = 'ns_ext_shared_profile_v1';

const MASK_JOIN_DAYS = 1 << 0;
const MASK_USER_NOTES = 1 << 1;
const MASK_FLOOR_BLOCK = 1 << 2;
const MASK_DM = 1 << 3;
const MASK_HIGHLIGHT = 1 << 4;
const MASK_NEW_ACC = 1 << 5;
const MASK_QUICK_REPLY = 1 << 6;
const MASK_CLAUDE_FIX = 1 << 7;
const MASK_NATIVE_AND_AD = 1 << 8;
const MASK_ALL =
  MASK_JOIN_DAYS |
  MASK_USER_NOTES |
  MASK_FLOOR_BLOCK |
  MASK_DM |
  MASK_HIGHLIGHT |
  MASK_NEW_ACC |
  MASK_QUICK_REPLY |
  MASK_CLAUDE_FIX |
  MASK_NATIVE_AND_AD;

const DEFAULT_NATIVE_SHARED_PREFS: NativeSharedPrefsSnapshot = {
  adBlockEnabled: true,
  hidePromotionInAll: false,
  hideSoldPosts: false,
  hideReadPosts: false,
  showSignatures: false,
  autoFoldLongCode: true,
  autoCheckinEnabled: false,
  autoCheckinMode: 'random',
  defaultMdExportMode: 'op-replies',
  nodeImageApiKey: '',
  nodeImageAutoFetchKey: true,
  nodeImageFormat: 'markdown',
  enabledThemeStickerGroups: ['lulu18'],
  keywordFilters: [],
  blockedUsersLocal: [],
};

function parseSharedPrefsSnapshot(rawProfile: unknown): NativeSharedPrefsSnapshot {
  if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) {
    return { ...DEFAULT_NATIVE_SHARED_PREFS, keywordFilters: [], blockedUsersLocal: [] };
  }
  const r = rawProfile as Record<string, unknown>;
  const filters = Array.isArray(r.keywordFilters)
    ? r.keywordFilters.filter(
        (x): x is NativeSharedPrefsSnapshot['keywordFilters'][number] =>
          Boolean(x && typeof x === 'object' && typeof (x as { pattern?: unknown }).pattern === 'string')
      )
    : [];
  const blocked = Array.isArray(r.blockedUsersLocal)
    ? r.blockedUsersLocal.filter((u): u is string => typeof u === 'string' && Boolean(u.trim()))
    : [];
  const stickerGroups = Array.isArray(r.enabledThemeStickerGroups)
    ? r.enabledThemeStickerGroups.filter((g): g is string => typeof g === 'string')
    : ['lulu18'];

  return {
    adBlockEnabled: typeof r.adBlockEnabled === 'boolean' ? r.adBlockEnabled : true,
    hidePromotionInAll: Boolean(r.hidePromotionInAll),
    hideSoldPosts: Boolean(r.hideSoldPosts),
    hideReadPosts: Boolean(r.hideReadPosts),
    showSignatures: Boolean(r.showSignatures),
    autoFoldLongCode: typeof r.autoFoldLongCode === 'boolean' ? r.autoFoldLongCode : true,
    autoCheckinEnabled: Boolean(r.autoCheckinEnabled),
    autoCheckinMode: r.autoCheckinMode === 'fixed' ? 'fixed' : 'random',
    defaultMdExportMode:
      r.defaultMdExportMode === 'op' || r.defaultMdExportMode === 'all'
        ? r.defaultMdExportMode
        : 'op-replies',
    nodeImageApiKey: typeof r.nodeImageApiKey === 'string' ? r.nodeImageApiKey : '',
    nodeImageAutoFetchKey:
      typeof r.nodeImageAutoFetchKey === 'boolean' ? r.nodeImageAutoFetchKey : true,
    nodeImageFormat: r.nodeImageFormat === 'direct' ? 'direct' : 'markdown',
    enabledThemeStickerGroups: stickerGroups,
    keywordFilters: filters,
    blockedUsersLocal: blocked,
  };
}

let installed = false;
let enhancementsState: ExtEnhancements = { ...DEFAULT_EXT_ENHANCEMENTS };
let sharedPrefsState: NativeSharedPrefsSnapshot = { ...DEFAULT_NATIVE_SHARED_PREFS };

let dirtyMask = 0;
let debounceTimer: number | null = null;
let rafHandle: number | null = null;
let isApplying = false;

function scheduleApply(mask: number = MASK_ALL, delayMs = 95): void {
  dirtyMask |= mask;
  if (typeof document !== 'undefined' && document.hidden) {
    return;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      flushEnhancements();
    });
  }, delayMs);
}

function classifyMutationTarget(target: Node): number {
  const el = target instanceof HTMLElement ? target : target.parentElement;
  if (!el) return MASK_ALL;
  if (
    el.closest(
      '.ns-ext-toast, .ns-ext-hl-dock, .ns-ext-note-modal-backdrop, .ns-ext-dm-search-bar, .ns-ext-native-restore-bar, .ns-ext-sponsor-strip'
    )
  ) {
    return 0;
  }
  if (el.closest('section[aria-label="用户主页"], .ns-claude-code-inspector')) {
    return MASK_JOIN_DAYS | MASK_USER_NOTES | MASK_NEW_ACC;
  }
  if (el.closest('.ns-dm-list, .ns-claude-code-dm-peers, .tg-chat-rows, .message-list, .dm-list')) {
    return MASK_DM | MASK_USER_NOTES | MASK_NEW_ACC | MASK_HIGHLIGHT;
  }
  if (el.closest('.ns-comment-item, .tg-msg-row, .ns-claude-code-floor, .comments')) {
    return (
      MASK_JOIN_DAYS |
      MASK_FLOOR_BLOCK |
      MASK_USER_NOTES |
      MASK_NEW_ACC |
      MASK_HIGHLIGHT |
      MASK_QUICK_REPLY |
      MASK_CLAUDE_FIX
    );
  }
  if (el.closest('form, .ns-composer, .tg-dm-composer, .ns-claude-code-dm-compose')) {
    return MASK_QUICK_REPLY;
  }
  return MASK_ALL;
}

async function patchSharedProfile(patch: Record<string, unknown>): Promise<void> {
  try {
    const res = await chrome.storage.local.get(SHARED_PROFILE_KEY);
    const prevRaw =
      res[SHARED_PROFILE_KEY] &&
      typeof res[SHARED_PROFILE_KEY] === 'object' &&
      !Array.isArray(res[SHARED_PROFILE_KEY])
        ? (res[SHARED_PROFILE_KEY] as Record<string, unknown>)
        : {};
    await chrome.storage.local.set({
      [SHARED_PROFILE_KEY]: {
        ...prevRaw,
        ...patch,
      },
    });
  } catch {
    // ignore
  }
}

function handleBlockUser(authorName: string): void {
  const clean = authorName.trim();
  if (!clean) return;
  const nextBlocked = addBlockedUserName(sharedPrefsState.blockedUsersLocal, clean);
  sharedPrefsState = { ...sharedPrefsState, blockedUsersLocal: nextBlocked };
  scheduleApply(MASK_FLOOR_BLOCK | MASK_HIGHLIGHT | MASK_NATIVE_AND_AD, 0);
  void patchSharedProfile({ blockedUsersLocal: nextBlocked });
  showExtToast({
    text: `已本地屏蔽用户「${clean}」`,
    actionLabel: '撤销',
    onAction: () => handleUnblockUser(clean),
  });
}

function handleUnblockUser(authorName: string): void {
  const clean = authorName.trim();
  if (!clean) return;
  const nextBlocked = removeBlockedUserName(sharedPrefsState.blockedUsersLocal, clean);
  sharedPrefsState = { ...sharedPrefsState, blockedUsersLocal: nextBlocked };
  scheduleApply(MASK_FLOOR_BLOCK | MASK_HIGHLIGHT | MASK_NATIVE_AND_AD, 0);
  void patchSharedProfile({ blockedUsersLocal: nextBlocked });
  showExtToast({ text: `已取消屏蔽「${clean}」` });
}

function handleEnableAdBlock(): void {
  sharedPrefsState = { ...sharedPrefsState, adBlockEnabled: true };
  scheduleApply(MASK_NATIVE_AND_AD, 0);
  void patchSharedProfile({ adBlockEnabled: true });
  showExtToast({ text: '已开启广告屏蔽' });
}

function handleTogglePinDm(peer: DmPeerIdentity): void {
  const { next, pinned } = togglePinnedDmUser(enhancementsState.pinnedDmUsers, peer);
  enhancementsState = {
    ...enhancementsState,
    pinnedDmUsers: next,
  };
  scheduleApply(MASK_DM, 0);
  try {
    void chrome.storage.local.set({ [EXT_ENHANCEMENTS_KEY]: enhancementsState });
  } catch {
    // ignore
  }
  showExtToast({
    text: pinned ? `已置顶私信「${peer.name}」` : `已取消置顶「${peer.name}」`,
  });
}

function handleSaveUserNote(entry: {
  uid?: number;
  name: string;
  note: string;
  tone: UserNoteTone;
}): void {
  enhancementsState = {
    ...enhancementsState,
    userNotes: upsertUserNote(enhancementsState.userNotes, entry),
  };
  scheduleApply(MASK_USER_NOTES | MASK_DM, 0);
  try {
    void chrome.storage.local.set({ [EXT_ENHANCEMENTS_KEY]: enhancementsState });
  } catch {
    // ignore
  }
  showExtToast({ text: `已保存「${entry.name}」备注：${entry.note}` });
}

function handleDeleteUserNote(peer: DmPeerIdentity): void {
  enhancementsState = {
    ...enhancementsState,
    userNotes: removeUserNote(enhancementsState.userNotes, peer),
  };
  scheduleApply(MASK_USER_NOTES | MASK_DM, 0);
  try {
    void chrome.storage.local.set({ [EXT_ENHANCEMENTS_KEY]: enhancementsState });
  } catch {
    // ignore
  }
  showExtToast({ text: `已清除「${peer.name}」的本地备注` });
}

function flushEnhancements(): void {
  if (isApplying || dirtyMask === 0 || typeof document === 'undefined' || !document.body) return;
  if (document.hidden) return;

  const mask = dirtyMask;
  dirtyMask = 0;
  isApplying = true;
  try {
    ensureEnhancementStyles();

    if (mask & MASK_NATIVE_AND_AD) {
      applyAdDisplayControl(sharedPrefsState.adBlockEnabled, handleEnableAdBlock, () =>
        scheduleApply(MASK_NATIVE_AND_AD, 20)
      );
      applyNativeFullSuite(sharedPrefsState, () => scheduleApply(MASK_NATIVE_AND_AD, 0));
      applyNativeEditorSuite({
        nodeImageApiKey: sharedPrefsState.nodeImageApiKey,
        nodeImageAutoFetchKey: sharedPrefsState.nodeImageAutoFetchKey,
        nodeImageFormat: sharedPrefsState.nodeImageFormat,
        enabledThemeStickerGroups: sharedPrefsState.enabledThemeStickerGroups,
        quickReplyEnabled: enhancementsState.quickReplyEnabled,
        quickReplySnippets: enhancementsState.quickReplySnippets,
      });
    }

    if (mask & MASK_CLAUDE_FIX) {
      applyClaudeCodeFixes();
    }

    if (mask & MASK_JOIN_DAYS) {
      applyProfileJoinDays(enhancementsState.showProfileJoinDays, () =>
        scheduleApply(MASK_JOIN_DAYS | MASK_NEW_ACC, 30)
      );
    }

    if (mask & MASK_NEW_ACC) {
      applyNewAccountWarnings(
        enhancementsState.newAccountWarnEnabled,
        enhancementsState.newAccountWarnDays,
        () => scheduleApply(MASK_NEW_ACC, 30)
      );
    }

    if (mask & MASK_USER_NOTES) {
      applyUserNotes({
        enabled: enhancementsState.userNotesEnabled,
        notes: enhancementsState.userNotes,
        onSaveNote: handleSaveUserNote,
        onDeleteNote: handleDeleteUserNote,
      });
    }

    if (mask & MASK_FLOOR_BLOCK) {
      applyFloorBlockEnhancements({
        enabled: enhancementsState.floorQuickBlockEnabled,
        blockedUsers: sharedPrefsState.blockedUsersLocal,
        onBlock: handleBlockUser,
        onUnblock: handleUnblockUser,
        onRerender: () => scheduleApply(MASK_FLOOR_BLOCK, 0),
      });
    }

    if (mask & MASK_DM) {
      applyDmPinEnhancements({
        enabled: enhancementsState.dmPinEnabled,
        searchEnabled: enhancementsState.dmSearchEnabled,
        pinnedUsers: enhancementsState.pinnedDmUsers,
        userNotes: enhancementsState.userNotes,
        onTogglePin: handleTogglePinDm,
        onFilterChanged: () => scheduleApply(MASK_DM, 0),
      });
    }

    if (mask & MASK_QUICK_REPLY) {
      applyQuickReplyBars(
        enhancementsState.quickReplyEnabled,
        enhancementsState.quickReplySnippets
      );
      applyNativeEditorSuite({
        nodeImageApiKey: sharedPrefsState.nodeImageApiKey,
        nodeImageAutoFetchKey: sharedPrefsState.nodeImageAutoFetchKey,
        nodeImageFormat: sharedPrefsState.nodeImageFormat,
        enabledThemeStickerGroups: sharedPrefsState.enabledThemeStickerGroups,
        quickReplyEnabled: enhancementsState.quickReplyEnabled,
        quickReplySnippets: enhancementsState.quickReplySnippets,
      });
    }

    if (mask & MASK_HIGHLIGHT) {
      applyKeywordHighlights(
        enhancementsState.keywordHighlightsEnabled,
        enhancementsState.keywordHighlights,
        enhancementsState.keywordHighlightNavEnabled,
        () => scheduleApply(MASK_HIGHLIGHT, 0)
      );
    }
  } finally {
    isApplying = false;
  }
}

function startObserver(): void {
  if (!document.body) return;
  ensureEnhancementStyles();

  const observer = new MutationObserver((mutations) => {
    if (isApplying) return;
    let combinedMask = 0;
    for (const m of mutations) {
      combinedMask |= classifyMutationTarget(m.target);
      if (combinedMask === MASK_ALL) break;
    }
    if (combinedMask !== 0) {
      scheduleApply(combinedMask, 100);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && dirtyMask !== 0) {
      scheduleApply(dirtyMask, 30);
    }
  });

  window.addEventListener(USER_META_SEEDED_EVENT, () => {
    scheduleApply(MASK_JOIN_DAYS | MASK_NEW_ACC, 40);
  });

  scheduleApply(MASK_ALL, 60);
}

export function installRuntimeEnhancements(): void {
  if (installed) return;
  installed = true;

  try {
    chrome.storage.local.get([EXT_ENHANCEMENTS_KEY, SHARED_PROFILE_KEY], (data) => {
      if (chrome.runtime.lastError || !data) return;
      enhancementsState = normalizeExtEnhancements(data[EXT_ENHANCEMENTS_KEY]);
      sharedPrefsState = parseSharedPrefsSnapshot(data[SHARED_PROFILE_KEY]);
      scheduleApply(MASK_ALL, 20);
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      let nextMask = 0;
      if (changes[EXT_ENHANCEMENTS_KEY]) {
        enhancementsState = normalizeExtEnhancements(changes[EXT_ENHANCEMENTS_KEY].newValue);
        nextMask |= MASK_ALL;
      }
      if (changes[SHARED_PROFILE_KEY]) {
        sharedPrefsState = parseSharedPrefsSnapshot(changes[SHARED_PROFILE_KEY].newValue);
        nextMask |= MASK_FLOOR_BLOCK | MASK_HIGHLIGHT | MASK_NATIVE_AND_AD;
      }
      if (nextMask !== 0) {
        scheduleApply(nextMask, 20);
      }
    });
  } catch {
    // ignore outside extension context
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
}
