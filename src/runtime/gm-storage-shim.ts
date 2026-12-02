/* ==========================================================================
   Dual-Layer Storage Shim (`GM_getValue` / `GM_setValue` / `GM_deleteValue`)

   Design:
     1. Synchronous read fast-path backed by page `localStorage` mirror +
        in-memory cache, guaranteeing 0ms synchronous `loadSettings()` inside
        upstream `prepaint.ts` at `document_start` (Zero-FOUC).
     2. Authoritative persistence in `chrome.storage.local` with bidirectional
        reconciliation across `www.nodeseek.com`, `nodeseek.com`, and Side Panel.
     3. Clean Partition merge + Diff-Safe Writeback:
        - All 20 shared `ThemeBaseSettings` fields live in `ns_ext_shared_profile_v1`
          and merge into every theme's `*_settings_v1`.
        - When an in-page theme writes `*_settings_v1`, ONLY fields that actually
          changed relative to the last merged snapshot are persisted back to
          `ns_ext_shared_profile_v1`, preventing stale page state from ever
          clobbering newer Side Panel edits.
        - `chrome.storage.onChanged` immediately dispatches `ns-ext:settings-sync`
          and `ns-ext:claude-prefs-sync` so all 4 themes update in 0ms without reload.
     4. Master Switch & Color Mode Coherence:
        - In-page `theme` toggles immediately sync to `EXT_SETTINGS_KEY` and
          broadcast to all other open NodeSeek tabs + Side Panel.
        - Turning `enabled: false` inside a page's native SettingsModal forwards
          to `NS_EXT_TOGGLE_ENABLED` so Side Panel & registered scripts stay aligned.
   ========================================================================== */

import { EXT_ENHANCEMENTS_KEY } from '../shared/ext-enhancements';
import { EXT_SETTINGS_KEY } from '../shared/ext-settings';
import {
  CLAUDE_PREFS_STORAGE_KEY,
  SHARED_ASSET_SUFFIXES,
  SHARED_PROFILE_KEY,
  SHARED_SETTINGS_FIELDS,
} from '../shared/preferences-store';
import type { ExtColorMode } from '../shared/protocol';

const MIRROR_PREFIX = '__ns_ext_gm__:';
const MAX_LOCAL_MIRROR_ENTRY_CHARS = 256 * 1024;
export const SETTINGS_SYNC_EVENT = 'ns-ext:settings-sync';
export const CLAUDE_PREFS_SYNC_EVENT = 'ns-ext:claude-prefs-sync';
export const CUSTOM_STICKERS_SYNC_EVENT = 'ns-ext:custom-stickers-sync';

const memoryCache = new Map<string, unknown>();
const serializedMirrorCache = new Map<string, string>();
const lastMergedSnapshots = new Map<string, Record<string, unknown>>();
let syncSharedDataEnabled = true;

function getActiveStoragePrefix(): string {
  try {
    return typeof __NS_THEME_STORAGE_PREFIX__ === 'string' ? __NS_THEME_STORAGE_PREFIX__ : '';
  } catch {
    return '';
  }
}

/**
 * Only keys belonging to the currently mounted theme or extension shared state
 * should be hydrated/mirrored into this tab's memory & localStorage.
 * Prevents loading/duplicating other themes' settings, sessions, or large maps.
 */
function isRelevantStorageKey(key: string): boolean {
  if (key === EXT_SETTINGS_KEY || key === SHARED_PROFILE_KEY || key === EXT_ENHANCEMENTS_KEY) {
    return true;
  }
  if (key.startsWith('ns_ext_shared_')) return true;
  const prefix = getActiveStoragePrefix();
  if (prefix && key.startsWith(`${prefix}_`)) return true;
  if (!prefix && key.endsWith('_settings_v1')) return true;
  return false;
}

function mirrorStorageKey(key: string): string {
  return `${MIRROR_PREFIX}${key}`;
}

