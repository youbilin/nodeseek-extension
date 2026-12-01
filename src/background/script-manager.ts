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
  SwitchActionResponse,
} from '../shared/protocol';

const ACTIVE_THEME_SCRIPT_ID = 'ns-ext-active-theme';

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

/**
 * Atomically aligns Chrome's registered dynamic content script with the
 * current `ExtSettings`.
 */
export async function syncRegisteredThemeScript(settings: ExtSettings): Promise<void> {
  const existing = await chrome.scripting.getRegisteredContentScripts({
    ids: [ACTIVE_THEME_SCRIPT_ID],
  });

  if (existing.length > 0) {
    await chrome.scripting.unregisterContentScripts({ ids: [ACTIVE_THEME_SCRIPT_ID] });
  }

  if (!settings.enabled) {
    return;
  }

  const theme =
    UPSTREAM_THEMES.find((t) => t.id === settings.activeThemeId) ?? UPSTREAM_THEMES[0];
  if (!theme) return;

  await chrome.scripting.registerContentScripts([
    {
      id: ACTIVE_THEME_SCRIPT_ID,
      matches: buildMatches(),
      excludeMatches: buildExcludeMatches(),
      js: [theme.bundleRelPath],
      runAt: 'document_start',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    },
  ]);
}

function isNodeSeekUrl(url?: string): boolean {
  if (!url) return false;
  return UPSTREAM_ORIGINS.some((origin) => url.startsWith(origin));
}

async function queryActiveNodeSeekTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.id || !isNodeSeekUrl(tab.url)) return null;
  return tab;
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
    try {
      const msg: CheckDirtyComposerMessage = { type: 'NS_EXT_CHECK_DIRTY_COMPOSER' };
      const check = (await chrome.tabs.sendMessage(
        activeTab.id,
        msg
      )) as CheckDirtyComposerResponse | undefined;
      if (check?.dirty) {
        return {
          ok: true,
          blockedByDirtyComposer: true,
          error: check.reason || '当前页面有未提交的输入内容',
        };
      }
    } catch {
      // Content script not mounted on this tab (e.g. previously disabled / excluded page)
    }
  }

  await chrome.tabs.reload(activeTab.id);
  return { ok: true, reloadedTabId: activeTab.id };
}

/**
 * Pushes a live color-mode change to all open NodeSeek tabs without reloading.
 */
export async function broadcastColorModeToNodeSeekTabs(mode: ExtColorMode): Promise<void> {
  const tabs = await chrome.tabs.query({ url: buildMatches() });
  await Promise.allSettled(
    tabs
      .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number')
      .map((tab) =>
        chrome.tabs.sendMessage(tab.id, {
          type: 'NS_EXT_APPLY_COLOR_MODE',
          payload: { mode },
        })
      )
  );
}
