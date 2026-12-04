import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_STICKER_GROUP,
  MAX_CUSTOM_STICKERS,
  THEME_OFFICIAL_STICKER_GROUPS,
  customStickerMarkdown,
  isSafeStickerUrl,
} from '@ns-shared/services/stickers';
import type { CustomStickerItem } from '@ns-shared/types/nodeseek';
import {
  encodeWebDavSyncToken,
  loadWebDavConfig,
  resolveWebDavTarget,
} from '../../shared/cloud-sync';
import {
  SHARED_CUSTOM_STICKERS_KEY,
  loadSharedCustomStickers,
  saveSharedCustomStickers,
  type SharedProfile,
} from '../../shared/preferences-store';
import type {
  CloudSyncActionResponse,
  NodeImageFetchKeyResponse,
  WebDavActionResponse,
} from '../../shared/protocol';
import {
  checkImageUrlAlive,
  exportCustomStickersZip,
  importCustomStickersArchive,
  repairStickerFromVault,
  uploadLocalStickerDirect,
  type BackupImportMode,
} from '../../shared/sticker-backup';
import {
  clearStickerVault,
  deleteStickerVaultBlob,
  getStickerVaultStats,
} from '../../shared/sticker-vault';
import { SectionCard, SegmentedControl, ToggleRow } from './UiControls';

