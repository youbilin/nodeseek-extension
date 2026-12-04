/* ==========================================================================
   Cross-Device Cloud Sync (`chrome.storage.sync`) & WebDAV Backup Manager
   ========================================================================== */

import { buildBackupStoragePatch, type BackupImportMode } from '../shared/backup-merge';
import {
  buildBasicAuthHeader,
  buildSnapshotFilename,
  buildSyncPayloads,
  filterBackupExportData,
  loadWebDavConfig,
  parseSyncSnapshot,
  resolveWebDavTarget,
  saveWebDavConfig,
  SYNC_KEY_ENH,
  SYNC_KEY_EXT,
  SYNC_KEY_PROFILE,
  SYNC_META_LOCAL_KEY,
  SYNC_STICKER_CHUNK_KEYS,
  type WebDavConfig,
} from '../shared/cloud-sync';
import { loadExtEnhancements } from '../shared/ext-enhancements';
import { loadExtSettings } from '../shared/ext-settings';
import { loadSharedCustomStickers, loadSharedProfile } from '../shared/preferences-store';
import type {
  CloudSyncActionResponse,
  FetchExchangeRatesResponse,
  WebDavActionResponse,
} from '../shared/protocol';
import {
  DEFAULT_EXCHANGE_RATES,
  EXCHANGE_RATES_CACHE_KEY,
  type CurrencyCode,
} from '../shared/trade-calc';
import { syncBadgeAlarm } from './badge-poller';
import { syncKeywordRadarAlarm } from './keyword-radar';
import { broadcastColorModeToNodeSeekTabs, syncRegisteredThemeScript } from './script-manager';

export const WEBDAV_AUTO_BACKUP_ALARM = 'ns-ext-webdav-auto-backup';
const SYNC_KEYS: readonly string[] = [
  SYNC_KEY_EXT,
  SYNC_KEY_PROFILE,
  SYNC_KEY_ENH,
  ...SYNC_STICKER_CHUNK_KEYS,
];

let suppressLocalEchoUntil = 0;
let suppressSyncEchoUntil = 0;
let autoPushTimer: ReturnType<typeof setTimeout> | null = null;

export async function pushToCloudSync(): Promise<CloudSyncActionResponse> {
  if (!chrome.storage?.sync) {
    return { ok: false, message: '当前浏览器环境不支持 chrome.storage.sync' };
  }
  const [ext, profile, enhancements, customStickers] = await Promise.all([
    loadExtSettings(),
    loadSharedProfile(),
    loadExtEnhancements(),
    loadSharedCustomStickers(),
  ]);

  const updatedAt = Date.now();
  const { payload, staleKeys, totalBytes, truncated } = buildSyncPayloads({
    ext,
    profile,
    enhancements,
    customStickers,
    updatedAt,
  });

  suppressSyncEchoUntil = Date.now() + 2500;
  await chrome.storage.sync.set(payload);
  if (staleKeys.length > 0) {
    await chrome.storage.sync.remove(staleKeys).catch(() => {});
  }
  await chrome.storage.local.set({
    [SYNC_META_LOCAL_KEY]: {
      lastPushAt: updatedAt,
      lastBytesUsed: totalBytes,
    },
  });

  const kb = (totalBytes / 1024).toFixed(1);
  return {
    ok: true,
    updatedAt,
    bytesUsed: totalBytes,
    message: truncated
      ? `已同步核心配置与自定义表情至 Chrome 云端（${kb} KB，超出单键配额的部分长列表已精简）`
      : `已推送核心配置与 ${customStickers.length} 个自定义表情至 Chrome 云端（${kb} KB）`,
  };
}