function resolveCanonicalKey(key: string): string {
  if (!syncSharedDataEnabled) return key;
  for (const suffix of SHARED_ASSET_SUFFIXES) {
    if (key.endsWith(suffix)) {
      return `ns_ext_shared${suffix}`;
    }
  }
  return key;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function safeStringify(value: unknown): string | null {
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

function deepEqualJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const sa = safeStringify(a);
  const sb = safeStringify(b);
  return sa !== null && sa === sb;
}

function readMirrorSync(key: string): { found: boolean; value: unknown } {
  if (memoryCache.has(key)) {
    return { found: true, value: memoryCache.get(key) };
  }
  try {
    const raw = localStorage.getItem(mirrorStorageKey(key)) ?? localStorage.getItem(key);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      memoryCache.set(key, parsed);
      serializedMirrorCache.set(key, raw);
      return { found: true, value: parsed };
    }
  } catch {
    // ignore storage quota / parse errors
  }
  return { found: false, value: undefined };
}

/**
 * Updates memory cache and only writes to `localStorage` when the serialized
 * JSON actually changed (avoiding redundant main-thread serialization & I/O)
 * and fits safely under the per-entry mirror budget.
 * Returns `true` when the value differed from what was previously cached.
 */
function writeMirrorSync(key: string, value: unknown): boolean {
  const serialized = safeStringify(value);
  const prevSerialized = serializedMirrorCache.get(key);
  const changed = !memoryCache.has(key) || serialized === null || prevSerialized !== serialized;

  memoryCache.set(key, value);
  if (!changed) return false;

  if (serialized !== null) {
    serializedMirrorCache.set(key, serialized);
    if (serialized.length <= MAX_LOCAL_MIRROR_ENTRY_CHARS) {
      try {
        localStorage.setItem(mirrorStorageKey(key), serialized);
      } catch {
        // ignore localStorage quota errors
      }
    }
  }
  return true;
}

function dispatchSettingsSync(): void {
  try {
    window.dispatchEvent(new CustomEvent(SETTINGS_SYNC_EVENT));
  } catch {
    // ignore
  }
}

function dispatchClaudePrefsSync(): void {
  try {
    window.dispatchEvent(new CustomEvent(CLAUDE_PREFS_SYNC_EVENT));
  } catch {
    // ignore
  }
}

