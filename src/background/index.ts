/* ==========================================================================
   MV3 Background Service Worker Entrypoint
   ========================================================================== */

import { WEBDAV_CONFIG_KEY } from '../shared/cloud-sync';
import {
  EXT_ENHANCEMENTS_KEY,
  loadExtEnhancements,
  normalizeExtEnhancements,
} from '../shared/ext-enhancements';
import {
  EXT_SETTINGS_KEY,
  loadExtSettings,
  normalizeExtSettings,
  saveExtSettings,
} from '../shared/ext-settings';
import {
  saveSharedProfile,
  SHARED_CUSTOM_STICKERS_KEY,
  SHARED_PROFILE_KEY,
} from '../shared/preferences-store';
import type { ExtRuntimeMessage, SwitchActionResponse } from '../shared/protocol';
import {
  pollUnreadBadgeNow,
  syncBadgeAlarm,
  UNREAD_BADGE_ALARM,
} from './badge-poller';
import { handleContextMenuClick, registerNodeSeekContextMenus } from './context-menus';
import {
  handleRadarNotificationClick,
  KEYWORD_RADAR_ALARM,
  pollKeywordRadarNow,
  syncKeywordRadarAlarm,
} from './keyword-radar';
import {
  broadcastColorModeToNodeSeekTabs,
  getActiveTabStatus,
  openOrFocusNodeSeekTab,
  reloadActiveNodeSeekTabSafely,
  reloadAllNodeSeekTabsSafely,
  syncRegisteredThemeScript,
} from './script-manager';
import {
  fetchLiveExchangeRates,
  handleSyncStorageChanged,
  handleWebDavAction,
  pullFromCloudSync,
  pushToCloudSync,
  runScheduledWebDavBackup,
  scheduleAutoCloudSyncPush,
  syncWebDavBackupAlarm,
  WEBDAV_AUTO_BACKUP_ALARM,
} from './sync-manager';
import { handleNodeImageFetchKey, handleProxyXhr } from './xhr-proxy';

const WHATS_NEW_KEY = 'ns_ext_whats_new_v1';
const ONBOARDING_KEY = 'ns_ext_onboarding_v1';

async function configureSidePanelBehavior(): Promise<void> {
  try {
    await chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true });
  } catch {
    // Older Chromium / Firefox fallback
  }
}

// Firefox MV3 fallback: clicking the toolbar icon toggles `sidebar_action`
chrome.action?.onClicked?.addListener(() => {
  const g = globalThis as unknown as {
    browser?: { sidebarAction?: { toggle?: () => Promise<void> | void } };
    chrome?: { sidebarAction?: { toggle?: () => Promise<void> | void } };
  };
  const sidebar = g.browser?.sidebarAction ?? g.chrome?.sidebarAction;
  if (sidebar?.toggle) {
    try {
      void sidebar.toggle();
    } catch {
      // ignore
    }
  }
});

async function initializeExtensionState(): Promise<void> {
  await configureSidePanelBehavior();
  const [settings, enhancements] = await Promise.all([loadExtSettings(), loadExtEnhancements()]);
  await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: settings });
  await syncRegisteredThemeScript(settings);
  await syncBadgeAlarm(settings);
  await syncKeywordRadarAlarm(enhancements);
  await syncWebDavBackupAlarm();
  await registerNodeSeekContextMenus();
}

void configureSidePanelBehavior();

chrome.runtime.onInstalled.addListener((details) => {
  void initializeExtensionState();
  if (details.reason === 'install') {
    void chrome.storage.local.set({
      [ONBOARDING_KEY]: { dismissed: false, installedAt: Date.now() },
    });
  } else if (details.reason === 'update') {
    const currentVersion = chrome.runtime.getManifest().version;
    if (details.previousVersion && details.previousVersion !== currentVersion) {
      void chrome.storage.local.set({
        [WHATS_NEW_KEY]: {
          version: currentVersion,
          previousVersion: details.previousVersion,
          updatedAt: Date.now(),
          dismissed: false,
        },
      });
    }
  }
});