export async function pullFromCloudSync(
  mode: BackupImportMode = 'merge'
): Promise<CloudSyncActionResponse> {
  if (!chrome.storage?.sync) {
    return { ok: false, message: '当前浏览器环境不支持 chrome.storage.sync' };
  }
  const [raw, localAll] = await Promise.all([
    chrome.storage.sync.get([...SYNC_KEYS]),
    chrome.storage.local.get(null),
  ]);
  const { localPatch, latestUpdatedAt, foundCount } = parseSyncSnapshot(raw);
  if (foundCount === 0) {
    return { ok: false, message: 'Chrome 云端暂无已同步的配置记录' };
  }

  const { patch } = buildBackupStoragePatch(localAll, localPatch, mode);

  suppressLocalEchoUntil = Date.now() + 2500;
  await chrome.storage.local.set({
    ...patch,
    [SYNC_META_LOCAL_KEY]: {
      lastPullAt: Date.now(),
    },
  });

  const [settings, enh] = await Promise.all([loadExtSettings(), loadExtEnhancements()]);
  await syncRegisteredThemeScript(settings);
  await syncBadgeAlarm(settings);
  await syncKeywordRadarAlarm(enh);
  await broadcastColorModeToNodeSeekTabs(settings.colorMode);

  return {
    ok: true,
    updatedAt: latestUpdatedAt || Date.now(),
    message:
      mode === 'merge'
        ? `已从 Chrome 云端智能合并 ${foundCount} 组配置并实时同步`
        : `已从 Chrome 云端拉取覆盖 ${foundCount} 组配置并实时同步`,
  };
}

export function scheduleAutoCloudSyncPush(): void {
  if (Date.now() < suppressLocalEchoUntil) return;
  if (autoPushTimer) clearTimeout(autoPushTimer);
  autoPushTimer = setTimeout(() => {
    autoPushTimer = null;
    void (async () => {
      const settings = await loadExtSettings();
      if (!settings.cloudSyncEnabled) return;
      await pushToCloudSync();
    })().catch(() => {
      // Silent background sync error; user can trigger manual push to inspect
    });
  }, 1500);
}

export async function handleSyncStorageChanged(
  changes: Record<string, chrome.storage.StorageChange>
): Promise<void> {
  if (Date.now() < suppressSyncEchoUntil) return;
  const touched = SYNC_KEYS.some((k) => Boolean(changes[k]));
  if (!touched) return;

  const settings = await loadExtSettings();
  if (!settings.cloudSyncEnabled) return;

  await pullFromCloudSync();
}