function dispatchCustomStickersSync(): void {
  try {
    window.dispatchEvent(new CustomEvent(CUSTOM_STICKERS_SYNC_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Synchronously updates the local mirror for a live color-mode broadcast so
 * `loadSettings()` immediately reflects the new mode before async storage
 * listeners even fire.
 */
export function applyLiveColorModeToMirror(mode: ExtColorMode): void {
  const extHit = readMirrorSync(EXT_SETTINGS_KEY);
  if (extHit.found && isPlainObject(extHit.value)) {
    writeMirrorSync(EXT_SETTINGS_KEY, { ...extHit.value, colorMode: mode });
  } else {
    writeMirrorSync(EXT_SETTINGS_KEY, { colorMode: mode });
  }

  const profileHit = readMirrorSync(SHARED_PROFILE_KEY);
  const nextProfile: Record<string, unknown> = isPlainObject(profileHit.value)
    ? { ...profileHit.value, theme: mode }
    : { theme: mode };
  writeMirrorSync(SHARED_PROFILE_KEY, nextProfile);

  dispatchSettingsSync();
}

function mergeSharedProfileIntoSettings(
  storageKey: string,
  rawSettings: unknown
): Record<string, unknown> {
  const base: Record<string, unknown> = isPlainObject(rawSettings) ? { ...rawSettings } : {};
  const profileHit = readMirrorSync(SHARED_PROFILE_KEY);
  if (profileHit.found && isPlainObject(profileHit.value)) {
    for (const field of SHARED_SETTINGS_FIELDS) {
      if (profileHit.value[field] !== undefined) {
        base[field] = profileHit.value[field];
      }
    }
  }
  // Keep colorMode consistent with extension-level setting if present
  const extHit = readMirrorSync(EXT_SETTINGS_KEY);
  if (extHit.found && isPlainObject(extHit.value)) {
    const cm = extHit.value.colorMode;
    if (cm === 'auto' || cm === 'light' || cm === 'dark') {
      base.theme = cm;
    }
  }
  // Master switch is controlled by Chrome dynamic content script registration;
  // if this content script is running, the theme must not be silently blocked
  // by a stale upstream `enabled: false` value.
  base.enabled = true;

  lastMergedSnapshots.set(storageKey, { ...base });
  return base;
}

function persistSharedProfileFromSettings(storageKey: string, rawSettings: unknown): void {
  if (!isPlainObject(rawSettings)) return;

  const prevSnapshot = lastMergedSnapshots.get(storageKey);
  const prevProfileHit = readMirrorSync(SHARED_PROFILE_KEY);
  const nextProfile: Record<string, unknown> = isPlainObject(prevProfileHit.value)
    ? { ...prevProfileHit.value }
    : {};

  let profileChanged = false;
  let colorModeChangedTo: ExtColorMode | null = null;

  for (const field of SHARED_SETTINGS_FIELDS) {
    const incoming = rawSettings[field];
    if (incoming === undefined) continue;

    // Diff-safe guard: if we have a previous snapshot and this field did NOT
    // change inside the page, preserve whatever newer value is already in
    // `ns_ext_shared_profile_v1` (prevents stale page state from clobbering
    // Side Panel edits).
    if (prevSnapshot && deepEqualJson(incoming, prevSnapshot[field])) {
      continue;
    }

    if (!deepEqualJson(nextProfile[field], incoming)) {
      nextProfile[field] = incoming;
      profileChanged = true;
      if (field === 'theme' && (incoming === 'auto' || incoming === 'light' || incoming === 'dark')) {
        colorModeChangedTo = incoming;
      }
    }
  }

  // Detect explicit in-page master disable (e.g., native SettingsModal "切回原版")
  if (rawSettings.enabled === false && prevSnapshot?.enabled !== false) {
    try {
      void chrome.runtime.sendMessage({
        type: 'NS_EXT_TOGGLE_ENABLED',
        payload: { enabled: false, forceReload: true },
      });
    } catch {
      // ignore
    }
  }

  // Update snapshot with latest merged view
  lastMergedSnapshots.set(storageKey, {
    ...rawSettings,
    ...nextProfile,
    enabled: rawSettings.enabled !== false,
  });

  if (profileChanged) {
    writeMirrorSync(SHARED_PROFILE_KEY, nextProfile);
    try {
      void chrome.storage.local.set({ [SHARED_PROFILE_KEY]: nextProfile });
    } catch {
      // ignore
    }
  }

  if (colorModeChangedTo) {
    const extHit = readMirrorSync(EXT_SETTINGS_KEY);
    if (extHit.found && isPlainObject(extHit.value)) {
      writeMirrorSync(EXT_SETTINGS_KEY, { ...extHit.value, colorMode: colorModeChangedTo });
    }
    try {
      // Broadcast to Side Panel & all other open NodeSeek tabs in 0ms
      void chrome.runtime.sendMessage({
        type: 'NS_EXT_SET_COLOR_MODE',
        payload: { mode: colorModeChangedTo },
      });
    } catch {
      // ignore
    }
  }
}

/** Hydrates synchronous mirror from `chrome.storage.local` in the background. */
function hydrateFromChromeStorageAsync(): void {
  try {
    const extMirror = readMirrorSync(EXT_SETTINGS_KEY);
    if (extMirror.found && isPlainObject(extMirror.value)) {
      if (typeof extMirror.value.syncSharedData === 'boolean') {
        syncSharedDataEnabled = extMirror.value.syncSharedData;
      }
    }

    chrome.storage.local.get(null, (all) => {
      if (chrome.runtime.lastError || !all) return;
      let settingsChanged = false;
      let claudePrefsChanged = false;
      let customStickersChanged = false;

      if (isPlainObject(all[EXT_SETTINGS_KEY])) {
        const ext = all[EXT_SETTINGS_KEY] as Record<string, unknown>;
        if (typeof ext.syncSharedData === 'boolean') {
          syncSharedDataEnabled = ext.syncSharedData;
        }
      }

      for (const [k, v] of Object.entries(all)) {
        if (!isRelevantStorageKey(k)) continue;
        const differed = writeMirrorSync(k, v);
        if (differed) {
          if (k === SHARED_PROFILE_KEY || k === EXT_SETTINGS_KEY || k.endsWith('_settings_v1')) {
            settingsChanged = true;
          } else if (k === CLAUDE_PREFS_STORAGE_KEY) {
            claudePrefsChanged = true;
          } else if (k.endsWith('_custom_stickers_v1')) {
            customStickersChanged = true;
          }
        }
      }

      // Self-heal fresh origin / subdomain tabs whose localStorage mirror was cold at document_start
      if (settingsChanged) dispatchSettingsSync();
      if (claudePrefsChanged) dispatchClaudePrefsSync();
      if (customStickersChanged) dispatchCustomStickersSync();
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      let settingsChanged = false;
      let claudePrefsChanged = false;
      let customStickersChanged = false;

      for (const [k, change] of Object.entries(changes)) {
        if (!isRelevantStorageKey(k)) continue;
        if (change.newValue === undefined) {
          memoryCache.delete(k);
          serializedMirrorCache.delete(k);
          try {
            localStorage.removeItem(mirrorStorageKey(k));
          } catch {
            // ignore
          }
          if (k === SHARED_PROFILE_KEY || k === EXT_SETTINGS_KEY || k.endsWith('_settings_v1')) {
            settingsChanged = true;
          } else if (k === CLAUDE_PREFS_STORAGE_KEY) {
            claudePrefsChanged = true;
          } else if (k.endsWith('_custom_stickers_v1')) {
            customStickersChanged = true;
          }
        } else {
          if (k === EXT_SETTINGS_KEY && isPlainObject(change.newValue)) {
            const ext = change.newValue as Record<string, unknown>;
            if (typeof ext.syncSharedData === 'boolean') {
              syncSharedDataEnabled = ext.syncSharedData;
            }
          }
          const differed = writeMirrorSync(k, change.newValue);
          if (differed) {
            if (k === SHARED_PROFILE_KEY || k === EXT_SETTINGS_KEY || k.endsWith('_settings_v1')) {
              settingsChanged = true;
            } else if (k === CLAUDE_PREFS_STORAGE_KEY) {
              claudePrefsChanged = true;
            } else if (k.endsWith('_custom_stickers_v1')) {
              customStickersChanged = true;
            }
          }
        }
      }

      if (settingsChanged) dispatchSettingsSync();
      if (claudePrefsChanged) dispatchClaudePrefsSync();
      if (customStickersChanged) dispatchCustomStickersSync();
    });
  } catch {
    // ignore outside extension context
  }
}

export function installGmStorageShim(): void {
  const g = globalThis as Record<string, unknown>;

  g.GM_getValue = <T>(key: string, defaultValue: T): T => {
    const canonical = resolveCanonicalKey(key);
    const hit = readMirrorSync(canonical);
    if (!hit.found || hit.value === undefined || hit.value === null) {
      if (key.endsWith('_settings_v1')) {
        return mergeSharedProfileIntoSettings(canonical, defaultValue) as T;
      }
      return defaultValue;
    }
    if (key.endsWith('_settings_v1')) {
      return mergeSharedProfileIntoSettings(canonical, hit.value) as T;
    }
    return hit.value as T;
  };

  g.GM_setValue = <T>(key: string, value: T): void => {
    const canonical = resolveCanonicalKey(key);
    if (key.endsWith('_settings_v1') && isPlainObject(value)) {
      persistSharedProfileFromSettings(canonical, value);
      // Persist merged value (keeping fresh shared fields intact)
      const merged = mergeSharedProfileIntoSettings(canonical, value);
      writeMirrorSync(canonical, merged);
      try {
        void chrome.storage.local.set({ [canonical]: merged });
      } catch {
        // ignore
      }
      return;
    }

    writeMirrorSync(canonical, value);
    try {
      void chrome.storage.local.set({ [canonical]: value });
    } catch {
      // ignore
    }
  };

  g.GM_deleteValue = (key: string): void => {
    const canonical = resolveCanonicalKey(key);
    memoryCache.delete(canonical);
    serializedMirrorCache.delete(canonical);
    lastMergedSnapshots.delete(canonical);
    try {
      localStorage.removeItem(mirrorStorageKey(canonical));
      void chrome.storage.local.remove(canonical);
    } catch {
      // ignore
    }
  };

  hydrateFromChromeStorageAsync();
}
