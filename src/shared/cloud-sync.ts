/* ==========================================================================
   Cross-Device Cloud Sync (`chrome.storage.sync`) & WebDAV Backup Config

   Design & Safety:
     1. `chrome.storage.sync` has a strict 8,192-byte per-item quota and
        102,400-byte total quota. We partition synced preferences into 3 compact
        keys (`ns_sync_ext_v1`, `ns_sync_profile_v1`, `ns_sync_enh_v1`),
        explicitly omitting large local caches & WebDAV credentials.
     2. WebDAV credentials live in `ns_ext_webdav_v1` and are EXCLUDED from
        exported JSON backups so passwords never leak into shared backup files.
     3. WebDAV host access is requested dynamically via
        `chrome.permissions.request` (optional_host_permissions), keeping
        default install permissions minimal.
   ========================================================================== */

import type { CustomStickerItem } from '@ns-shared/types/nodeseek';
import { DEFAULT_STICKER_GROUP, normalizeCustomStickerList } from '@ns-shared/services/stickers';
import {
  EXT_ENHANCEMENTS_KEY,
  normalizeExtEnhancements,
  type ExtEnhancements,
} from './ext-enhancements';
import { EXT_SETTINGS_KEY, normalizeExtSettings, type ExtSettings } from './ext-settings';
import {
  normalizeSharedProfile,
  SHARED_CUSTOM_STICKERS_KEY,
  SHARED_PROFILE_KEY,
  type SharedProfile,
} from './preferences-store';

export const SYNC_KEY_EXT = 'ns_sync_ext_v1';
export const SYNC_KEY_PROFILE = 'ns_sync_profile_v1';
export const SYNC_KEY_ENH = 'ns_sync_enh_v1';
export const SYNC_KEY_STICKERS_PREFIX = 'ns_sync_stickers_c';
export const SYNC_STICKERS_MAX_CHUNKS = 8;
export const SYNC_STICKER_CHUNK_KEYS: readonly string[] = Array.from(
  { length: SYNC_STICKERS_MAX_CHUNKS },
  (_, i) => `${SYNC_KEY_STICKERS_PREFIX}${i}`
);
export const SYNC_META_LOCAL_KEY = 'ns_ext_sync_meta_v1';

export const WEBDAV_CONFIG_KEY = 'ns_ext_webdav_v1';
const WEBDAV_SYNC_TOKEN_PREFIX = 'nsdav1:';

/** Conservative per-item byte budget below Chrome's 8192B QUOTA_BYTES_PER_ITEM. */
export const SYNC_ITEM_BYTE_BUDGET = 7400;

export interface SyncEnvelope<T> {
  v: 1;
  updatedAt: number;
  data: T;
}

export interface SyncMetaLocal {
  lastPushAt?: number;
  lastPullAt?: number;
  lastBytesUsed?: number;
}

export interface WebDavConfig {
  /** Base WebDAV directory URL, e.g. https://dav.jianguoyun.com/dav/nodeseek/ */
  endpointUrl: string;
  username: string;
  password: string;
  filename: string;
  /** Optional scheduled automatic WebDAV backup via chrome.alarms. */
  autoBackupEnabled?: boolean;
  /** Auto-backup interval in hours (default 24h). */
  autoBackupHours?: number;
  /** Number of dated backup snapshots to keep alongside the latest file (1 = latest only). */
  keepSnapshots?: number;
  /** Tracked remote dated snapshot filenames for automatic FIFO rotation cleanup. */
  snapshotHistory?: string[];
  lastUploadAt?: number;
  lastDownloadAt?: number;
}

export const DEFAULT_WEBDAV_CONFIG: WebDavConfig = {
  endpointUrl: '',
  username: '',
  password: '',
  filename: 'nodeseek-theme-suite-backup.json',
  autoBackupEnabled: false,
  autoBackupHours: 24,
  keepSnapshots: 3,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 2;
}

