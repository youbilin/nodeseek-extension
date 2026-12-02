/* ==========================================================================
   Extension-Level Settings Schema & Persistence Helpers
   ========================================================================== */

import { DEFAULT_THEME_ID, UPSTREAM_THEMES } from './generated-catalog';
import type { ExtColorMode } from './protocol';

export const EXT_SETTINGS_KEY = 'ns_ext_settings_v1';

export interface ExtSettings {
  /** Master switch: false unregisters all theme content scripts (native NodeSeek). */
  enabled: boolean;
  /** Active upstream theme id (e.g. 'apple-ui', 'modern-board', 'tg', 'claude-code'). */
  activeThemeId: string;
  /** Extension-level preferred color mode synchronized to active tabs. */
  colorMode: ExtColorMode;
  /**
   * When true, non-visual user assets (read map, reading history, drafts,
   * daily check-in status, NodeImage API key, keyword/user filters) are shared
   * transparently across all themes.
   */
  syncSharedData: boolean;
  /** Optional background unread badge polling via chrome.alarms. */
  badgePollingEnabled: boolean;
  /** Unread badge poll interval in minutes (minimum 3 min to respect site rate limits). */
  badgePollMinutes: number;
  /** Keep lightweight extension enhancements (highlights, user notes, floor block, DM pin) active when theme master switch is OFF. */
  nativeEnhancementsEnabled: boolean;
  /** Optional automatic cross-device sync via chrome.storage.sync for lightweight preferences. */
  cloudSyncEnabled: boolean;
}

export const DEFAULT_EXT_SETTINGS: ExtSettings = {
  enabled: true,
  activeThemeId: DEFAULT_THEME_ID,
  colorMode: 'auto',
  syncSharedData: true,
  badgePollingEnabled: false,
  badgePollMinutes: 5,
  nativeEnhancementsEnabled: true,
  cloudSyncEnabled: false,
};

function isValidThemeId(id: unknown): id is string {
  return typeof id === 'string' && UPSTREAM_THEMES.some((t) => t.id === id);
}

export function normalizeExtSettings(raw: unknown): ExtSettings {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Partial<ExtSettings>)
      : {};

  const colorMode: ExtColorMode =
    input.colorMode === 'light' || input.colorMode === 'dark' || input.colorMode === 'auto'
      ? input.colorMode
      : DEFAULT_EXT_SETTINGS.colorMode;

  const pollRaw = Number(input.badgePollMinutes);
  const badgePollMinutes = Number.isFinite(pollRaw)
    ? Math.max(3, Math.min(60, Math.round(pollRaw)))
    : DEFAULT_EXT_SETTINGS.badgePollMinutes;

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_EXT_SETTINGS.enabled,
    activeThemeId: isValidThemeId(input.activeThemeId)
      ? input.activeThemeId
      : DEFAULT_EXT_SETTINGS.activeThemeId,
    colorMode,
    syncSharedData:
      typeof input.syncSharedData === 'boolean'
        ? input.syncSharedData
        : DEFAULT_EXT_SETTINGS.syncSharedData,
    badgePollingEnabled: Boolean(input.badgePollingEnabled),
    badgePollMinutes,
    nativeEnhancementsEnabled:
      typeof input.nativeEnhancementsEnabled === 'boolean'
        ? input.nativeEnhancementsEnabled
        : DEFAULT_EXT_SETTINGS.nativeEnhancementsEnabled,
    cloudSyncEnabled: Boolean(input.cloudSyncEnabled),
  };
}

export async function loadExtSettings(): Promise<ExtSettings> {
  const data = await chrome.storage.local.get(EXT_SETTINGS_KEY);
  return normalizeExtSettings(data[EXT_SETTINGS_KEY]);
}

export async function saveExtSettings(patch: Partial<ExtSettings>): Promise<ExtSettings> {
  const current = await loadExtSettings();
  const next = normalizeExtSettings({ ...current, ...patch });
  await chrome.storage.local.set({ [EXT_SETTINGS_KEY]: next });
  return next;
}
