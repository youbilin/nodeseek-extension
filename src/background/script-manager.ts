/* ==========================================================================
   Dynamic Content-Script Manager (`chrome.scripting.registerContentScripts`)

   Guarantees:
     - Only ONE active theme bundle is registered at any time (O(1) overhead).
     - Registered with `runAt: 'document_start'`, `world: 'ISOLATED'`,
       `persistAcrossSessions: true` so Zero-FOUC works even when the MV3
       Service Worker is asleep.
     - Excluded auth / Cloudflare Turnstile paths are enforced at browser level.
     - Switching theme reloads ONLY the focused NodeSeek tab after checking
       for an active unsaved composer input.
     - Provides active tab connection status, quick focus/open NodeSeek,
       live color-mode broadcast, and safe bulk reload of all NodeSeek tabs.
   ========================================================================== */

import {
  UPSTREAM_EXCLUDED_PATHS,
  UPSTREAM_ORIGINS,
  UPSTREAM_THEMES,
} from '../shared/generated-catalog';
import type { ExtSettings } from '../shared/ext-settings';
import type {
  CheckDirtyComposerMessage,
  CheckDirtyComposerResponse,
  ExtColorMode,
  GetTabStatusResponse,
  PingTabMessage,
  PingTabResponse,
  ReloadAllTabsResponse,
  SwitchActionResponse,
} from '../shared/protocol';

const ACTIVE_THEME_SCRIPT_ID = 'ns-ext-active-theme';
const SHARED_ENHANCEMENTS_SCRIPT_ID = 'ns-ext-enhancements';
const LEGACY_NATIVE_SCRIPT_ID = 'ns-ext-native-enhancements';
const SHARED_ENHANCEMENTS_BUNDLE_PATH = 'enhancements.js';

function buildMatches(): string[] {
  return UPSTREAM_ORIGINS.map((origin) => `${origin.replace(/\/+$/, '')}/*`);
}

function buildExcludeMatches(): string[] {
  const patterns: string[] = [];
  for (const origin of UPSTREAM_ORIGINS) {
    const base = origin.replace(/\/+$/, '');
    for (const pathPrefix of UPSTREAM_EXCLUDED_PATHS) {
      patterns.push(`${base}${pathPrefix}*`);
    }
  }
  return patterns;
}

async function upsertSingleScript(
  existing: chrome.scripting.RegisteredContentScript | undefined,
  desired: chrome.scripting.RegisteredContentScript
): Promise<void> {
  if (existing) {
    const sameJs =
      existing.js?.length === desired.js?.length &&
      (existing.js ?? []).every((j, i) => j === desired.js?.[i]);
    const sameMatches =
      existing.matches?.length === desired.matches?.length &&
      (existing.matches ?? []).every((m, i) => m === desired.matches?.[i]);
    const sameExcludes =
      (existing.excludeMatches?.length ?? 0) === (desired.excludeMatches?.length ?? 0) &&
      (existing.excludeMatches ?? []).every((m, i) => m === desired.excludeMatches?.[i]);
    if (sameJs && sameMatches && sameExcludes && existing.runAt === desired.runAt) {
      return;
    }
    try {
      await chrome.scripting.updateContentScripts([desired]);
      return;
    } catch {
      await chrome.scripting.unregisterContentScripts({ ids: [desired.id] });
    }
  }
  await chrome.scripting.registerContentScripts([desired]);
}

/**
 * Atomically aligns Chrome's registered dynamic content scripts with `ExtSettings`:
 *   - `ns-ext-active-theme`: mounts ONLY the selected theme bundle at `document_start`
 *     when `settings.enabled === true`.
 *   - `ns-ext-enhancements`: mounts the single shared `enhancements.js` bundle at
 *     `document_idle` whenever `settings.enabled || settings.nativeEnhancementsEnabled`
 *     (eliminating ~240 kB of duplicated enhancement code across the 4 theme bundles).
 */
