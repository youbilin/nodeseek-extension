/* ==========================================================================
   IndexedDB Lossless Sticker Backup Vault

   Stores original uploaded image binaries (`Blob`, preserving animated GIF /
   WebP frames losslessly) inside Chrome extension origin IndexedDB so:
     1. `chrome.storage.local` stays tiny and fast (metadata only).
     2. Offline ZIP backup packs real image files with zero network overhead.
     3. If NodeImage or any third-party host expires/404s, broken stickers can
        be re-uploaded in one click from the local lossless vault.
   ========================================================================== */

const DB_NAME = 'ns_ext_sticker_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export interface StickerVaultRecord {
  id: string;
  sha256: string;
  mimeType: string;
  filename: string;
  size: number;
  blob: Blob;
  updatedAt: number;
}

export interface StickerVaultStats {
  count: number;
  totalBytes: number;
  ids: Set<string>;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openVaultDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('sha256', 'sha256', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('无法打开本地表情原图备份库 (IndexedDB)'));
    };
  });
  return dbPromise;
}

export async function putStickerVaultBlob(record: {
  id: string;
  sha256?: string;
  mimeType?: string;
  filename: string;
  blob: Blob;
}): Promise<void> {
  const db = await openVaultDb();
  const entry: StickerVaultRecord = {
    id: record.id,
    sha256: record.sha256 || '',
    mimeType: record.mimeType || record.blob.type || 'image/png',
    filename: record.filename || `${record.id}.png`,
    size: record.blob.size,
    blob: record.blob,
    updatedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('写入原图备份库失败'));
  });
}

export async function getStickerVaultBlob(id: string): Promise<StickerVaultRecord | null> {
  if (!id) return null;
  const db = await openVaultDb();
  return new Promise<StickerVaultRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as StickerVaultRecord | undefined) ?? null);
    req.onerror = () => reject(req.error || new Error('读取原图备份库失败'));
  });
}

export async function getStickerVaultBlobBySha256(
  sha256: string
): Promise<StickerVaultRecord | null> {
  if (!sha256) return null;
  const db = await openVaultDb();
  return new Promise<StickerVaultRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const idx = tx.objectStore(STORE_NAME).index('sha256');
    const req = idx.get(sha256);
    req.onsuccess = () => resolve((req.result as StickerVaultRecord | undefined) ?? null);
    req.onerror = () => reject(req.error || new Error('按哈希读取原图备份库失败'));
  });
}

export async function deleteStickerVaultBlob(id: string): Promise<void> {
  if (!id) return;
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('删除原图备份失败'));
  });
}

export async function clearStickerVault(): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('清空原图备份库失败'));
  });
}

export async function getStickerVaultStats(): Promise<StickerVaultStats> {
  const db = await openVaultDb();
  return new Promise<StickerVaultStats>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.openCursor();
    let count = 0;
    let totalBytes = 0;
    const ids = new Set<string>();

    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve({ count, totalBytes, ids });
        return;
      }
      const row = cursor.value as StickerVaultRecord;
      count += 1;
      ids.add(row.id);
      totalBytes += Number(row.size || row.blob?.size || 0);
      cursor.continue();
    };
    req.onerror = () => reject(req.error || new Error('统计原图备份库失败'));
  });
}