export function normalizeWebDavConfig(raw: unknown): WebDavConfig {
  const input = isRecord(raw) ? (raw as Partial<WebDavConfig>) : {};
  const rawName = typeof input.filename === 'string' ? input.filename.trim() : '';
  const safeName =
    rawName && !rawName.includes('..') && !rawName.includes('/') && !rawName.includes('\\')
      ? rawName
      : DEFAULT_WEBDAV_CONFIG.filename;

  const hoursRaw = Number(input.autoBackupHours);
  const autoBackupHours = Number.isFinite(hoursRaw)
    ? Math.max(1, Math.min(168, Math.round(hoursRaw)))
    : DEFAULT_WEBDAV_CONFIG.autoBackupHours!;

  const snapRaw = Number(input.keepSnapshots);
  const keepSnapshots = Number.isFinite(snapRaw)
    ? Math.max(1, Math.min(10, Math.round(snapRaw)))
    : DEFAULT_WEBDAV_CONFIG.keepSnapshots!;

  const snapshotHistory = Array.isArray(input.snapshotHistory)
    ? input.snapshotHistory.filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
    : [];

  return {
    endpointUrl: typeof input.endpointUrl === 'string' ? input.endpointUrl.trim() : '',
    username: typeof input.username === 'string' ? input.username.trim() : '',
    password: typeof input.password === 'string' ? input.password : '',
    filename: safeName,
    autoBackupEnabled: Boolean(input.autoBackupEnabled),
    autoBackupHours,
    keepSnapshots,
    snapshotHistory,
    lastUploadAt:
      typeof input.lastUploadAt === 'number' && Number.isFinite(input.lastUploadAt)
        ? input.lastUploadAt
        : undefined,
    lastDownloadAt:
      typeof input.lastDownloadAt === 'number' && Number.isFinite(input.lastDownloadAt)
        ? input.lastDownloadAt
        : undefined,
  };
}

/**
 * Generates a dated snapshot filename (e.g. `backup.2026-12-02.json`).
 */
export function buildSnapshotFilename(baseFilename: string, date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10);
  const dotIdx = baseFilename.lastIndexOf('.');
  if (dotIdx <= 0) return `${baseFilename}.${stamp}`;
  return `${baseFilename.slice(0, dotIdx)}.${stamp}${baseFilename.slice(dotIdx)}`;
}

/**
 * Validates and resolves the target WebDAV file URL and origin permission pattern.
 */
export function resolveWebDavTarget(config: WebDavConfig): {
  ok: true;
  fileUrl: string;
  originPattern: string;
} | {
  ok: false;
  error: string;
} {
  const raw = config.endpointUrl.trim();
  if (!raw) {
    return { ok: false, error: '请填写 WebDAV 目录地址' };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: 'WebDAV 地址格式无效，需以 https:// 或 http:// 开头' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: '仅支持 https:// 或 http:// WebDAV 地址' };
  }

  const basePath = parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`;
  const safeFilename = encodeURIComponent(config.filename || DEFAULT_WEBDAV_CONFIG.filename);
  const fileUrl = `${parsed.origin}${basePath}${safeFilename}`;
  const originPattern = `${parsed.origin}/*`;

  return { ok: true, fileUrl, originPattern };
}

export function buildBasicAuthHeader(username: string, password: string): string {
  const raw = `${username}:${password}`;
  const bytes = new TextEncoder().encode(raw);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `Basic ${btoa(bin)}`;
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Encodes WebDAV connection config into a compact one-paste sync token (`nsdav1:...`)
 * compatible with `nodeseek-ui` pure userscripts on Mobile Safari.
 */
export function encodeWebDavSyncToken(config: WebDavConfig): string {
  const clean = normalizeWebDavConfig(config);
  return `${WEBDAV_SYNC_TOKEN_PREFIX}${utf8ToBase64(
    JSON.stringify({
      e: clean.endpointUrl,
      u: clean.username,
      p: clean.password,
      f: clean.filename,
    })
  )}`;
}

export function decodeWebDavSyncToken(token: string): Partial<WebDavConfig> | null {
  const trimmed = (token || '').trim();
  if (!trimmed.startsWith(WEBDAV_SYNC_TOKEN_PREFIX)) return null;
  try {
    const parsed = JSON.parse(base64ToUtf8(trimmed.slice(WEBDAV_SYNC_TOKEN_PREFIX.length))) as {
      e?: string;
      u?: string;
      p?: string;
      f?: string;
    };
    if (!parsed || typeof parsed.e !== 'string' || !parsed.e.trim()) return null;
    return {
      endpointUrl: parsed.e.trim(),
      username: typeof parsed.u === 'string' ? parsed.u.trim() : '',
      password: typeof parsed.p === 'string' ? parsed.p : '',
      filename:
        typeof parsed.f === 'string' && parsed.f.trim()
          ? parsed.f.trim()
          : DEFAULT_WEBDAV_CONFIG.filename,
    };
  } catch {
    return null;
  }
}

interface CompactSyncSticker {
  i: string;
  n: string;
  u: string;
  g?: string;
  h?: string;
  t?: number;
}

/**
 * Packs the core preference objects + chunked custom stickers into sync-quota-safe envelopes.
 */
