/* ==========================================================================
   Custom Sticker NodeImage Direct Upload, Lossless ZIP Backup & 3-Mode Restore

   - Uploads local files directly to NodeImage via our DNR-protected MV3
     Service Worker proxy (`NS_EXT_XHR`), preserving GIF/WebP animations
     losslessly and caching original bytes in IndexedDB (`sticker-vault.ts`).
   - Exports standard `.zip` archives (`pack.json` + `images/<file>`) that can
     be unpacked directly in OS file explorer or dropped into `nodeseek-ui/
     assets/stickers/<id>/` to become an official pack.
   - Imports `.zip` (or legacy `.json`) in 3 modes:
       1. `restore` — fast metadata + lossless vault restore
       2. `repair`  — detects broken/404 URLs and auto re-uploads from ZIP
       3. `migrate` — force re-uploads all images to NodeImage for host migration
   ========================================================================== */

import type { CustomStickerItem } from '@ns-shared/types/nodeseek';
import {
  DEFAULT_STICKER_GROUP,
  computeBlobSha256,
  isSafeStickerUrl,
  prepareStickerFileForUpload,
} from '@ns-shared/services/stickers';
import {
  loadSharedCustomStickers,
  saveSharedCustomStickers,
  type SharedProfile,
} from './preferences-store';
import type {
  NodeImageFetchKeyResponse,
  ProxyXhrRequestMessage,
  ProxyXhrResponse,
} from './protocol';
import {
  getStickerVaultBlob,
  getStickerVaultBlobBySha256,
  putStickerVaultBlob,
} from './sticker-vault';
import { createZipBlob, readZipEntries, type ZipWriteEntry } from './zip-codec';

const NODEIMAGE_UPLOAD_URL = 'https://api.nodeimage.com/api/upload';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export type BackupImportMode = 'restore' | 'repair' | 'migrate';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function extFromMime(mime: string, fallbackName?: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('avif')) return 'avif';
  if (lower.includes('png')) return 'png';
  const match = fallbackName?.match(/\.([a-z0-9]{2,5})(?:\?|$)/i);
  if (match) return match[1].toLowerCase().replace('jpeg', 'jpg');
  return 'png';
}

function mimeFromExt(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/png';
}

function safeFileBase(name: string, index: number): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '-')
    .trim()
    .slice(0, 28);
  return `${String(index + 1).padStart(3, '0')}_${cleaned || 'sticker'}`;
}

function cleanFileStem(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, '').trim();
  if (!stem || /^[a-f0-9]{20,}$/i.test(stem)) return '自定义表情';
  return stem.slice(0, 32);
}

/**
 * Resolves a valid NodeImage API key from profile or auto-fetches from browser
 * login cookies via SW (`NS_EXT_NODEIMAGE_FETCH_KEY`).
 */
export async function resolveNodeImageApiKey(
  profile: SharedProfile,
  onNewApiKey?: (key: string) => void
): Promise<string> {
  let apiKey = (profile.nodeImageApiKey || '').trim();
  if (!apiKey && profile.nodeImageAutoFetchKey) {
    const res = (await chrome.runtime.sendMessage({
      type: 'NS_EXT_NODEIMAGE_FETCH_KEY',
    })) as NodeImageFetchKeyResponse | undefined;
    if (res?.ok && res.apiKey) {
      apiKey = res.apiKey;
      onNewApiKey?.(apiKey);
    } else {
      throw new Error(
        res?.message || '未获取到 NodeImage API Key，请先登录 nodeimage.com 或在共同设置填写 Key'
      );
    }
  }
  if (!apiKey) {
    throw new Error('请先登录 nodeimage.com 并开启自动获取，或在「共同设置」填入 NodeImage API Key');
  }
  return apiKey;
}

/**
 * Uploads a single image File/Blob directly to NodeImage via our MV3 SW proxy.
 */