export async function handleWebDavAction(
  action: 'test' | 'upload' | 'download' | 'sync',
  mode: BackupImportMode = 'merge'
): Promise<WebDavActionResponse> {
  const config = await loadWebDavConfig();
  const target = resolveWebDavTarget(config);
  if (!target.ok) {
    return { ok: false, message: target.error };
  }

  const hasPerm = await chrome.permissions.contains({ origins: [target.originPattern] });
  if (!hasPerm) {
    return {
      ok: false,
      message: `尚未授予 ${target.originPattern} 访问权限，请在侧边栏重新点击并允许授权`,
    };
  }

  const headers: Record<string, string> = {};
  if (config.username || config.password) {
    headers.Authorization = buildBasicAuthHeader(config.username, config.password);
  }

  try {
    if (action === 'test') {
      const res = await fetch(config.endpointUrl, {
        method: 'OPTIONS',
        headers,
      });
      if (res.ok || res.status === 405 || res.status === 207) {
        return { ok: true, message: `WebDAV 连接正常 (HTTP ${res.status})` };
      }
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: `鉴权失败 (HTTP ${res.status})，请检查用户名与应用密码` };
      }
      return { ok: false, message: `服务器响应异常 (HTTP ${res.status})` };
    }

    if (action === 'sync') {
      // Bi-directional WebDAV sync: pull remote (if exists) -> smart merge local -> upload merged
      let pulledKeys = 0;
      const getRes = await fetch(target.fileUrl, {
        method: 'GET',
        headers: { ...headers, Accept: 'application/json' },
      });
      if (getRes.status === 401 || getRes.status === 403) {
        return { ok: false, message: `鉴权失败 (HTTP ${getRes.status})，请检查 WebDAV 账号密码` };
      }
      if (getRes.ok) {
        const parsed = (await getRes.json().catch(() => null)) as {
          data?: Record<string, unknown>;
        } | null;
        if (parsed && typeof parsed.data === 'object' && parsed.data && !Array.isArray(parsed.data)) {
          const localAll = await chrome.storage.local.get(null);
          const { patch: sanitized, acceptedKeys } = buildBackupStoragePatch(
            localAll,
            parsed.data,
            'merge'
          );
          if (acceptedKeys > 0) {
            pulledKeys = acceptedKeys;
            suppressLocalEchoUntil = Date.now() + 2500;
            await chrome.storage.local.set(sanitized);
            const [nextSettings, nextEnh] = await Promise.all([
              loadExtSettings(),
              loadExtEnhancements(),
            ]);
            await syncRegisteredThemeScript(nextSettings);
            await syncBadgeAlarm(nextSettings);
            await syncKeywordRadarAlarm(nextEnh);
            await broadcastColorModeToNodeSeekTabs(nextSettings.colorMode);
          }
        }
      } else if (getRes.status !== 404) {
        return { ok: false, message: `拉取云端失败 (HTTP ${getRes.status})` };
      }

      const mergedAll = await chrome.storage.local.get(null);
      const cleanData = filterBackupExportData(mergedAll);
      const body = JSON.stringify(
        {
          schema: 'nodeseek-extension-backup-v2',
          exportedAt: new Date().toISOString(),
          data: cleanData,
        },
        null,
        2
      );
      const putRes = await fetch(target.fileUrl, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body,
      });
      if (!putRes.ok) {
        return { ok: false, message: `上传失败 (HTTP ${putRes.status})，请确认目标目录已存在` };
      }
      const now = Date.now();
      await saveWebDavConfig({ lastUploadAt: now, lastDownloadAt: now });
      return {
        ok: true,
        importedKeys: pulledKeys,
        message: `双向同步完成（合并 ${pulledKeys} 项并上传 ${(body.length / 1024).toFixed(1)} KB 至 ${config.filename}）`,
      };
    }

    if (action === 'upload') {
      const all = await chrome.storage.local.get(null);
      const cleanData = filterBackupExportData(all);
      const body = JSON.stringify(
        {
          schema: 'nodeseek-extension-backup-v2',
          exportedAt: new Date().toISOString(),
          data: cleanData,
        },
        null,
        2
      );

      const res = await fetch(target.fileUrl, {
        method: 'PUT',
        headers: {
          ...headers,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body,
      });

      if (!res.ok) {
        return {
          ok: false,
          message:
            res.status === 401 || res.status === 403
              ? `上传鉴权失败 (HTTP ${res.status})，请检查 WebDAV 账号密码`
              : `上传失败 (HTTP ${res.status})，请确认目标目录已存在`,
        };
      }

      // Optionally persist a dated snapshot copy & rotate old snapshots beyond keepSnapshots
      let snapshotNote = '';
      const maxSnapshots = Math.max(1, config.keepSnapshots ?? 1);
      let nextHistory = [...(config.snapshotHistory ?? [])];

      if (maxSnapshots > 1) {
        const snapName = buildSnapshotFilename(config.filename);
        const snapTarget = resolveWebDavTarget({ ...config, filename: snapName });
        if (snapTarget.ok) {
          try {
            const snapRes = await fetch(snapTarget.fileUrl, {
              method: 'PUT',
              headers: {
                ...headers,
                'Content-Type': 'application/json; charset=utf-8',
              },
              body,
            });
            if (snapRes.ok) {
              snapshotNote = ` + 快照 ${snapName}`;
              nextHistory = [...nextHistory.filter((n) => n !== snapName), snapName];
              // Prune oldest dated snapshots beyond (keepSnapshots - 1)
              const maxDated = maxSnapshots - 1;
              while (nextHistory.length > maxDated) {
                const oldest = nextHistory.shift();
                if (!oldest || oldest === config.filename) continue;
                const delTarget = resolveWebDavTarget({ ...config, filename: oldest });
                if (delTarget.ok) {
                  try {
                    await fetch(delTarget.fileUrl, { method: 'DELETE', headers });
                  } catch {
                    // Best-effort cleanup
                  }
                }
              }
            }
          } catch {
            // Best-effort dated snapshot; primary upload already succeeded
          }
        }
      }

      await saveWebDavConfig({ lastUploadAt: Date.now(), snapshotHistory: nextHistory });
      return {
        ok: true,
        message: `已上传云端备份至 ${config.filename}${snapshotNote}（${(body.length / 1024).toFixed(1)} KB）`,
      };
    }

    // action === 'download'
    const res = await fetch(target.fileUrl, {
      method: 'GET',
      headers: {
        ...headers,
        Accept: 'application/json',
      },
    });
    if (res.status === 404) {
      return { ok: false, message: `云端未找到备份文件 ${config.filename}` };
    }
    if (!res.ok) {
      return { ok: false, message: `拉取失败 (HTTP ${res.status})` };
    }

    const parsed = (await res.json()) as { data?: Record<string, unknown> };
    if (!parsed || typeof parsed.data !== 'object' || !parsed.data || Array.isArray(parsed.data)) {
      return { ok: false, message: '云端备份文件格式无效，缺少 data 对象' };
    }

    const localAll = await chrome.storage.local.get(null);
    const { patch: sanitized, acceptedKeys } = buildBackupStoragePatch(
      localAll,
      parsed.data,
      mode
    );

    if (acceptedKeys === 0) {
      return { ok: false, message: '云端备份中未找到有效的 NodeSeek 扩展配置项' };
    }

    suppressLocalEchoUntil = Date.now() + 2500;
    await chrome.storage.local.set(sanitized);
    await saveWebDavConfig({ lastDownloadAt: Date.now() });

    const [nextSettings, nextEnh] = await Promise.all([loadExtSettings(), loadExtEnhancements()]);
    await syncRegisteredThemeScript(nextSettings);
    await syncBadgeAlarm(nextSettings);
    await syncKeywordRadarAlarm(nextEnh);
    await broadcastColorModeToNodeSeekTabs(nextSettings.colorMode);

    return {
      ok: true,
      importedKeys: acceptedKeys,
      message:
        mode === 'merge'
          ? `已从 WebDAV 智能合并 ${acceptedKeys} 项配置并实时同步`
          : `已从 WebDAV 覆盖恢复 ${acceptedKeys} 项配置并实时同步`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `WebDAV 请求失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function syncWebDavBackupAlarm(config?: WebDavConfig): Promise<void> {
  const cfg = config ?? (await loadWebDavConfig());
  await chrome.alarms.clear(WEBDAV_AUTO_BACKUP_ALARM);
  if (!cfg.autoBackupEnabled || !cfg.endpointUrl.trim()) return;
  const hours = Math.max(1, Math.min(168, cfg.autoBackupHours ?? 24));
  chrome.alarms.create(WEBDAV_AUTO_BACKUP_ALARM, {
    delayInMinutes: Math.max(5, hours * 60),
    periodInMinutes: hours * 60,
  });
}

export async function runScheduledWebDavBackup(): Promise<void> {
  const cfg = await loadWebDavConfig();
  if (!cfg.autoBackupEnabled || !cfg.endpointUrl.trim()) return;
  await handleWebDavAction('upload');
}

/**
 * Fetches live reference FX rates (base CNY) from public no-key open.er-api.com
 * after the Side Panel obtains dynamic optional host permission for that origin.
 */
export async function fetchLiveExchangeRates(): Promise<FetchExchangeRatesResponse> {
  const originPattern = 'https://open.er-api.com/*';
  const hasPerm = await chrome.permissions.contains({ origins: [originPattern] });
  if (!hasPerm) {
    return { ok: false, message: '尚未授予汇率接口访问权限，请点击刷新并允许授权' };
  }

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/CNY', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, message: `汇率接口响应异常 (HTTP ${res.status})` };
    }
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
    const raw = json.rates;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, message: '汇率返回格式无效' };
    }

    const toCny = (code: CurrencyCode): number => {
      if (code === 'CNY') return 1;
      const perCny = Number(raw[code]);
      if (!Number.isFinite(perCny) || perCny <= 0) return DEFAULT_EXCHANGE_RATES[code];
      return Math.round((1 / perCny) * 10000) / 10000;
    };

    const rates: Record<CurrencyCode, number> = {
      CNY: 1,
      USD: toCny('USD'),
      EUR: toCny('EUR'),
      GBP: toCny('GBP'),
      HKD: toCny('HKD'),
      JPY: toCny('JPY'),
    };
    const fetchedAt = Date.now();
    await chrome.storage.local.set({
      [EXCHANGE_RATES_CACHE_KEY]: { rates, fetchedAt, source: 'open.er-api.com' },
    });
    return {
      ok: true,
      rates,
      fetchedAt,
      message: `已刷新参考汇率（1 USD ≈ ¥${rates.USD.toFixed(3)}）`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `获取汇率失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