export function buildSyncPayloads(input: {
  ext: ExtSettings;
  profile: SharedProfile;
  enhancements: ExtEnhancements;
  customStickers?: CustomStickerItem[];
  updatedAt?: number;
}): {
  payload: Record<string, SyncEnvelope<unknown>>;
  staleKeys: string[];
  totalBytes: number;
  truncated: boolean;
} {
  const updatedAt = input.updatedAt ?? Date.now();
  let truncated = false;

  const extEnv: SyncEnvelope<ExtSettings> = {
    v: 1,
    updatedAt,
    data: normalizeExtSettings(input.ext),
  };

  // Profile: keep compact & omit empty fields if near quota
  const profileCopy: SharedProfile = normalizeSharedProfile(input.profile);
  const profileEnv: SyncEnvelope<SharedProfile> = {
    v: 1,
    updatedAt,
    data: profileCopy,
  };

  // Trim oldest blocked users / filters only if over 7.4KB per-item sync budget
  while (
    utf8ByteLength(JSON.stringify(profileEnv)) > SYNC_ITEM_BYTE_BUDGET &&
    (profileEnv.data.blockedUsersLocal.length > 20 || profileEnv.data.keywordFilters.length > 10)
  ) {
    truncated = true;
    if (profileEnv.data.blockedUsersLocal.length > 20) {
      profileEnv.data.blockedUsersLocal = profileEnv.data.blockedUsersLocal.slice(-20);
    } else {
      profileEnv.data.keywordFilters = profileEnv.data.keywordFilters.slice(-10);
    }
  }

  const enhCopy: ExtEnhancements = normalizeExtEnhancements(input.enhancements);
  const enhEnv: SyncEnvelope<ExtEnhancements> = {
    v: 1,
    updatedAt,
    data: enhCopy,
  };

  while (
    utf8ByteLength(JSON.stringify(enhEnv)) > SYNC_ITEM_BYTE_BUDGET &&
    (enhEnv.data.userNotes.length > 15 ||
      enhEnv.data.keywordHighlights.length > 15 ||
      enhEnv.data.pinnedDmUsers.length > 15)
  ) {
    truncated = true;
    if (enhEnv.data.userNotes.length > 15) {
      enhEnv.data.userNotes = enhEnv.data.userNotes.slice(0, 15);
    } else if (enhEnv.data.keywordHighlights.length > 15) {
      enhEnv.data.keywordHighlights = enhEnv.data.keywordHighlights.slice(0, 15);
    } else {
      enhEnv.data.pinnedDmUsers = enhEnv.data.pinnedDmUsers.slice(0, 15);
    }
  }

  const payload: Record<string, SyncEnvelope<unknown>> = {
    [SYNC_KEY_EXT]: extEnv,
    [SYNC_KEY_PROFILE]: profileEnv,
    [SYNC_KEY_ENH]: enhEnv,
  };

  // Pack non-data-URL custom stickers into up to SYNC_STICKERS_MAX_CHUNKS quota-safe chunks
  const syncableStickers = normalizeCustomStickerList(input.customStickers ?? []).filter(
    (s) => !s.localOnly && !s.url.startsWith('data:image/')
  );
  const usedStickerChunks = new Set<string>();
  let chunkIdx = 0;
  let currentChunk: CompactSyncSticker[] = [];

  const flushChunk = () => {
    if (chunkIdx >= SYNC_STICKERS_MAX_CHUNKS) return;
    const key = SYNC_STICKER_CHUNK_KEYS[chunkIdx];
    payload[key] = { v: 1, updatedAt, data: currentChunk };
    usedStickerChunks.add(key);
    chunkIdx += 1;
    currentChunk = [];
  };

  for (const s of syncableStickers) {
    const compact: CompactSyncSticker = {
      i: s.id,
      n: s.name,
      u: s.url,
      ...(s.group && s.group !== DEFAULT_STICKER_GROUP ? { g: s.group } : {}),
      ...(s.sha256 ? { h: s.sha256 } : {}),
      ...(s.addedAt ? { t: s.addedAt } : {}),
    };
    const probeEnv: SyncEnvelope<CompactSyncSticker[]> = {
      v: 1,
      updatedAt,
      data: [...currentChunk, compact],
    };
    if (utf8ByteLength(JSON.stringify(probeEnv)) > SYNC_ITEM_BYTE_BUDGET) {
      if (currentChunk.length > 0) {
        flushChunk();
      }
      if (chunkIdx >= SYNC_STICKERS_MAX_CHUNKS) {
        truncated = true;
        break;
      }
      currentChunk.push(compact);
    } else {
      currentChunk.push(compact);
    }
  }
  if (currentChunk.length > 0 && chunkIdx < SYNC_STICKERS_MAX_CHUNKS) {
    flushChunk();
  }

  const staleKeys = SYNC_STICKER_CHUNK_KEYS.filter((k) => !usedStickerChunks.has(k));

  let totalBytes = 0;
  for (const env of Object.values(payload)) {
    totalBytes += utf8ByteLength(JSON.stringify(env));
  }

  return { payload, staleKeys, totalBytes, truncated };
}