export async function syncRegisteredThemeScript(settings: ExtSettings): Promise<void> {
  const existingList = await chrome.scripting.getRegisteredContentScripts({
    ids: [ACTIVE_THEME_SCRIPT_ID, SHARED_ENHANCEMENTS_SCRIPT_ID, LEGACY_NATIVE_SCRIPT_ID],
  });
  const existingTheme = existingList.find((s) => s.id === ACTIVE_THEME_SCRIPT_ID);
  const existingShared = existingList.find((s) => s.id === SHARED_ENHANCEMENTS_SCRIPT_ID);
  const existingLegacy = existingList.find((s) => s.id === LEGACY_NATIVE_SCRIPT_ID);

  if (existingLegacy) {
    await chrome.scripting.unregisterContentScripts({ ids: [LEGACY_NATIVE_SCRIPT_ID] });
  }

  const matches = buildMatches();
  const excludeMatches = buildExcludeMatches();

  // 1. Shared enhancements slot (active in theme mode OR native enhancements mode)
  const shouldMountEnhancements = settings.enabled || settings.nativeEnhancementsEnabled;
  if (shouldMountEnhancements) {
    await upsertSingleScript(existingShared, {
      id: SHARED_ENHANCEMENTS_SCRIPT_ID,
      matches,
      excludeMatches,
      js: [SHARED_ENHANCEMENTS_BUNDLE_PATH],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
  } else if (existingShared) {
    await chrome.scripting.unregisterContentScripts({ ids: [SHARED_ENHANCEMENTS_SCRIPT_ID] });
  }

  // 2. Active theme slot
  if (!settings.enabled) {
    if (existingTheme) {
      await chrome.scripting.unregisterContentScripts({ ids: [ACTIVE_THEME_SCRIPT_ID] });
    }
    return;
  }

  const theme =
    UPSTREAM_THEMES.find((t) => t.id === settings.activeThemeId) ?? UPSTREAM_THEMES[0];
  if (!theme) return;

  await upsertSingleScript(existingTheme, {
    id: ACTIVE_THEME_SCRIPT_ID,
    matches,
    excludeMatches,
    js: [theme.bundleRelPath],
    runAt: 'document_start',
    world: 'ISOLATED',
    persistAcrossSessions: true,
  });
}

function isNodeSeekUrl(url?: string): boolean {
  if (!url) return false;
  return UPSTREAM_ORIGINS.some((origin) => url.startsWith(origin));
}

function isExcludedNodeSeekUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return UPSTREAM_EXCLUDED_PATHS.some((prefix) => parsed.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

async function queryActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

async function queryActiveNodeSeekTab(): Promise<chrome.tabs.Tab | null> {
  const tab = await queryActiveTab();
  if (!tab?.id || !isNodeSeekUrl(tab.url)) return null;
  return tab;
}

async function checkTabDirtyComposer(tabId: number): Promise<CheckDirtyComposerResponse | null> {
  try {
    const msg: CheckDirtyComposerMessage = { type: 'NS_EXT_CHECK_DIRTY_COMPOSER' };
    const check = (await chrome.tabs.sendMessage(tabId, msg)) as
      | CheckDirtyComposerResponse
      | undefined;
    return check ?? null;
  } catch {
    return null;
  }
}

/**
 * Reports live connection status of the currently focused browser tab plus the
 * number of open NodeSeek tabs across windows.
 */
export async function getActiveTabStatus(settings: ExtSettings): Promise<GetTabStatusResponse> {
  const [activeTab, allNsTabs] = await Promise.all([
    queryActiveTab(),
    chrome.tabs.query({ url: buildMatches() }),
  ]);
  const openNodeSeekTabs = allNsTabs.length;

  if (!activeTab?.id || !isNodeSeekUrl(activeTab.url)) {
    return { status: 'non-nodeseek', openNodeSeekTabs };
  }

  if (isExcludedNodeSeekUrl(activeTab.url)) {
    return {
      status: 'excluded',
      activeTabUrl: activeTab.url,
      openNodeSeekTabs,
    };
  }

  if (!settings.enabled) {
    let mountedThemeId: string | undefined;
    if (settings.nativeEnhancementsEnabled) {
      try {
        const ping: PingTabMessage = { type: 'NS_EXT_PING' };
        const resp = (await chrome.tabs.sendMessage(activeTab.id, ping)) as
          | PingTabResponse
          | undefined;
        if (resp?.ok) mountedThemeId = resp.themeId;
      } catch {
        // Native page not yet refreshed after enabling native enhancements
      }
    }
    return {
      status: 'paused',
      activeTabUrl: activeTab.url,
      mountedThemeId,
      openNodeSeekTabs,
    };
  }

  try {
    const ping: PingTabMessage = { type: 'NS_EXT_PING' };
    const resp = (await chrome.tabs.sendMessage(activeTab.id, ping)) as
      | PingTabResponse
      | undefined;
    if (resp?.ok) {
      return {
        status: 'connected',
        activeTabUrl: activeTab.url,
        mountedThemeId: resp.themeId,
        openNodeSeekTabs,
      };
    }
  } catch {
    // Tab was opened before extension install/reload and hasn't refreshed yet
  }

  return {
    status: 'unmounted',
    activeTabUrl: activeTab.url,
    openNodeSeekTabs,
  };
}

/**
 * Focuses an existing NodeSeek tab if one is open, or opens a new NodeSeek tab.
 */
export async function openOrFocusNodeSeekTab(): Promise<{ ok: true; tabId?: number }> {
  const tabs = await chrome.tabs.query({ url: buildMatches() });
  const existing = tabs.find((t) => typeof t.id === 'number');
  if (existing?.id) {
    await chrome.tabs.update(existing.id, { active: true });
    if (typeof existing.windowId === 'number') {
      try {
        await chrome.windows.update(existing.windowId, { focused: true });
      } catch {
        // ignore window focus errors
      }
    }
    return { ok: true, tabId: existing.id };
  }
  const created = await chrome.tabs.create({ url: 'https://www.nodeseek.com/' });
  return { ok: true, tabId: created.id };
}

/**
 * Reloads ONLY the currently focused NodeSeek tab after checking for an
 * unsaved composer input (unless `forceReload` is explicitly confirmed).
 * Background NodeSeek tabs naturally pick up the new theme on next refresh.
 */
export async function reloadActiveNodeSeekTabSafely(
  forceReload = false
): Promise<SwitchActionResponse> {
  const activeTab = await queryActiveNodeSeekTab();
  if (!activeTab?.id) {
    return { ok: true };
  }

  if (!forceReload) {
    const check = await checkTabDirtyComposer(activeTab.id);
    if (check?.dirty) {
      return {
        ok: true,
        blockedByDirtyComposer: true,
        error: check.reason || '当前页面有未提交的输入内容',
      };
    }
  }

  await chrome.tabs.reload(activeTab.id);
  return { ok: true, reloadedTabId: activeTab.id };
}

/**
 * Safely reloads all open non-excluded NodeSeek tabs, skipping tabs that have
 * unsaved reply/post drafts unless `forceReload` is true.
 */
export async function reloadAllNodeSeekTabsSafely(
  forceReload = false
): Promise<ReloadAllTabsResponse> {
  const tabs = await chrome.tabs.query({ url: buildMatches() });
  const eligible = tabs.filter(
    (t): t is chrome.tabs.Tab & { id: number } =>
      typeof t.id === 'number' && !isExcludedNodeSeekUrl(t.url)
  );

  let reloadedCount = 0;
  let skippedDirtyCount = 0;

  for (const tab of eligible) {
    if (!forceReload) {
      const check = await checkTabDirtyComposer(tab.id);
      if (check?.dirty) {
        skippedDirtyCount += 1;
        continue;
      }
    }
    try {
      await chrome.tabs.reload(tab.id);
      reloadedCount += 1;
    } catch {
      // ignore closed tabs
    }
  }

  return {
    ok: true,
    reloadedCount,
    skippedDirtyCount,
    totalTabs: eligible.length,
  };
}

/**
 * Pushes a live color-mode change to all open NodeSeek tabs without reloading.
 */
export async function broadcastColorModeToNodeSeekTabs(
  mode: ExtColorMode,
  excludeTabId?: number
): Promise<void> {
  const tabs = await chrome.tabs.query({ url: buildMatches() });
  await Promise.allSettled(
    tabs
      .filter(
        (t): t is chrome.tabs.Tab & { id: number } =>
          typeof t.id === 'number' && t.id !== excludeTabId
      )
      .map((tab) =>
        chrome.tabs.sendMessage(tab.id, {
          type: 'NS_EXT_APPLY_COLOR_MODE',
          payload: { mode },
        })
      )
  );
}
