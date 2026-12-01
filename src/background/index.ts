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
  reloadActiveNodeSeekTabSafely,
  syncRegisteredThemeScript,
} from './script-manager';
import { handleProxyXhr } from './xhr-proxy';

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
  const next = normalizeExtSettings(changes[EXT_SETTINGS_KEY].newValue);
  void syncBadgeAlarm(next);
});

chrome.runtime.onMessage.addListener(
  (message: ExtRuntimeMessage, sender, sendResponse): boolean => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'NS_EXT_XHR') {
      void handleProxyXhr(message, sender).then(sendResponse);
      return true;
    }

    if (message.type === 'NS_EXT_SWITCH_THEME') {
      void (async (): Promise<SwitchActionResponse> => {
        const next = await saveExtSettings({
          enabled: true,
          activeThemeId: message.payload.themeId,
        });
        await syncRegisteredThemeScript(next);
        return reloadActiveNodeSeekTabSafely(Boolean(message.payload.forceReload));
      })().then(sendResponse);
      return true;
    }

    if (message.type === 'NS_EXT_TOGGLE_ENABLED') {
      void (async (): Promise<SwitchActionResponse> => {
        const next = await saveExtSettings({ enabled: message.payload.enabled });
        await syncRegisteredThemeScript(next);
        return reloadActiveNodeSeekTabSafely(Boolean(message.payload.forceReload));
      })().then(sendResponse);
      return true;
    }

    if (message.type === 'NS_EXT_SET_COLOR_MODE') {
      void (async () => {
        await saveExtSettings({ colorMode: message.payload.mode });
        await saveSharedProfile({ theme: message.payload.mode });
        await broadcastColorModeToNodeSeekTabs(message.payload.mode);
        return { ok: true };
      })().then(sendResponse);
      return true;
    }

    if (message.type === 'NS_EXT_RELOAD_ACTIVE_TAB') {
      void reloadActiveNodeSeekTabSafely(Boolean(message.payload?.forceReload)).then(sendResponse);
      return true;
    }

    return false;
  }
);