/**
 * Extracts validated local storage entries from a raw `chrome.storage.sync` snapshot.
 */
export function parseSyncSnapshot(raw: Record<string, unknown>): {
  localPatch: Record<string, unknown>;
  latestUpdatedAt: number;
  foundCount: number;
} {
  const localPatch: Record<string, unknown> = {};
  let latestUpdatedAt = 0;
  let foundCount = 0;

  const readEnv = (key: string): SyncEnvelope<unknown> | null => {
    const item = raw[key];
    if (!isRecord(item) || !('data' in item)) return null;
    const ts = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0;
    if (ts > latestUpdatedAt) latestUpdatedAt = ts;
    return { v: 1, updatedAt: ts, data: item.data };
  };

  const extEnv = readEnv(SYNC_KEY_EXT);
  if (extEnv) {
    localPatch[EXT_SETTINGS_KEY] = normalizeExtSettings(extEnv.data);
    foundCount += 1;
  }

  const profileEnv = readEnv(SYNC_KEY_PROFILE);
  if (profileEnv) {
    localPatch[SHARED_PROFILE_KEY] = normalizeSharedProfile(profileEnv.data);
    foundCount += 1;
  }

  const enhEnv = readEnv(SYNC_KEY_ENH);
  if (enhEnv) {
    localPatch[EXT_ENHANCEMENTS_KEY] = normalizeExtEnhancements(enhEnv.data);
    foundCount += 1;
  }

  const reassembledStickers: CustomStickerItem[] = [];
  let hasAnyStickerChunk = false;
  for (const key of SYNC_STICKER_CHUNK_KEYS) {
    const env = readEnv(key);
    if (!env || !Array.isArray(env.data)) continue;
    hasAnyStickerChunk = true;
    for (const row of env.data) {
      if (!isRecord(row)) continue;
      const url = typeof row.u === 'string' ? row.u : typeof row.url === 'string' ? row.url : '';
      if (!url) continue;
      reassembledStickers.push({
        id: typeof row.i === 'string' && row.i ? row.i : typeof row.id === 'string' && row.id ? row.id : `cs-${reassembledStickers.length}`,
        name: typeof row.n === 'string' && row.n ? row.n : typeof row.name === 'string' && row.name ? row.name : '自定义表情',
        url,
        group: typeof row.g === 'string' ? row.g : typeof row.group === 'string' ? row.group : DEFAULT_STICKER_GROUP,
        ...(typeof row.h === 'string' ? { sha256: row.h } : typeof row.sha256 === 'string' ? { sha256: row.sha256 } : {}),
        addedAt: typeof row.t === 'number' ? row.t : typeof row.addedAt === 'number' ? row.addedAt : Date.now(),
        localOnly: false,
      });
    }
  }
  if (hasAnyStickerChunk) {
    localPatch[SHARED_CUSTOM_STICKERS_KEY] = normalizeCustomStickerList(reassembledStickers);
    foundCount += 1;
  }

  return { localPatch, latestUpdatedAt, foundCount };
}

export async function loadWebDavConfig(): Promise<WebDavConfig> {
  const res = await chrome.storage.local.get(WEBDAV_CONFIG_KEY);
  return normalizeWebDavConfig(res[WEBDAV_CONFIG_KEY]);
}

export async function saveWebDavConfig(patch: Partial<WebDavConfig>): Promise<WebDavConfig> {
  const prev = await loadWebDavConfig();
  const next = normalizeWebDavConfig({ ...prev, ...patch });
  await chrome.storage.local.set({ [WEBDAV_CONFIG_KEY]: next });
  return next;
}

export async function loadSyncMetaLocal(): Promise<SyncMetaLocal> {
  const res = await chrome.storage.local.get(SYNC_META_LOCAL_KEY);
  const raw = res[SYNC_META_LOCAL_KEY];
  return isRecord(raw) ? (raw as SyncMetaLocal) : {};
}

/**
 * Keys excluded from exported JSON/WebDAV backups for credential privacy.
 */
export function filterBackupExportData(all: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(all)) {
    if (k === WEBDAV_CONFIG_KEY || k === SYNC_META_LOCAL_KEY) continue;
    if (!k.startsWith('ns_')) continue;
    clean[k] = v;
  }
  return clean;
}