interface FailedUploadItem {
  id: string;
  file: File;
  error: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function StickersTab({
  profile,
  onUpdateProfile,
  onNotify,
}: {
  profile: SharedProfile;
  onUpdateProfile: (patch: Partial<SharedProfile>) => void;
  onNotify: (msg: string, kind?: 'info' | 'success' | 'warn') => void;
}) {
  const [stickers, setStickers] = useState<CustomStickerItem[]>([]);
  const [vaultIds, setVaultIds] = useState<Set<string>>(() => new Set());
  const [vaultBytes, setVaultBytes] = useState(0);

  // Upload controls
  const [targetGroup, setTargetGroup] = useState(DEFAULT_STICKER_GROUP);
  const [compressLargeStatic, setCompressLargeStatic] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [failedUploads, setFailedUploads] = useState<FailedUploadItem[]>([]);
  const [showUrlBatch, setShowUrlBatch] = useState(false);
  const [urlBatchText, setUrlBatchText] = useState('');

  // Filtering & inline edit
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('__all__');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState('');

  // Health check & Backup/Restore
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthSummary, setHealthSummary] = useState<string>('');
  const [repairing, setRepairing] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [importingArchive, setImportingArchive] = useState(false);
  const [importMode, setImportMode] = useState<BackupImportMode>('repair');
  const [backupProgress, setBackupProgress] = useState('');
  const [backupNotice, setBackupNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [syncingStickers, setSyncingStickers] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const refreshStickersAndVault = useCallback(async () => {
    const [list, stats] = await Promise.all([
      loadSharedCustomStickers(),
      getStickerVaultStats().catch(() => ({ count: 0, totalBytes: 0, ids: new Set<string>() })),
    ]);
    setStickers(list);
    setVaultIds(stats.ids);
    setVaultBytes(stats.totalBytes);
  }, []);

  useEffect(() => {
    void refreshStickersAndVault();
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === 'local' && changes[SHARED_CUSTOM_STICKERS_KEY]) {
        void refreshStickersAndVault();
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [refreshStickersAndVault]);

  const handleSaveApiKey = useCallback(
    (key: string) => {
      onUpdateProfile({ nodeImageApiKey: key });
    },
    [onUpdateProfile]
  );

  const runUploadQueue = useCallback(
    async (files: File[]) => {
      const imgs = files.filter((f) => f.type.startsWith('image/'));
      if (imgs.length === 0 || uploading) return;

      setUploading(true);
      setUploadProgress({ done: 0, total: imgs.length, label: imgs[0].name || '图片' });

      let uploadedCount = 0;
      let dedupCount = 0;
      const newFailures: FailedUploadItem[] = [];

      for (let i = 0; i < imgs.length; i += 1) {
        const f = imgs[i];
        setUploadProgress({ done: i, total: imgs.length, label: f.name || `图片 ${i + 1}` });
        try {
          const res = await uploadLocalStickerDirect(f, profile, {
            group: targetGroup.trim() || DEFAULT_STICKER_GROUP,
            compressLargeStatic,
            onNewApiKey: handleSaveApiKey,
          });
          if (res.deduplicated) dedupCount += 1;
          else uploadedCount += 1;
        } catch (err) {
          newFailures.push({
            id: `fail-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            file: f,
            error: err instanceof Error ? err.message : 'NodeImage 上传失败',
          });
        }
      }

      setUploadProgress({ done: imgs.length, total: imgs.length, label: '' });
      await refreshStickersAndVault();
      if (newFailures.length > 0) {
        setFailedUploads((prev) => [...newFailures, ...prev].slice(0, 20));
      }

      if (uploadedCount > 0 && newFailures.length === 0) {
        const extra = dedupCount > 0 ? `，跳过 ${dedupCount} 张重复` : '';
        onNotify(`已直传 ${uploadedCount} 张至 NodeImage 并留底原图${extra}`, 'success');
      } else if (dedupCount > 0 && uploadedCount === 0 && newFailures.length === 0) {
        onNotify(`检测到 ${dedupCount} 张相同表情已存在，已自动去重并补全原图备份`, 'info');
      } else if (newFailures.length > 0) {
        onNotify(
          `上传完成：成功 ${uploadedCount} 张，失败 ${newFailures.length} 张（可单独重试）`,
          'warn'
        );
      }

      setUploading(false);
      window.setTimeout(() => setUploadProgress(null), 600);
    },
    [
      uploading,
      profile,
      targetGroup,
      compressLargeStatic,
      handleSaveApiKey,
      refreshStickersAndVault,
      onNotify,
    ]
  );

  // Global Ctrl+V paste support while StickersTab is active
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        // Still allow pasting image files even if focus is inside an input
        const items = e.clipboardData?.items ? Array.from(e.clipboardData.items) : [];
        const hasImage = items.some((it) => it.kind === 'file' && it.type.startsWith('image/'));
        if (!hasImage) return;
      }
      const items = e.clipboardData?.items ? Array.from(e.clipboardData.items) : [];
      const imgs: File[] = [];
      for (const it of items) {
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) imgs.push(f);
        }
      }
      if (imgs.length > 0) {
        e.preventDefault();
        void runUploadQueue(imgs);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [runUploadQueue]);

  const retryFailedItem = async (entry: FailedUploadItem) => {
    if (uploading) return;
    setFailedUploads((prev) => prev.filter((x) => x.id !== entry.id));
    await runUploadQueue([entry.file]);
  };

  const handleQuickFetchKey = async () => {
    const res = (await chrome.runtime.sendMessage({
      type: 'NS_EXT_NODEIMAGE_FETCH_KEY',
    })) as NodeImageFetchKeyResponse | undefined;
    if (res?.ok && res.apiKey) {
      handleSaveApiKey(res.apiKey);
      onNotify('已获取 NodeImage API Key，可点击重试上传', 'success');
    } else {
      onNotify(res?.message || '请先打开 nodeimage.com 登录', 'warn');
    }
  };

  const handleAddBatchUrls = async () => {
    const lines = urlBatchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existing = await loadSharedCustomStickers();
    const seen = new Set(existing.map((x) => x.url));
    const created: CustomStickerItem[] = [];
    const grp = targetGroup.trim() || DEFAULT_STICKER_GROUP;

    for (const line of lines) {
      let name = '';
      let url = '';
      const mdMatch = /!\[([^\]]*)\]\(\s*(https?:\/\/[^\s)]+)\s*\)/i.exec(line);
      if (mdMatch) {
        name = mdMatch[1].replace(/^sticker:(?:custom:)?/i, '').trim();
        url = mdMatch[2].trim();
      } else if (line.includes('|')) {
        const idx = line.indexOf('|');
        const left = line.slice(0, idx).trim();
        const right = line.slice(idx + 1).trim();
        if (isSafeStickerUrl(right, false)) {
          name = left;
          url = right;
        }
      } else {
        const m = /(https?:\/\/[^\s"'<>)]+)/i.exec(line);
        if (m) url = m[1].trim();
      }
      if (!url || !isSafeStickerUrl(url, false) || seen.has(url)) continue;
      seen.add(url);
      created.push({
        id: `cs-${Date.now()}-${created.length}-${Math.random().toString(36).slice(2, 6)}`,
        name: (name || '自定义表情').slice(0, 40),
        url,
        group: grp,
        addedAt: Date.now() - created.length,
        localOnly: false,
      });
    }

    if (created.length === 0) {
      onNotify('未识别到有效的新图片直链', 'warn');
      return;
    }

    await saveSharedCustomStickers([...created, ...existing]);
    setUrlBatchText('');
    setShowUrlBatch(false);
    await refreshStickersAndVault();
    onNotify(`已添加 ${created.length} 个外链表情并实时同步`, 'success');
  };

  const toggleOfficialPack = (groupId: string) => {
    const exists = profile.enabledThemeStickerGroups.includes(groupId);
    const next = exists
      ? profile.enabledThemeStickerGroups.filter((id) => id !== groupId)
      : [...profile.enabledThemeStickerGroups, groupId];
    onUpdateProfile({ enabledThemeStickerGroups: next });
  };

  const allGroups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of stickers) {
      const g = item.group || DEFAULT_STICKER_GROUP;
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [stickers]);

  const filteredStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stickers.filter((item) => {
      const grp = item.group || DEFAULT_STICKER_GROUP;
      if (activeGroupFilter !== '__all__' && grp !== activeGroupFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !grp.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [stickers, activeGroupFilter, searchQuery]);

  const backedUpCount = useMemo(
    () => stickers.filter((s) => vaultIds.has(s.id) || s.hasLocalBackup).length,
    [stickers, vaultIds]
  );

  const handlePin = async (id: string) => {
    const target = stickers.find((x) => x.id === id);
    if (!target) return;
    await saveSharedCustomStickers([target, ...stickers.filter((x) => x.id !== id)]);
    await refreshStickersAndVault();
  };

  const handleDelete = async (id: string) => {
    await saveSharedCustomStickers(stickers.filter((x) => x.id !== id));
    await deleteStickerVaultBlob(id).catch(() => {});
    setBrokenIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    await refreshStickersAndVault();
  };

  const handleCopyMarkdown = async (item: CustomStickerItem) => {
    try {
      await navigator.clipboard.writeText(customStickerMarkdown(item));
      onNotify(`已复制「${item.name}」Markdown`, 'success');
    } catch {
      onNotify('复制失败，请检查剪贴板权限', 'warn');
    }
  };

  const startEdit = (item: CustomStickerItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditGroup(item.group || DEFAULT_STICKER_GROUP);
  };

  const commitEdit = async () => {
    if (!editingId) return;
    const cleanName = editName.trim().slice(0, 40);
    const cleanGroup = editGroup.trim().slice(0, 24) || DEFAULT_STICKER_GROUP;
    if (!cleanName) return;
    await saveSharedCustomStickers(
      stickers.map((x) =>
        x.id === editingId ? { ...x, name: cleanName, group: cleanGroup } : x
      )
    );
    setEditingId(null);
    await refreshStickersAndVault();
    onNotify('已更新表情名称与分组', 'success');
  };

  const handleHealthCheck = async () => {
    if (checkingHealth || stickers.length === 0) return;
    setCheckingHealth(true);
    setHealthSummary(`正在检测 0/${stickers.length}…`);
    const nextBroken = new Set<string>();
    const concurrency = 5;
    let done = 0;

    for (let i = 0; i < stickers.length; i += concurrency) {
      const batch = stickers.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map(async (item) => ({
          id: item.id,
          alive: await checkImageUrlAlive(item.url, 7000),
        }))
      );
      for (const r of results) {
        if (!r.alive) nextBroken.add(r.id);
      }
      done = Math.min(stickers.length, i + concurrency);
      setHealthSummary(`正在检测 ${done}/${stickers.length}…`);
    }

    setBrokenIds(nextBroken);
    setCheckingHealth(false);
    if (nextBroken.size === 0) {
      setHealthSummary(`体检完成：全部 ${stickers.length} 个表情链接均正常存活`);
      onNotify('全部表情链接均正常', 'success');
    } else {
      setHealthSummary(`发现 ${nextBroken.size} 个失效/无法加载的表情链接（已红框标记）`);
      onNotify(`发现 ${nextBroken.size} 个失效表情，可使用本地原图一键补传`, 'warn');
    }
  };

  const handleRepairOne = async (item: CustomStickerItem) => {
    if (repairing) return;
    setRepairing(true);
    try {
      await repairStickerFromVault(item, profile, handleSaveApiKey);
      setBrokenIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      await refreshStickersAndVault();
      onNotify(`「${item.name}」已从原图库补传至 NodeImage`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '补传失败', 'warn');
    } finally {
      setRepairing(false);
    }
  };

  const handleRepairAllBroken = async () => {
    if (repairing || brokenIds.size === 0) return;
    setRepairing(true);
    const targets = stickers.filter((s) => brokenIds.has(s.id));
    let fixed = 0;
    let failed = 0;
    let lastErr = '';
    const remainingBroken = new Set(brokenIds);

    for (let i = 0; i < targets.length; i += 1) {
      setHealthSummary(`正在补传 ${i + 1}/${targets.length}：${targets[i].name}`);
      try {
        await repairStickerFromVault(targets[i], profile, handleSaveApiKey);
        remainingBroken.delete(targets[i].id);
        fixed += 1;
      } catch (err) {
        failed += 1;
        lastErr = err instanceof Error ? err.message : '补传失败';
      }
    }

    setBrokenIds(remainingBroken);
    await refreshStickersAndVault();
    setRepairing(false);
    setHealthSummary(
      failed === 0
        ? `全部 ${fixed} 个失效表情已成功补传至 NodeImage`
        : `已补传 ${fixed} 个，仍有 ${failed} 个失败（${lastErr}）`
    );
    onNotify(
      failed === 0 ? `成功补传 ${fixed} 个失效表情` : `补传 ${fixed} 个成功，${failed} 个失败`,
      failed === 0 ? 'success' : 'warn'
    );
  };

  const handleExportZip = async () => {
    if (exportingZip || stickers.length === 0) return;
    setExportingZip(true);
    setBackupNotice(null);
    setBackupProgress(`正在打包 0/${stickers.length}…`);
    try {
      const res = await exportCustomStickersZip(stickers, (done, total) => {
        setBackupProgress(`正在打包原图 ${done}/${total}…`);
      });
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      await refreshStickersAndVault();
      const extra =
        res.urlOnlyCount > 0 ? `（另有 ${res.urlOnlyCount} 张跨域外链仅保存了链接）` : '';
      setBackupNotice({
        tone: 'ok',
        text: `已导出 ${res.filename}（${formatBytes(res.totalBytes)}）：含 ${res.packedImages}/${res.total} 张无损原图${extra}`,
      });
      onNotify(`已打包导出 ${res.packedImages} 张原图 ZIP 备份`, 'success');
    } catch (err) {
      const msg = `打包失败：${err instanceof Error ? err.message : String(err)}`;
      setBackupNotice({ tone: 'err', text: msg });
      onNotify(msg, 'warn');
    } finally {
      setExportingZip(false);
      setBackupProgress('');
    }
  };

  const handleImportArchive = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    setImportingArchive(true);
    setBackupNotice(null);
    setBackupProgress('正在解析归档…');
    try {
      const res = await importCustomStickersArchive(file, importMode, profile, {
        onProgress: (done, total, detail) => {
          setBackupProgress(`正在处理 ${done}/${total}${detail ? ` · ${detail}` : ''}`);
        },
        onNewApiKey: handleSaveApiKey,
      });
      await refreshStickersAndVault();
      const summary = `导入完成：新增 ${res.added}、更新 ${res.updated}、原图入库 ${res.vaultRestored}${
        res.reuploaded > 0 ? `、重传 NodeImage ${res.reuploaded}` : ''
      }${res.failed > 0 ? `、失败 ${res.failed}` : ''}`;
      setBackupNotice({
        tone: res.failed > 0 && res.added + res.updated === 0 ? 'err' : 'ok',
        text: res.errors.length > 0 ? `${summary}（首条错误：${res.errors[0]}）` : summary,
      });
      onNotify(summary, res.failed > 0 ? 'warn' : 'success');
    } catch (err) {
      const msg = `导入失败：${err instanceof Error ? err.message : String(err)}`;
      setBackupNotice({ tone: 'err', text: msg });
      onNotify(msg, 'warn');
    } finally {
      input.value = '';
      setImportingArchive(false);
      setBackupProgress('');
    }
  };

  const handleClearAllCustom = async () => {
    setConfirmClearAll(false);
    await saveSharedCustomStickers([]);
    await clearStickerVault().catch(() => {});
    setBrokenIds(new Set());
    await refreshStickersAndVault();
    onNotify('已清空全部自定义表情与本地原图库', 'info');
  };

  const handleStickerCloudSync = async (target: 'chrome' | 'webdav' | 'token') => {
    if (syncingStickers) return;
    setSyncingStickers(true);
    setSyncMsg(null);
    try {
      if (target === 'chrome') {
        const res = (await chrome.runtime.sendMessage({
          type: 'NS_EXT_CLOUD_SYNC_PUSH',
        })) as CloudSyncActionResponse | undefined;
        const ok = Boolean(res?.ok);
        const text = res?.message || 'Chrome 云同步无响应';
        setSyncMsg({ tone: ok ? 'ok' : 'err', text });
        onNotify(text, ok ? 'success' : 'warn');
        return;
      }

      const dav = await loadWebDavConfig();
      const resolved = resolveWebDavTarget(dav);
      if (!resolved.ok) {
        const msg = '请先在「扩展 → WebDAV 云备份」填写坚果云 / Alist 等 WebDAV 信息';
        setSyncMsg({ tone: 'err', text: msg });
        onNotify(msg, 'warn');
        return;
      }

      if (target === 'token') {
        await navigator.clipboard.writeText(encodeWebDavSyncToken(dav));
        const msg = '已复制同步口令！请到手机 Safari 主题「设置 → 表情包 → 跨端同步」粘贴导入';
        setSyncMsg({ tone: 'ok', text: msg });
        onNotify('已复制 Safari 同步口令', 'success');
        return;
      }

      const hasPerm = await chrome.permissions.contains({ origins: [resolved.originPattern] });
      if (!hasPerm) {
        const granted = await chrome.permissions.request({ origins: [resolved.originPattern] });
        if (!granted) {
          setSyncMsg({ tone: 'err', text: `未授予 ${resolved.originPattern} 访问权限` });
          return;
        }
      }

      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_WEBDAV_ACTION',
        payload: { action: 'sync', mode: 'merge' },
      })) as WebDavActionResponse | undefined;
      const ok = Boolean(res?.ok);
      const text = res?.message || 'WebDAV 同步失败';
      setSyncMsg({ tone: ok ? 'ok' : 'err', text });
      if (ok) await refreshStickersAndVault();
      onNotify(text, ok ? 'success' : 'warn');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '同步操作失败';
      setSyncMsg({ tone: 'err', text: msg });
      onNotify(msg, 'warn');
    } finally {
      setSyncingStickers(false);
    }
  };

  const assetBase = chrome.runtime.getURL('').replace(/\/+$/, '');

  return (
    <div class="sp-stack">
      {/* 1. Official Theme Sticker Packs */}
      <SectionCard
        title={`内置表情包（${THEME_OFFICIAL_STICKER_GROUPS.length} 套）`}
        subtitle="由上游 assets/stickers/*/pack.json 自动发现；本地 0ms 预览，发帖输出公网链接"
      >
        <div class="sp-pack-list">
          {THEME_OFFICIAL_STICKER_GROUPS.map((g) => {
            const coverUrl = `${assetBase}/${g.basePath.replace(/^\/+|\/+$/g, '')}/${g.coverFile}`;
            const enabled = profile.enabledThemeStickerGroups.includes(g.id);
            const hostedCount = g.hostedUrls ? Object.keys(g.hostedUrls).length : 0;
            return (
              <div key={g.id} class="sp-pack-row">
                <img src={coverUrl} alt={g.name} class="sp-pack-cover" loading="lazy" />
                <div class="sp-row-text">
                  <div class="sp-theme-title-row">
                    <span class="sp-row-label">{g.name}</span>
                    <span class="sp-theme-ver">{g.files.length} 张</span>
                    {hostedCount > 0 && <span class="sp-pill-subtle">NodeImage 加速</span>}
                  </div>
                  <div class="sp-row-hint">{g.description}</div>
                </div>
                <button
                  type="button"
                  class={`sp-switch ${enabled ? 'is-on' : ''}`}
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => toggleOfficialPack(g.id)}
                >
                  <span class="sp-switch-thumb" />
                </button>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* 2. Direct-to-NodeImage Upload Workspace */}
      <SectionCard
        title="上传自定义表情（直传 NodeImage + 原图留底）"
        subtitle="本地图片直接上传至 NodeImage 获取公网直链，同时无损留底至本地原图库，跨 4 套主题 0ms 同步"
        action={
          <button
            type="button"
            class="sp-link-sm"
            onClick={() => setShowUrlBatch((v) => !v)}
          >
            {showUrlBatch ? '收起外链' : '+ 粘贴外链'}
          </button>
        }
      >
        <div class="sp-inline-grid">
          <label class="sp-input-group">
            <span>写入分组</span>
            <input
              type="text"
              maxLength={24}
              placeholder="默认"
              value={targetGroup}
              onInput={(e) => setTargetGroup((e.target as HTMLInputElement).value)}
            />
          </label>
          <div class="sp-input-group">
            <span>快捷选择</span>
            <div class="sp-input-row">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  const input = e.currentTarget as HTMLInputElement;
                  const files = input.files ? Array.from(input.files) : [];
                  input.value = '';
                  if (files.length > 0) void runUploadQueue(files);
                }}
              />
              <button
                type="button"
                class="sp-btn-primary"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? '上传中…' : '选择本地图片'}
              </button>
            </div>
          </div>
        </div>

        <div
          class={`sp-dropzone ${dragOver ? 'is-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
            if (files.length > 0) void runUploadQueue(files);
          }}
          onClick={() => !uploading && fileInputRef.current?.click()}
        >
          <strong>拖拽图片到此处，或直接 Ctrl+V 粘贴截图 / 表情</strong>
          <span>支持多选批量上传 · 自动 SHA-256 去重 · GIF / WebP 动图无损保留</span>
        </div>

        <ToggleRow
          label="超大静态图 (>2MB) 自动缩放至 512px"
          hint="GIF 与 WebP 动图始终保持原样不损帧"
          checked={compressLargeStatic}
          onChange={setCompressLargeStatic}
        />

        {uploadProgress && (
          <div class="sp-progress-wrap">
            <div class="sp-progress-head">
              <span>
                直传 NodeImage：{uploadProgress.done}/{uploadProgress.total}
              </span>
              <span class="sp-muted-copy">{uploadProgress.label}</span>
            </div>
            <div class="sp-progress-track">
              <div
                class="sp-progress-fill"
                style={{
                  width: `${Math.round(
                    (uploadProgress.done / Math.max(1, uploadProgress.total)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {failedUploads.length > 0 && (
          <div class="sp-fail-box">
            <div class="sp-card-head-row">
              <strong>上传失败（{failedUploads.length} 项）</strong>
              <div class="sp-banner-actions">
                <button
                  type="button"
                  class="sp-link-sm"
                  onClick={() => void handleQuickFetchKey()}
                >
                  获取 Key
                </button>
                <button
                  type="button"
                  class="sp-link-sm"
                  onClick={() => setFailedUploads([])}
                >
                  清空
                </button>
              </div>
            </div>
            {failedUploads.map((f) => (
              <div key={f.id} class="sp-fail-item">
                <div class="sp-row-text">
                  <div class="sp-rule-text">{f.file.name || '剪贴板图片'}</div>
                  <div class="sp-rule-meta">{f.error}</div>
                </div>
                <button
                  type="button"
                  class="sp-chip"
                  disabled={uploading}
                  onClick={() => void retryFailedItem(f)}
                >
                  重试
                </button>
              </div>
            ))}
          </div>
        )}

        {showUrlBatch && (
          <div class="sp-field">
            <textarea
              class="sp-textarea"
              rows={3}
              placeholder="每行一条图片直链、Markdown（![名称](https://...)）或 名称|https://..."
              value={urlBatchText}
              onInput={(e) => setUrlBatchText((e.target as HTMLTextAreaElement).value)}
            />
            <div class="sp-banner-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                class="sp-btn-primary-sm"
                disabled={!urlBatchText.trim()}
                onClick={() => void handleAddBatchUrls()}
              >
                添加外链表情
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {/* 3. Custom Stickers Manager */}
      <SectionCard
        title={`自定义表情库（${stickers.length} / ${MAX_CUSTOM_STICKERS}）`}
        subtitle={`本地无损原图留底 ${backedUpCount}/${stickers.length} 张 · 占用 ${formatBytes(vaultBytes)}`}
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="搜索表情名称或分组…"
            value={searchQuery}
            onInput={(e) => setSearchQuery((e.target as HTMLInputElement).value)}
          />
          {searchQuery && (
            <button type="button" class="sp-chip" onClick={() => setSearchQuery('')}>
              清除
            </button>
          )}
        </div>

        {allGroups.length > 1 && (
          <div class="sp-chip-grid">
            <button
              type="button"
              class={`sp-chip ${activeGroupFilter === '__all__' ? 'is-active' : ''}`}
              onClick={() => setActiveGroupFilter('__all__')}
            >
              全部 ({stickers.length})
            </button>
            {allGroups.map(([grp, count]) => (
              <button
                key={grp}
                type="button"
                class={`sp-chip ${activeGroupFilter === grp ? 'is-active' : ''}`}
                onClick={() => setActiveGroupFilter(grp)}
              >
                {grp} ({count})
              </button>
            ))}
          </div>
        )}

        {editingId && (
          <div class="sp-edit-bar">
            <div class="sp-inline-grid">
              <input
                type="text"
                maxLength={40}
                placeholder="表情名称"
                value={editName}
                onInput={(e) => setEditName((e.target as HTMLInputElement).value)}
              />
              <input
                type="text"
                maxLength={24}
                placeholder="分组"
                value={editGroup}
                onInput={(e) => setEditGroup((e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="sp-banner-actions">
              <button type="button" class="sp-btn-primary-sm" onClick={() => void commitEdit()}>
                保存修改
              </button>
              <button type="button" class="sp-btn-ghost" onClick={() => setEditingId(null)}>
                取消
              </button>
            </div>
          </div>
        )}

        {filteredStickers.length === 0 ? (
          <p class="sp-muted-copy">
            {stickers.length === 0
              ? '还没有自定义表情，在上方拖入或 Ctrl+V 粘贴图片即可直传 NodeImage 并自动留底备份。'
              : '没有匹配当前筛选条件的表情。'}
          </p>
        ) : (
          <div class="sp-sticker-grid">
            {filteredStickers.map((item) => {
              const isBroken = brokenIds.has(item.id);
              const hasBackup = vaultIds.has(item.id) || Boolean(item.hasLocalBackup);
              return (
                <div
                  key={item.id}
                  class={`sp-sticker-tile ${isBroken ? 'is-broken' : ''}`}
                  title={`${item.name} [${item.group || DEFAULT_STICKER_GROUP}]\n${
                    hasBackup ? '已本地留底原图' : '仅外链'
                  }`}
                >
                  <button
                    type="button"
                    class="sp-sticker-preview"
                    onClick={() => void handleCopyMarkdown(item)}
                  >
                    <img
                      src={item.url}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      onError={() => {
                        setBrokenIds((prev) => {
                          if (prev.has(item.id)) return prev;
                          const next = new Set(prev);
                          next.add(item.id);
                          return next;
                        });
                      }}
                    />
                  </button>
                  <div class="sp-sticker-name">{item.name}</div>
                  {hasBackup && <span class="sp-vault-dot" title="本地原图已留底" />}
                  {isBroken && <span class="sp-broken-tag">失效</span>}
                  <div class="sp-sticker-acts">
                    {isBroken && hasBackup && (
                      <button
                        type="button"
                        class="sp-mini-btn is-ok"
                        title="从本地原图库一键补传 NodeImage"
                        disabled={repairing}
                        onClick={() => void handleRepairOne(item)}
                      >
                        ↑
                      </button>
                    )}
                    <button
                      type="button"
                      class="sp-mini-btn"
                      title="重命名 / 改分组"
                      onClick={() => startEdit(item)}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      class="sp-mini-btn"
                      title="置顶"
                      onClick={() => void handlePin(item.id)}
                    >
                      ★
                    </button>
                    <button
                      type="button"
                      class="sp-mini-btn is-danger"
                      title="删除"
                      onClick={() => void handleDelete(item.id)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* 3.5 Cross-Device Sticker Sync (Desktop Chrome <-> Mobile Safari) */}
      <SectionCard
        title="跨设备同步自定义表情（Chrome ↔ 手机 Safari）"
        subtitle="Chrome 设备间支持 chrome.storage.sync 自动同步；电脑 Chrome 与手机 Safari 油猴脚本通过同一 WebDAV 文件双向合并同步"
      >
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-primary"
            disabled={syncingStickers}
            onClick={() => void handleStickerCloudSync('webdav')}
          >
            {syncingStickers ? '同步中…' : 'WebDAV 双向同步'}
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={syncingStickers}
            onClick={() => void handleStickerCloudSync('token')}
          >
            复制口令给 Safari
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={syncingStickers}
            onClick={() => void handleStickerCloudSync('chrome')}
          >
            推送 Chrome 云端
          </button>
        </div>
        {syncMsg && (
          <div class={syncMsg.tone === 'ok' ? 'sp-inline-success' : 'sp-inline-error'}>
            {syncMsg.text}
          </div>
        )}
      </SectionCard>

      {/* 4. Anti-Expiry Health Check & Offline ZIP Backup / 3-Mode Restore */}
      <SectionCard
        title="防图床失效 · 死链体检与离线 ZIP 备份"
        subtitle="导出的 ZIP 含 pack.json + images/ 真实无损原图，可直接解压看图或一键恢复/换图床迁移"
      >
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={checkingHealth || stickers.length === 0}
            onClick={() => void handleHealthCheck()}
          >
            {checkingHealth ? '体检中…' : '一键死链体检'}
          </button>
          {brokenIds.size > 0 && (
            <button
              type="button"
              class="sp-btn-primary"
              disabled={repairing}
              onClick={() => void handleRepairAllBroken()}
            >
              {repairing ? '补传中…' : `一键补传失效 (${brokenIds.size})`}
            </button>
          )}
        </div>
        {healthSummary && (
          <div class={brokenIds.size > 0 ? 'sp-inline-error' : 'sp-inline-success'}>
            {healthSummary}
          </div>
        )}

        <SegmentedControl<BackupImportMode>
          label="导入 ZIP 时的恢复策略"
          hint={
            importMode === 'restore'
              ? '保留原链接并把 ZIP 原图写入本地备份库（不重复上传）'
              : importMode === 'repair'
                ? '自动检测每个链接是否存活，仅将失效链接用原图重传至 NodeImage'
                : '忽略旧链接，将 ZIP 内全部原图重新上传至 NodeImage（整库迁移）'
          }
          value={importMode}
          options={[
            { id: 'restore', label: '常规恢复' },
            { id: 'repair', label: '死链自动补传' },
            { id: 'migrate', label: '全量重传迁移' },
          ]}
          onChange={setImportMode}
        />

        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-primary"
            disabled={exportingZip || stickers.length === 0}
            onClick={() => void handleExportZip()}
          >
            {exportingZip ? '打包中…' : '打包导出离线 ZIP'}
          </button>
          <label class="sp-btn-secondary">
            {importingArchive ? '恢复中…' : '导入 ZIP / JSON'}
            <input
              ref={importInputRef}
              type="file"
              accept=".zip,application/zip,application/json,.json"
              style={{ display: 'none' }}
              disabled={importingArchive}
              onChange={(e) => void handleImportArchive(e)}
            />
          </label>
        </div>

        {backupProgress && <div class="sp-inline-notice">{backupProgress}</div>}
        {backupNotice && (
          <div class={backupNotice.tone === 'ok' ? 'sp-inline-success' : 'sp-inline-error'}>
            {backupNotice.text}
          </div>
        )}

        {stickers.length > 0 && (
          <div style={{ marginTop: '4px' }}>
            {!confirmClearAll ? (
              <button
                type="button"
                class="sp-btn-danger-outline"
                onClick={() => setConfirmClearAll(true)}
              >
                清空全部自定义表情与本地原图库
              </button>
            ) : (
              <div class="sp-confirm-row">
                <span class="sp-muted-copy">
                  确认清空全部 {stickers.length} 个自定义表情及其本地原图缓存？（建议先导出 ZIP 备份）
                </span>
                <div class="sp-banner-actions">
                  <button
                    type="button"
                    class="sp-btn-danger"
                    onClick={() => void handleClearAllCustom()}
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    class="sp-btn-ghost"
                    onClick={() => setConfirmClearAll(false)}
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