chrome.runtime.onStartup.addListener(() => {
  void initializeExtensionState();
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  void handleContextMenuClick(info, tab);
});

chrome.notifications?.onClicked.addListener((notificationId) => {
  handleRadarNotificationClick(notificationId);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UNREAD_BADGE_ALARM) {
    void pollUnreadBadgeNow();
  } else if (alarm.name === KEYWORD_RADAR_ALARM) {
    void pollKeywordRadarNow(false);
  } else if (alarm.name === WEBDAV_AUTO_BACKUP_ALARM) {
    void runScheduledWebDavBackup();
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
  if (areaName === 'sync') {
    void handleSyncStorageChanged(changes);
    return;
  }
  if (areaName !== 'local') return;

  if (changes[EXT_SETTINGS_KEY]) {
    const prev = normalizeExtSettings(changes[EXT_SETTINGS_KEY].oldValue);
    const next = normalizeExtSettings(changes[EXT_SETTINGS_KEY].newValue);
    if (
      prev.badgePollingEnabled !== next.badgePollingEnabled ||
      prev.badgePollMinutes !== next.badgePollMinutes
    ) {
      void syncBadgeAlarm(next);
    }
    if (prev.nativeEnhancementsEnabled !== next.nativeEnhancementsEnabled) {
      void syncRegisteredThemeScript(next);
    }
  }

  if (changes[EXT_ENHANCEMENTS_KEY]) {
    const prevEnh = normalizeExtEnhancements(changes[EXT_ENHANCEMENTS_KEY].oldValue);
    const nextEnh = normalizeExtEnhancements(changes[EXT_ENHANCEMENTS_KEY].newValue);
    if (
      prevEnh.keywordRadarEnabled !== nextEnh.keywordRadarEnabled ||
      prevEnh.keywordRadarMinutes !== nextEnh.keywordRadarMinutes ||
      prevEnh.keywordWatchlist.length !== nextEnh.keywordWatchlist.length
    ) {
      void syncKeywordRadarAlarm(nextEnh);
    }
  }

  if (changes[WEBDAV_CONFIG_KEY]) {
    void syncWebDavBackupAlarm();
  }

  if (
    changes[EXT_SETTINGS_KEY] ||
    changes[SHARED_PROFILE_KEY] ||
    changes[EXT_ENHANCEMENTS_KEY] ||
    changes[SHARED_CUSTOM_STICKERS_KEY]
  ) {
    scheduleAutoCloudSyncPush();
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

    if (message.type === 'NS_EXT_CLOUD_SYNC_PUSH') {
      return replyAsync(() => pushToCloudSync(), sendResponse);
    }

    if (message.type === 'NS_EXT_CLOUD_SYNC_PULL') {
      return replyAsync(
        () => pullFromCloudSync(message.payload?.mode ?? 'merge'),
        sendResponse
      );
    }

    if (message.type === 'NS_EXT_WEBDAV_ACTION') {
      return replyAsync(
        () => handleWebDavAction(message.payload.action, message.payload.mode ?? 'merge'),
        sendResponse
      );
    }

    if (message.type === 'NS_EXT_RADAR_POLL_NOW') {
      return replyAsync(() => pollKeywordRadarNow(true), sendResponse);
    }

    if (message.type === 'NS_EXT_FETCH_EXCHANGE_RATES') {
      return replyAsync(() => fetchLiveExchangeRates(), sendResponse);
    }

    if (message.type === 'NS_EXT_RESTORE_PURE_NATIVE') {
      return replyAsync(async (): Promise<SwitchActionResponse> => {
        const next = await saveExtSettings({
          enabled: false,
          nativeEnhancementsEnabled: false,
        });
        await syncRegisteredThemeScript(next);
        return reloadActiveNodeSeekTabSafely(false);
      }, sendResponse);
    }

    return false;
  }
);