export async function uploadBlobToNodeImageViaSw(
  blob: Blob,
  filename: string,
  profile: SharedProfile,
  onNewApiKey?: (key: string) => void
): Promise<{ directUrl: string; usedApiKey: string }> {
  let apiKey = await resolveNodeImageApiKey(profile, onNewApiKey);
  const buf = await blob.arrayBuffer();
  const base64 = arrayBufferToBase64(buf);
  const mimeType = blob.type || mimeFromExt(filename);

  const sendUpload = async (key: string): Promise<ProxyXhrResponse> => {
    const msg: ProxyXhrRequestMessage = {
      type: 'NS_EXT_XHR',
      payload: {
        method: 'POST',
        url: NODEIMAGE_UPLOAD_URL,
        headers: {
          'X-API-Key': key,
          Accept: 'application/json',
        },
        timeout: 45000,
        body: {
          kind: 'form-data',
          entries: [
            {
              kind: 'file',
              name: 'image',
              filename,
              mimeType,
              base64,
            },
          ],
        },
      },
    };
    const resp = (await chrome.runtime.sendMessage(msg)) as ProxyXhrResponse | undefined;
    if (!resp) throw new Error('扩展后台代理无响应');
    if (!resp.ok) throw new Error(resp.error === 'TIMEOUT' ? '上传超时，请重试' : resp.error || '上传失败');
    return resp;
  };

  let res = await sendUpload(apiKey);
  if ((res.status === 401 || res.status === 403) && profile.nodeImageAutoFetchKey) {
    const fetched = (await chrome.runtime.sendMessage({
      type: 'NS_EXT_NODEIMAGE_FETCH_KEY',
    })) as NodeImageFetchKeyResponse | undefined;
    if (fetched?.ok && fetched.apiKey && fetched.apiKey !== apiKey) {
      apiKey = fetched.apiKey;
      onNewApiKey?.(apiKey);
      res = await sendUpload(apiKey);
    }
  }

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(res.responseText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('invalid');
    }
    data = parsed as Record<string, unknown>;
  } catch {
    throw new Error(`NodeImage 上传返回异常 (HTTP ${res.status})`);
  }

  const links = (data.links || {}) as Record<string, string | undefined>;
  const nested =
    data.data && typeof data.data === 'object' && !Array.isArray(data.data)
      ? (data.data as Record<string, unknown>)
      : undefined;
  const directUrl =
    links.direct ||
    (typeof data.url === 'string' ? data.url : '') ||
    (typeof nested?.url === 'string' ? nested.url : '');

  if (res.status >= 200 && res.status < 300 && data.success !== false && directUrl) {
    return { directUrl, usedApiKey: apiKey };
  }

  throw new Error(
    (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `NodeImage 上传失败 (HTTP ${res.status})`
  );
}

/**
 * Direct-to-NodeImage upload for local sticker files with SHA-256 deduplication
 * and automatic lossless original caching in IndexedDB vault.
 */
