/* ==========================================================================
   MV3 Background Service Worker Entrypoint
   ========================================================================== */

import {
  EXT_SETTINGS_KEY,
  loadExtSettings,
  normalizeExtSettings,
  saveExtSettings,
} from '../shared/ext-settings';
import { saveSharedProfile } from '../shared/preferences-store';
import type { ExtRuntimeMessage, SwitchActionResponse } from '../shared/protocol';
import {
  pollUnreadBadgeNow,
  syncBadgeAlarm,
  UNREAD_BADGE_ALARM,
} from './badge-poller';
import {
  broadcastColorModeToNodeSeekTabs,
  getActiveTabStatus,
  openOrFocusNodeSeekTab,
  reloadActiveNodeSeekTabSafely,
  reloadAllNodeSeekTabsSafely,
  syncRegisteredThemeScript,
} from './script-manager';
import { handleNodeImageFetchKey, handleProxyXhr } from './xhr-proxy';

async function configureSidePanelBehavior(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch {
    // Older Chromium fallback
  }
}

async function initializeExtensionState(): Promise<void> {
  await configureSidePanelBehavior();
  const settings = await loadExtSettings();
  await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: settings });
  await syncRegisteredThemeScript(settings);
  await syncBadgeAlarm(settings);
}

void configureSidePanelBehavior();

chrome.runtime.onInstalled.addListener(() => {
  void initializeExtensionState();
});

chrome.runtime.onStartup.addListener(() => {
  void initializeExtensionState();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UNREAD_BADGE_ALARM) {
    void pollUnreadBadgeNow();
  }
});

chrome.commands.onCommand.addListener((command) => {
  void (async () => {
    const settings = await loadExtSettings();
    if (command === 'toggle-master-switch') {
      const next = await saveExtSettings({ enabled: !settings.enabled });
      await syncRegisteredThemeScript(next);
      await reloadActiveNodeSeekTabSafely(false);
    } else if (command === 'toggle-color-mode') {
      const nextMode = settings.colorMode === 'dark' ? 'light' : 'dark';
      await saveExtSettings({ colorMode: nextMode });
      await saveSharedProfile({ theme: nextMode });
      await broadcastColorModeToNodeSeekTabs(nextMode);
    }
  })();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[EXT_SETTINGS_KEY]) return;
  const prev = normalizeExtSettings(changes[EXT_SETTINGS_KEY].oldValue);
  const next = normalizeExtSettings(changes[EXT_SETTINGS_KEY].newValue);
  if (
    prev.badgePollingEnabled !== next.badgePollingEnabled ||
    prev.badgePollMinutes !== next.badgePollMinutes
  ) {
    void syncBadgeAlarm(next);
  }
});

function replyAsync<T>(
  work: () => Promise<T>,
  sendResponse: (response: T | { ok: false; error: string }) => void
): boolean {
  void work()
    .then(sendResponse)
    .catch((err) => {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  return true;
}

chrome.runtime.onMessage.addListener(
  (message: ExtRuntimeMessage, sender, sendResponse): boolean => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'NS_EXT_XHR') {
      return replyAsync(() => handleProxyXhr(message, sender), sendResponse);
    }

    if (message.type === 'NS_EXT_NODEIMAGE_FETCH_KEY') {
      return replyAsync(() => handleNodeImageFetchKey(sender), sendResponse);
    }

    if (message.type === 'NS_EXT_SWITCH_THEME') {
      return replyAsync(async (): Promise<SwitchActionResponse> => {
        const next = await saveExtSettings({
          enabled: true,
          activeThemeId: message.payload.themeId,
        });
        await syncRegisteredThemeScript(next);
        return reloadActiveNodeSeekTabSafely(Boolean(message.payload.forceReload));
      }, sendResponse);
    }

    if (message.type === 'NS_EXT_TOGGLE_ENABLED') {
      return replyAsync(async (): Promise<SwitchActionResponse> => {
        const next = await saveExtSettings({ enabled: message.payload.enabled });
        await syncRegisteredThemeScript(next);
        return reloadActiveNodeSeekTabSafely(Boolean(message.payload.forceReload));
      }, sendResponse);
    }

    if (message.type === 'NS_EXT_SET_COLOR_MODE') {
      return replyAsync(async () => {
        const mode = message.payload.mode;
        await saveExtSettings({ colorMode: mode });
        await saveSharedProfile({ theme: mode });
        const excludeTabId = message.payload.sourceTabId ?? sender.tab?.id;
        await broadcastColorModeToNodeSeekTabs(mode, excludeTabId);
        return { ok: true };
      }, sendResponse);
    }

    if (message.type === 'NS_EXT_RELOAD_ACTIVE_TAB') {
      return replyAsync(
        () => reloadActiveNodeSeekTabSafely(Boolean(message.payload?.forceReload)),
        sendResponse
      );
    }

    if (message.type === 'NS_EXT_RELOAD_ALL_TABS') {
      return replyAsync(
        () => reloadAllNodeSeekTabsSafely(Boolean(message.payload?.forceReload)),
        sendResponse
      );
    }

    if (message.type === 'NS_EXT_GET_TAB_STATUS') {
      return replyAsync(async () => {
        const settings = await loadExtSettings();
        return getActiveTabStatus(settings);
      }, sendResponse);
    }

    if (message.type === 'NS_EXT_OPEN_OR_FOCUS_NODESEEK') {
      return replyAsync(() => openOrFocusNodeSeekTab(), sendResponse);
    }

    if (message.type === 'NS_EXT_SYNC_RUNTIME_STATE') {
      return replyAsync(async () => {
        const settings = await loadExtSettings();
        await syncRegisteredThemeScript(settings);
        await syncBadgeAlarm(settings);
        await broadcastColorModeToNodeSeekTabs(settings.colorMode);
        return { ok: true };
      }, sendResponse);
    }

    return false;
  }
);
