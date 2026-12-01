/* ==========================================================================
   Zero-Modification `localStorage` Bridge for Theme-Specific Keys

   Upstream `modern-board` and `tg` store 5 layout/visual prefs directly in
   `window.localStorage` (`ns_board_rail_collapsed_v2`, `ns_board_stream_w_v2`,
   `ns_tg_wallpaper_v1`, `ns_tg_align_me_v1`, `ns_tg_list_w_v1`).

   Because content scripts execute in Chrome's ISOLATED world:
     1. At `document_start`, we hydrate from `chrome.storage.local` -> page
        `localStorage` so changes made in Side Panel apply immediately on mount.
     2. We lightly intercept `Storage.prototype.setItem` inside ISOLATED world
        ONLY for those 5 allowlisted keys so in-page changes (e.g. dragging
        split-pane width or changing TG wallpaper in-page) mirror right back
        into `chrome.storage.local` for live Side Panel synchronization.
   ========================================================================== */

import {
  BRIDGED_LS_KEYS,
  LOCAL_STORAGE_MIRROR_KEY,
  type BridgedLocalStorageMap,
  type BridgedLsKey,
} from '../shared/preferences-store';

const BRIDGED_KEY_SET = new Set<string>(BRIDGED_LS_KEYS);
let applyingRemote = false;
const pendingLocalWrites = new Map<BridgedLsKey, string>();
let flushLocalTimer: number | null = null;

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function applyMirrorToLocalStorage(mirror: BridgedLocalStorageMap): boolean {
  applyingRemote = true;
  let changed = false;
  try {
    for (const key of BRIDGED_LS_KEYS) {
      const val = mirror[key];
      if (typeof val === 'string') {
        try {
          if (localStorage.getItem(key) !== val) {
            localStorage.setItem(key, val);
            changed = true;
          }
        } catch {
          // ignore quota errors
        }
      }
    }
  } finally {
    applyingRemote = false;
  }
  if (changed) {
    try {
      window.dispatchEvent(new CustomEvent('ns-ext:ls-mirror-sync', { detail: mirror }));
    } catch {
      // ignore
    }
  }
  return changed;
}

function flushPendingLocalKeysToChrome(): void {
  if (pendingLocalWrites.size === 0) return;
  const batch = Array.from(pendingLocalWrites.entries());
  pendingLocalWrites.clear();
  try {
    chrome.storage.local.get(LOCAL_STORAGE_MIRROR_KEY, (res) => {
      if (chrome.runtime.lastError) return;
      const prev = isRecord(res?.[LOCAL_STORAGE_MIRROR_KEY])
        ? (res[LOCAL_STORAGE_MIRROR_KEY] as BridgedLocalStorageMap)
        : {};
      const next: BridgedLocalStorageMap = { ...prev };
      let changed = false;
      for (const [k, v] of batch) {
        if ((next as Record<string, string | undefined>)[k] !== v) {
          (next as Record<string, string>)[k] = v;
          changed = true;
        }
      }
      if (!changed) return;
      void chrome.storage.local.set({
        [LOCAL_STORAGE_MIRROR_KEY]: next,
      });
    });
  } catch {
    // ignore outside extension context
  }
}

function pushLocalKeyToChrome(key: BridgedLsKey, value: string): void {
  pendingLocalWrites.set(key, value);
  if (flushLocalTimer !== null) {
    window.clearTimeout(flushLocalTimer);
  }
  flushLocalTimer = window.setTimeout(() => {
    flushLocalTimer = null;
    flushPendingLocalKeysToChrome();
  }, 120);
}

export function installLocalStorageBridge(): void {
  try {
    // Intercept ISOLATED-world `localStorage.setItem` ONLY for the 5 allowlisted theme keys
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function patchedSetItem(key: string, value: string): void {
      originalSetItem.call(this, key, value);
      if (this === window.localStorage && !applyingRemote && BRIDGED_KEY_SET.has(key)) {
        pushLocalKeyToChrome(key as BridgedLsKey, String(value));
      }
    };

    // Initial reconciliation: chrome.storage.local wins if set; otherwise seed from existing localStorage
    chrome.storage.local.get(LOCAL_STORAGE_MIRROR_KEY, (res) => {
      if (chrome.runtime.lastError) return;
      const remote = isRecord(res?.[LOCAL_STORAGE_MIRROR_KEY])
        ? (res[LOCAL_STORAGE_MIRROR_KEY] as BridgedLocalStorageMap)
        : {};

      applyMirrorToLocalStorage(remote);

      const seeded: Partial<BridgedLocalStorageMap> = {};
      let hasSeed = false;
      for (const key of BRIDGED_LS_KEYS) {
        if (remote[key] === undefined) {
          const existing = localStorage.getItem(key);
          if (existing !== null) {
            (seeded as Record<string, string>)[key] = existing;
            hasSeed = true;
          }
        }
      }
      if (hasSeed) {
        void chrome.storage.local.set({
          [LOCAL_STORAGE_MIRROR_KEY]: { ...remote, ...seeded },
        });
      }
    });

    // Live updates from Side Panel -> page localStorage
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[LOCAL_STORAGE_MIRROR_KEY]) return;
      const next = changes[LOCAL_STORAGE_MIRROR_KEY].newValue;
      if (isRecord(next)) {
        applyMirrorToLocalStorage(next as BridgedLocalStorageMap);
      }
    });
  } catch {
    // ignore outside extension context
  }
}