export async function uploadLocalStickerDirect(
  file: File,
  profile: SharedProfile,
  options?: {
    customName?: string;
    group?: string;
    compressLargeStatic?: boolean;
    onNewApiKey?: (key: string) => void;
  }
): Promise<{
  item: CustomStickerItem;
  deduplicated: boolean;
}> {
  const prepared = await prepareStickerFileForUpload(file, {
    compressLargeStatic: options?.compressLargeStatic,
  });
  const sha256 = await computeBlobSha256(prepared);
  const existingList = await loadSharedCustomStickers();

  if (sha256) {
    const dup = existingList.find((x) => x.sha256 === sha256 && !x.localOnly);
    if (dup) {
      // Ensure original binary is backed up in local vault even for deduplicated items
      await putStickerVaultBlob({
        id: dup.id,
        sha256,
        mimeType: prepared.type || file.type || 'image/png',
        filename: prepared.name || file.name || `${dup.id}.png`,
        blob: prepared,
      });
      if (!dup.hasLocalBackup) {
        const updated = existingList.map((x) =>
          x.id === dup.id ? { ...x, hasLocalBackup: true, size: prepared.size } : x
        );
        await saveSharedCustomStickers(updated);
      }
      return { item: { ...dup, hasLocalBackup: true }, deduplicated: true };
    }
  }

  const ext = extFromMime(prepared.type, prepared.name || file.name);
  const filename = prepared.name || `sticker-${Date.now()}.${ext}`;
  const { directUrl } = await uploadBlobToNodeImageViaSw(
    prepared,
    filename,
    profile,
    options?.onNewApiKey
  );

  const id = `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const item: CustomStickerItem = {
    id,
    name: (options?.customName || '').trim().slice(0, 40) || cleanFileStem(file.name || ''),
    url: directUrl,
    addedAt: Date.now(),
    group: (options?.group || '').trim().slice(0, 24) || DEFAULT_STICKER_GROUP,
    ...(sha256 ? { sha256 } : {}),
    mimeType: prepared.type || file.type || mimeFromExt(filename),
    size: prepared.size,
    hasLocalBackup: true,
    localOnly: false,
  };

  await putStickerVaultBlob({
    id,
    sha256,
    mimeType: item.mimeType,
    filename,
    blob: prepared,
  });

  const latestList = await loadSharedCustomStickers();
  await saveSharedCustomStickers([item, ...latestList.filter((x) => x.url !== directUrl)]);
  return { item, deduplicated: false };
}

/**
 * Checks whether an image URL is alive by loading it in a detached Image element.
 */
export function checkImageUrlAlive(url: string, timeoutMs = 8000): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (!url || !isSafeStickerUrl(url, false)) {
      resolve(false);
      return;
    }
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
}

/**
 * Re-uploads a broken sticker from its lossless IndexedDB vault backup to NodeImage.
 */
export async function repairStickerFromVault(
  item: CustomStickerItem,
  profile: SharedProfile,
  onNewApiKey?: (key: string) => void
): Promise<CustomStickerItem> {
  let vaultRec = await getStickerVaultBlob(item.id);
  if (!vaultRec && item.sha256) {
    vaultRec = await getStickerVaultBlobBySha256(item.sha256);
  }
  if (!vaultRec?.blob) {
    throw new Error(`「${item.name}」在本地原图库中无备份（可能是纯外链添加），请先导入离线备份包或重新上传`);
  }

  const ext = extFromMime(vaultRec.mimeType, vaultRec.filename);
  const filename = vaultRec.filename || `${item.id}.${ext}`;
  const { directUrl } = await uploadBlobToNodeImageViaSw(
    vaultRec.blob,
    filename,
    profile,
    onNewApiKey
  );

  const list = await loadSharedCustomStickers();
  const updatedItem: CustomStickerItem = {
    ...item,
    url: directUrl,
    localOnly: false,
    hasLocalBackup: true,
  };
  await saveSharedCustomStickers(list.map((x) => (x.id === item.id ? updatedItem : x)));
  return updatedItem;
}

async function fetchImageBlobBestEffort(url: string): Promise<Blob | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal: controller.signal });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size > 0 && (blob.type.startsWith('image/') || !blob.type)) {
        return blob;
      }
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

interface BackupStickerManifestEntry {
  id: string;
  name: string;
  group: string;
  url: string;
  file?: string;
  sha256?: string;
  mimeType?: string;
  size?: number;
  addedAt: number;
}

interface StickerBackupPackManifest {
  schema: 'nodeseek-sticker-pack-backup-v1';
  id: string;
  name: string;
  description: string;
  exportedAt: string;
  coverFile?: string;
  files: string[];
  hostedUrls: Record<string, string>;
  stickers: BackupStickerManifestEntry[];
}

/**
 * Exports all custom stickers as a standard offline ZIP archive containing
 * `pack.json` (compatible with official sticker packs) + `images/<file>`.
 */
export async function exportCustomStickersZip(
  items: CustomStickerItem[],
  onProgress?: (done: number, total: number) => void
): Promise<{
  blob: Blob;
  filename: string;
  total: number;
  packedImages: number;
  urlOnlyCount: number;
  totalBytes: number;
}> {
  const zipEntries: ZipWriteEntry[] = [];
  const manifestStickers: BackupStickerManifestEntry[] = [];
  const officialFiles: string[] = [];
  const hostedUrls: Record<string, string> = {};
  let packedImages = 0;
  let urlOnlyCount = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    onProgress?.(i, items.length);

    let vaultRec = await getStickerVaultBlob(item.id);
    if (!vaultRec && item.sha256) {
      vaultRec = await getStickerVaultBlobBySha256(item.sha256);
    }

    let blob: Blob | null = vaultRec?.blob ?? null;
    if (!blob && !item.localOnly && isSafeStickerUrl(item.url, false)) {
      blob = await fetchImageBlobBestEffort(item.url);
      if (blob) {
        const sha = item.sha256 || (await computeBlobSha256(blob));
        const ext = extFromMime(blob.type, item.url);
        await putStickerVaultBlob({
          id: item.id,
          sha256: sha,
          mimeType: blob.type || mimeFromExt(`a.${ext}`),
          filename: `${safeFileBase(item.name, i)}.${ext}`,
          blob,
        });
      }
    }

    if (blob) {
      const ext = extFromMime(blob.type || item.mimeType || '', vaultRec?.filename || item.url);
      const imageFile = `${safeFileBase(item.name, i)}.${ext}`;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      zipEntries.push({ name: `images/${imageFile}`, data: bytes });
      officialFiles.push(imageFile);
      if (!item.localOnly && isSafeStickerUrl(item.url, false)) {
        hostedUrls[imageFile] = item.url;
      }
      const sha256 = item.sha256 || vaultRec?.sha256 || (await computeBlobSha256(blob));
      manifestStickers.push({
        id: item.id,
        name: item.name,
        group: item.group || DEFAULT_STICKER_GROUP,
        url: item.url,
        file: `images/${imageFile}`,
        sha256: sha256 || undefined,
        mimeType: blob.type || item.mimeType || mimeFromExt(imageFile),
        size: blob.size,
        addedAt: item.addedAt,
      });
      packedImages += 1;
    } else {
      manifestStickers.push({
        id: item.id,
        name: item.name,
        group: item.group || DEFAULT_STICKER_GROUP,
        url: item.url,
        sha256: item.sha256,
        mimeType: item.mimeType,
        size: item.size,
        addedAt: item.addedAt,
      });
      urlOnlyCount += 1;
    }
  }

  onProgress?.(items.length, items.length);

  const manifest: StickerBackupPackManifest = {
    schema: 'nodeseek-sticker-pack-backup-v1',
    id: 'custom-backup',
    name: '自定义表情离线备份',
    description: `包含 ${items.length} 个表情（含 ${packedImages} 张离线原图）`,
    exportedAt: new Date().toISOString(),
    coverFile: officialFiles[0],
    files: officialFiles,
    hostedUrls,
    stickers: manifestStickers,
  };

  zipEntries.unshift({
    name: 'pack.json',
    data: textEncoder.encode(JSON.stringify(manifest, null, 2) + '\n'),
  });

  const zipBlob = createZipBlob(zipEntries);
  const filename = `nodeseek-stickers-backup-${new Date().toISOString().slice(0, 10)}.zip`;
  return {
    blob: zipBlob,
    filename,
    total: items.length,
    packedImages,
    urlOnlyCount,
    totalBytes: zipBlob.size,
  };
}

/**
 * Imports a `.zip` backup archive (or legacy `.json` sticker export) with 3
 * restore modes: `restore`, `repair` (auto re-upload broken URLs), or `migrate`
 * (force re-upload all images to NodeImage).
 */
export async function importCustomStickersArchive(
  file: File,
  mode: BackupImportMode,
  profile: SharedProfile,
  options?: {
    onProgress?: (done: number, total: number, detail: string) => void;
    onNewApiKey?: (key: string) => void;
  }
): Promise<{
  added: number;
  updated: number;
  reuploaded: number;
  vaultRestored: number;
  failed: number;
  errors: string[];
}> {
  const existing = await loadSharedCustomStickers();
  const byId = new Map(existing.map((x) => [x.id, x]));
  const byUrl = new Map(existing.map((x) => [x.url, x]));
  const bySha = new Map(existing.filter((x) => x.sha256).map((x) => [x.sha256!, x]));

  const isJson =
    file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';

  if (isJson) {
    const raw = JSON.parse(await file.text()) as unknown;
    const arr = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as { stickers?: unknown }).stickers)
        ? (raw as { stickers: unknown[] }).stickers
        : null;
    if (!arr) throw new Error('JSON 文件不是有效的表情数组格式');
    const created: CustomStickerItem[] = [];
    for (const row of arr) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Partial<CustomStickerItem>;
      const url = typeof r.url === 'string' ? r.url.trim() : '';
      if (!url || !isSafeStickerUrl(url, false) || byUrl.has(url)) continue;
      const item: CustomStickerItem = {
        id: r.id || `cs-${Date.now()}-${created.length}-${Math.random().toString(36).slice(2, 6)}`,
        name: (r.name || '自定义表情').trim().slice(0, 40),
        url,
        group: (r.group || DEFAULT_STICKER_GROUP).trim().slice(0, 24),
        sha256: r.sha256,
        addedAt: r.addedAt || Date.now() - created.length,
        localOnly: false,
      };
      byUrl.set(url, item);
      created.push(item);
    }
    if (created.length > 0) {
      await saveSharedCustomStickers([...created, ...existing]);
    }
    return {
      added: created.length,
      updated: 0,
      reuploaded: 0,
      vaultRestored: 0,
      failed: 0,
      errors: [],
    };
  }

  // Standard ZIP archive import
  const entries = await readZipEntries(await file.arrayBuffer());
  const entryMap = new Map(entries.map((e) => [e.name.replace(/^\/+/, ''), e.data]));

  const manifestRaw = entryMap.get('pack.json') || entryMap.get('manifest.json');
  let records: BackupStickerManifestEntry[] = [];

  if (manifestRaw) {
    const parsed = JSON.parse(textDecoder.decode(manifestRaw)) as Partial<StickerBackupPackManifest>;
    if (Array.isArray(parsed.stickers) && parsed.stickers.length > 0) {
      records = parsed.stickers;
    } else if (Array.isArray(parsed.files)) {
      // Also supports importing an official-format pack.json ZIP directly!
      records = parsed.files.map((fname, idx) => ({
        id: `cs-imp-${Date.now()}-${idx}`,
        name: cleanFileStem(fname),
        group: parsed.name || DEFAULT_STICKER_GROUP,
        url: parsed.hostedUrls?.[fname] || '',
        file: entryMap.has(`images/${fname}`) ? `images/${fname}` : fname,
        addedAt: Date.now() - idx,
      }));
    }
  } else {
    // Plain folder ZIP of raw images without pack.json — upload directly!
    const imageEntries = entries.filter((e) => /\.(png|jpe?g|gif|webp|avif)$/i.test(e.name));
    records = imageEntries.map((e, idx) => ({
      id: `cs-zip-${Date.now()}-${idx}`,
      name: cleanFileStem(e.name.split('/').pop() || `sticker-${idx + 1}`),
      group: DEFAULT_STICKER_GROUP,
      url: '',
      file: e.name,
      addedAt: Date.now() - idx,
    }));
  }

  if (records.length === 0) {
    throw new Error('ZIP 中未找到可导入的表情清单或图片文件');
  }

  let added = 0;
  let updated = 0;
  let reuploaded = 0;
  let vaultRestored = 0;
  let failed = 0;
  const errors: string[] = [];
  const nextList = [...existing];

  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    options?.onProgress?.(i, records.length, rec.name || `第 ${i + 1} 张`);

    const imgBytes = rec.file ? entryMap.get(rec.file.replace(/^\/+/, '')) : undefined;
    const imgBlob = imgBytes
      ? new Blob(
          [imgBytes.buffer.slice(imgBytes.byteOffset, imgBytes.byteOffset + imgBytes.byteLength) as ArrayBuffer],
          { type: rec.mimeType || mimeFromExt(rec.file || '') }
        )
      : null;

    let finalUrl = (rec.url || '').trim();
    const sha256 = rec.sha256 || (imgBlob ? await computeBlobSha256(imgBlob) : '');

    try {
      const needsUpload =
        mode === 'migrate'
          ? Boolean(imgBlob)
          : !finalUrl || !isSafeStickerUrl(finalUrl, false)
            ? Boolean(imgBlob)
            : mode === 'repair'
              ? Boolean(imgBlob) && !(await checkImageUrlAlive(finalUrl, 6000))
              : false;

      if (needsUpload && imgBlob) {
        const fname = (rec.file?.split('/').pop() || `${rec.id}.png`).trim();
        const uploaded = await uploadBlobToNodeImageViaSw(
          imgBlob,
          fname,
          profile,
          options?.onNewApiKey
        );
        finalUrl = uploaded.directUrl;
        reuploaded += 1;
      }

      if (!finalUrl || !isSafeStickerUrl(finalUrl, false)) {
        failed += 1;
        errors.push(`「${rec.name}」缺少有效公网链接且归档内无对应原图`);
        continue;
      }

      const matched =
        (rec.id && byId.get(rec.id)) ||
        (sha256 && bySha.get(sha256)) ||
        byUrl.get(finalUrl);

      const finalId = matched?.id || rec.id || `cs-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

      if (imgBlob) {
        await putStickerVaultBlob({
          id: finalId,
          sha256,
          mimeType: imgBlob.type || rec.mimeType || 'image/png',
          filename: rec.file?.split('/').pop() || `${finalId}.png`,
          blob: imgBlob,
        });
        vaultRestored += 1;
      }

      const mergedItem: CustomStickerItem = {
        id: finalId,
        name: (rec.name || matched?.name || '自定义表情').trim().slice(0, 40),
        url: finalUrl,
        group: (rec.group || matched?.group || DEFAULT_STICKER_GROUP).trim().slice(0, 24),
        ...(sha256 ? { sha256 } : {}),
        mimeType: rec.mimeType || imgBlob?.type || matched?.mimeType,
        size: imgBlob?.size || rec.size || matched?.size,
        hasLocalBackup: Boolean(imgBlob || matched?.hasLocalBackup),
        addedAt: matched?.addedAt || rec.addedAt || Date.now(),
        localOnly: false,
      };

      if (matched) {
        const idx = nextList.findIndex((x) => x.id === matched.id);
        if (idx >= 0) nextList[idx] = mergedItem;
        updated += 1;
      } else {
        nextList.unshift(mergedItem);
        byId.set(finalId, mergedItem);
        byUrl.set(finalUrl, mergedItem);
        if (sha256) bySha.set(sha256, mergedItem);
        added += 1;
      }
    } catch (err) {
      failed += 1;
      errors.push(`「${rec.name}」：${err instanceof Error ? err.message : '导入失败'}`);
    }
  }

  options?.onProgress?.(records.length, records.length, '');
  await saveSharedCustomStickers(nextList);

  return { added, updated, reuploaded, vaultRestored, failed, errors };
}
