/* ==========================================================================
   Dual-Layer Storage Shim (`GM_getValue` / `GM_setValue` / `GM_deleteValue`)

   Design:
     1. Synchronous read fast-path backed by page `localStorage` mirror +
        in-memory cache, guaranteeing 0ms synchronous `loadSettings()` inside
        upstream `prepaint.ts` at `document_start` (Zero-FOUC).
     2. Authoritative persistence in `chrome.storage.local` with bidirectional
        reconciliation across `www.nodeseek.com`, `nodeseek.com`, and Side Panel.
     3. Clean Partition merge: all 20 shared `ThemeBaseSettings` fields live in
        `ns_ext_shared_profile_v1` and merge into every theme's `*_settings_v1`,
        while per-theme layout fields stay isolated under each theme prefix.
   ========================================================================== */

import { EXT_SETTINGS_KEY } from '../shared/ext-settings';
import {
  SHARED_ASSET_SUFFIXES,
  SHARED_PROFILE_KEY,
  SHARED_SETTINGS_FIELDS,
} from '../shared/preferences-store';

const MIRROR_PREFIX = '__ns_ext_gm__:';
const memoryCache = new Map<string, unknown>();
let syncSharedDataEnabled = true;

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

function readMirrorSync(key: string): { found: boolean; value: unknown } {
  if (memoryCache.has(key)) {
    return { found: true, value: memoryCache.get(key) };
  }
  try {
    const raw = localStorage.getItem(mirrorStorageKey(key)) ?? localStorage.getItem(key);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      memoryCache.set(key, parsed);
      return { found: true, value: parsed };
    }
  } catch {
    // ignore storage quota / parse errors
  }
  return { found: false, value: undefined };
}

function writeMirrorSync(key: string, value: unknown): void {
  memoryCache.set(key, value);
  try {
    localStorage.setItem(mirrorStorageKey(key), JSON.stringify(value));
  } catch {
    // ignore localStorage quota errors
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function mergeSharedProfileIntoSettings(rawSettings: unknown): unknown {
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
  return base;
}

function persistSharedProfileFromSettings(rawSettings: unknown): void {
  if (!isPlainObject(rawSettings)) return;
  const prevHit = readMirrorSync(SHARED_PROFILE_KEY);
  const nextProfile: Record<string, unknown> = isPlainObject(prevHit.value)
    ? { ...prevHit.value }
    : {};

  for (const field of SHARED_SETTINGS_FIELDS) {
    if (rawSettings[field] !== undefined) {
      nextProfile[field] = rawSettings[field];
    }
  }
  writeMirrorSync(SHARED_PROFILE_KEY, nextProfile);
  try {
    void chrome.storage.local.set({ [SHARED_PROFILE_KEY]: nextProfile });
    // Mirror in-page theme mode toggle back to extSettings.colorMode
    const mode = rawSettings.theme;
    if (mode === 'auto' || mode === 'light' || mode === 'dark') {
      const extHit = readMirrorSync(EXT_SETTINGS_KEY);
      if (extHit.found && isPlainObject(extHit.value) && extHit.value.colorMode !== mode) {
        const nextExt = { ...extHit.value, colorMode: mode };
        writeMirrorSync(EXT_SETTINGS_KEY, nextExt);
        void chrome.storage.local.set({ [EXT_SETTINGS_KEY]: nextExt });
      }
    }
  } catch {
    // ignore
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
      for (const [k, v] of Object.entries(all)) {
        writeMirrorSync(k, v);
      }
      if (isPlainObject(all[EXT_SETTINGS_KEY])) {
        const ext = all[EXT_SETTINGS_KEY] as Record<string, unknown>;
        if (typeof ext.syncSharedData === 'boolean') {
          syncSharedDataEnabled = ext.syncSharedData;
        }
      }
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      for (const [k, change] of Object.entries(changes)) {
        if (change.newValue === undefined) {
          memoryCache.delete(k);
          try {
            localStorage.removeItem(mirrorStorageKey(k));
          } catch {
            // ignore
          }
        } else {
          writeMirrorSync(k, change.newValue);
          if (k === EXT_SETTINGS_KEY && isPlainObject(change.newValue)) {
            const ext = change.newValue as Record<string, unknown>;
            if (typeof ext.syncSharedData === 'boolean') {
              syncSharedDataEnabled = ext.syncSharedData;
            }
          }
        }
      }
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
        return mergeSharedProfileIntoSettings(defaultValue) as T;
      }
      return defaultValue;
    }
    if (key.endsWith('_settings_v1')) {
      return mergeSharedProfileIntoSettings(hit.value) as T;
    }
    return hit.value as T;
  };

  g.GM_setValue = <T>(key: string, value: T): void => {
    const canonical = resolveCanonicalKey(key);
    writeMirrorSync(canonical, value);
    try {
      void chrome.storage.local.set({ [canonical]: value });
    } catch {
      // ignore
    }
    if (key.endsWith('_settings_v1')) {
      persistSharedProfileFromSettings(value);
    }
  };

  g.GM_deleteValue = (key: string): void => {
    const canonical = resolveCanonicalKey(key);
    memoryCache.delete(canonical);
    try {
      localStorage.removeItem(mirrorStorageKey(canonical));
      void chrome.storage.local.remove(canonical);
    } catch {
      // ignore
    }
  };

  hydrateFromChromeStorageAsync();
}
