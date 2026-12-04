import { useEffect, useState } from 'preact/hooks';
import { buildBackupStoragePatch, type BackupImportMode } from '../../shared/backup-merge';
import {
  DEFAULT_WEBDAV_CONFIG,
  encodeWebDavSyncToken,
  filterBackupExportData,
  loadSyncMetaLocal,
  loadWebDavConfig,
  resolveWebDavTarget,
  saveWebDavConfig,
  type SyncMetaLocal,
  type WebDavConfig,
} from '../../shared/cloud-sync';
import {
  DEFAULT_EXT_ENHANCEMENTS,
  EXT_ENHANCEMENTS_KEY,
} from '../../shared/ext-enhancements';
import {
  DEFAULT_EXT_SETTINGS,
  EXT_SETTINGS_KEY,
  type ExtSettings,
} from '../../shared/ext-settings';
import { UPSTREAM_THEMES } from '../../shared/generated-catalog';
import {
  CLAUDE_PREFS_STORAGE_KEY,
  DEFAULT_CLAUDE_THEME_PREFS,
  DEFAULT_SHARED_PROFILE,
  LOCAL_STORAGE_MIRROR_KEY,
  SHARED_PROFILE_KEY,
} from '../../shared/preferences-store';
import type {
  CloudSyncActionResponse,
  WebDavActionResponse,
} from '../../shared/protocol';
import { SectionCard, SegmentedControl, SliderRow, ToggleRow } from './UiControls';

interface StorageDiagnostics {
  localBytes: number;
  syncBytes: number;
  readMapCount: number;
  historyCount: number;
  draftCount: number;
}

function formatTs(ts?: number): string {
  if (!ts) return '尚未同步';
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '刚刚';
  }
}

export function ExtensionTab({
  settings,
  busy,
  openNodeSeekTabs,
  onUpdateExtSettings,
  onReloadAllTabs,
  onReloadAllData,
  onNotify,
}: {
  settings: ExtSettings;
  busy: boolean;
  openNodeSeekTabs: number;
  onUpdateExtSettings: (patch: Partial<ExtSettings>) => void;
  onReloadAllTabs: () => void;
  onReloadAllData: (notice?: string) => Promise<void>;
  onNotify: (msg: string, kind?: 'info' | 'success' | 'warn') => void;
}) {
  const [backupNotice, setBackupNotice] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [syncMeta, setSyncMeta] = useState<SyncMetaLocal>({});
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [webDav, setWebDav] = useState<WebDavConfig>(DEFAULT_WEBDAV_CONFIG);
  const [showDavPass, setShowDavPass] = useState(false);
  const [davBusy, setDavBusy] = useState(false);
  const [davNotice, setDavNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [diag, setDiag] = useState<StorageDiagnostics | null>(null);
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);

  const refreshDiagnostics = async () => {
    try {
      const [localBytes, syncBytes, all] = await Promise.all([
        chrome.storage.local.getBytesInUse(null).catch(() => 0),
        chrome.storage.sync?.getBytesInUse(null).catch(() => 0) ?? Promise.resolve(0),
        chrome.storage.local.get(null),
      ]);
      let readMapCount = 0;
      let historyCount = 0;
      let draftCount = 0;
      for (const [k, v] of Object.entries(all)) {
        if (k.endsWith('_read_map_v1') && v && typeof v === 'object') {
          readMapCount += Object.keys(v as Record<string, unknown>).length;
        } else if (k.endsWith('_history_v1') && Array.isArray(v)) {
          historyCount += v.length;
        } else if (k.endsWith('_drafts_v1') && v && typeof v === 'object') {
          draftCount += Object.keys(v as Record<string, unknown>).length;
        }
      }
      setDiag({ localBytes, syncBytes, readMapCount, historyCount, draftCount });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadSyncMetaLocal().then(setSyncMeta);
    void loadWebDavConfig().then(setWebDav);
    void refreshDiagnostics();
  }, []);

  const handleExport = async () => {
    const all = await chrome.storage.local.get(null);
    const cleanData = filterBackupExportData(all);
    const payload = {
      schema: 'nodeseek-extension-backup-v2',
      exportedAt: new Date().toISOString(),
      data: cleanData,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nodeseek-theme-suite-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({
      tone: 'ok',
      text: '已导出全量配置备份（含共同偏好、增强配置与各主题设置，已自动脱敏排除 WebDAV 密码）',
    });
    onNotify('已导出配置备份 JSON', 'success');
  };

  const handleImport = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { schema?: string; data?: Record<string, unknown> };
      if (!parsed || typeof parsed.data !== 'object' || !parsed.data || Array.isArray(parsed.data)) {
        throw new Error('备份 JSON 格式无效，缺少 data 对象');
      }

      const localAll = await chrome.storage.local.get(null);
      const { patch: sanitized, acceptedKeys } = buildBackupStoragePatch(
        localAll,
        parsed.data,
        importMode
      );

      if (acceptedKeys === 0) {
        throw new Error('备份文件中未找到有效的 NodeSeek 扩展配置项');
      }

      await chrome.storage.local.set(sanitized);
      await onReloadAllData(
        importMode === 'merge'
          ? `已智能合并 ${acceptedKeys} 项配置并同步后台脚本`
          : `已覆盖导入 ${acceptedKeys} 项配置并同步后台脚本`
      );
      setBackupNotice({
        tone: 'ok',
        text:
          importMode === 'merge'
            ? `已智能合并 ${acceptedKeys} 项配置（保留并去重本地过滤/高亮/备注/置顶）`
            : `已覆盖导入 ${acceptedKeys} 项配置，后台主题注册与外观状态已同步`,
      });
      void refreshDiagnostics();
      onNotify(`成功导入 ${acceptedKeys} 项配置`, 'success');
    } catch (err) {
      const msg = `导入失败：${err instanceof Error ? err.message : String(err)}`;
      setBackupNotice({ tone: 'err', text: msg });
      onNotify(msg, 'warn');
    } finally {
      input.value = '';
    }
  };

  const handleCloudSync = async (dir: 'push' | 'pull') => {
    if (syncBusy) return;
    setSyncBusy(true);
    setSyncNotice(null);
    try {
      const res = (await chrome.runtime.sendMessage(
        dir === 'push'
          ? { type: 'NS_EXT_CLOUD_SYNC_PUSH' }
          : { type: 'NS_EXT_CLOUD_SYNC_PULL', payload: { mode: importMode } }
      )) as CloudSyncActionResponse | undefined;
      if (!res) {
        setSyncNotice({ tone: 'err', text: '扩展后台无响应，请重试' });
        return;
      }
      setSyncNotice({ tone: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) {
        setSyncMeta(await loadSyncMetaLocal());
        if (dir === 'pull') {
          await onReloadAllData('已从 Chrome 云端拉取配置并同步');
        }
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'warn');
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleWebDavPatch = (patch: Partial<WebDavConfig>) => {
    setWebDav((prev) => ({ ...prev, ...patch }));
  };

  const handleWebDavAction = async (action: 'test' | 'upload' | 'download' | 'sync') => {
    if (davBusy) return;
    setDavBusy(true);
    setDavNotice(null);
    try {
      const saved = await saveWebDavConfig(webDav);
      setWebDav(saved);
      const target = resolveWebDavTarget(saved);
      if (!target.ok) {
        setDavNotice({ tone: 'err', text: target.error });
        return;
      }

      // Request host permission dynamically on user gesture (minimal install permissions)
      const alreadyGranted = await chrome.permissions.contains({
        origins: [target.originPattern],
      });
      if (!alreadyGranted) {
        const granted = await chrome.permissions.request({
          origins: [target.originPattern],
        });
        if (!granted) {
          setDavNotice({
            tone: 'err',
            text: `未授予 ${target.originPattern} 访问权限，已取消操作`,
          });
          return;
        }
      }

      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_WEBDAV_ACTION',
        payload: { action, mode: importMode },
      })) as WebDavActionResponse | undefined;

      if (!res) {
        setDavNotice({ tone: 'err', text: '扩展后台无响应，请重试' });
        return;
      }

      setDavNotice({ tone: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) {
        setWebDav(await loadWebDavConfig());
        if (action === 'download' || action === 'sync') {
          await onReloadAllData(
            action === 'sync'
              ? '已完成 WebDAV 双向同步并实时刷新'
              : '已从 WebDAV 恢复配置并同步后台脚本'
          );
        }
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'warn');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDavNotice({ tone: 'err', text: `操作失败：${msg}` });
      onNotify(msg, 'warn');
    } finally {
      setDavBusy(false);
    }
  };

  const handleCopySafariToken = async () => {
    const saved = await saveWebDavConfig(webDav);
    const target = resolveWebDavTarget(saved);
    if (!target.ok) {
      setDavNotice({ tone: 'err', text: target.error });
      return;
    }
    const token = encodeWebDavSyncToken(saved);
    try {
      await navigator.clipboard.writeText(token);
      setDavNotice({
        tone: 'ok',
        text: '已复制同步口令（nsdav1:...），在手机 Safari 主题「设置 → 表情包 → 跨端同步」粘贴即可一键打通自定义表情同步',
      });
      onNotify('已复制 Safari 同步口令', 'success');
    } catch {
      onNotify('复制失败，请检查剪贴板权限', 'warn');
    }
  };

  const handleFactoryReset = async () => {
    setConfirmFactoryReset(false);
    await chrome.storage.local.set({
      [EXT_SETTINGS_KEY]: { ...DEFAULT_EXT_SETTINGS },
      [SHARED_PROFILE_KEY]: {
        ...DEFAULT_SHARED_PROFILE,
        keywordFilters: [],
        blockedUsersLocal: [],
        enabledThemeStickerGroups: [...DEFAULT_SHARED_PROFILE.enabledThemeStickerGroups],
      },
      [LOCAL_STORAGE_MIRROR_KEY]: {
        ns_board_rail_collapsed_v2: '0',
        ns_board_stream_w_v2: '404',
        ns_tg_wallpaper_v1: 'pattern',
        ns_tg_align_me_v1: '1',
        ns_tg_list_w_v1: '380',
      },
      [CLAUDE_PREFS_STORAGE_KEY]: {
        ...DEFAULT_CLAUDE_THEME_PREFS,
        logo: { ...DEFAULT_CLAUDE_THEME_PREFS.logo },
      },
      [EXT_ENHANCEMENTS_KEY]: {
        ...DEFAULT_EXT_ENHANCEMENTS,
        keywordHighlights: [],
        pinnedDmUsers: [],
        userNotes: [],
        keywordWatchlist: [],
      },
    });
    await onReloadAllData('已恢复全部默认偏好（已保留阅读记录与草稿）');
    void refreshDiagnostics();
    onNotify('已恢复全部默认配置', 'success');
  };

  const handleClearEphemeralCache = async (kind: 'read' | 'history') => {
    const all = await chrome.storage.local.get(null);
    const suffix = kind === 'read' ? '_read_map_v1' : '_history_v1';
    const keysToRemove = Object.keys(all).filter((k) => k.endsWith(suffix));
    if (keysToRemove.length === 0) {
      onNotify(kind === 'read' ? '暂无可清理的已读记录' : '暂无可清理的阅读历史', 'info');
      return;
    }
    await chrome.storage.local.remove(keysToRemove);
    await refreshDiagnostics();
    onNotify(
      kind === 'read' ? '已清理全部已读帖子标记缓存' : '已清理全部本地阅读历史',
      'success'
    );
  };

  return (
    <div class="sp-stack">
      <SectionCard
        title="原版 NodeSeek 轻量增强"
        subtitle="关闭主题主开关回到原版界面时，依然可保留扩展独有增强功能"
      >
        <ToggleRow
          label="原版模式保留关键词高亮、主页天数、备注、屏蔽与私信置顶"
          hint="仅注入极轻量原生增强脚本（不加载主题样式）"
          checked={settings.nativeEnhancementsEnabled}
          onChange={(v) => onUpdateExtSettings({ nativeEnhancementsEnabled: v })}
        />
      </SectionCard>

      <SectionCard
        title="跨主题用户资产互通"
        subtitle="切换主题时无缝保留阅读痕迹与未发送内容"
      >
        <ToggleRow
          label="共享已读记录、阅读历史、草稿与签到状态"
          hint="关闭后各主题将使用各自独立存储空间"
          checked={settings.syncSharedData}
          onChange={(v) => onUpdateExtSettings({ syncSharedData: v })}
        />
      </SectionCard>

      <SectionCard
        title="Chrome 账号跨设备同步"
        subtitle="通过 chrome.storage.sync 自动同步核心偏好、自定义表情包、关键词高亮、屏蔽、备注与私信置顶"
      >
        <ToggleRow
          label="开启自动跨设备云同步"
          hint={`最近推送：${formatTs(syncMeta.lastPushAt)} · 最近拉取：${formatTs(syncMeta.lastPullAt)}`}
          checked={settings.cloudSyncEnabled}
          onChange={(v) => onUpdateExtSettings({ cloudSyncEnabled: v })}
        />
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-primary"
            disabled={syncBusy}
            onClick={() => void handleCloudSync('push')}
          >
            {syncBusy ? '同步中…' : '立即推送云端'}
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={syncBusy}
            onClick={() => void handleCloudSync('pull')}
          >
            从云端拉取
          </button>
        </div>
        {syncNotice && (
          <div class={syncNotice.tone === 'ok' ? 'sp-inline-success' : 'sp-inline-error'}>
            {syncNotice.text}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="WebDAV 云备份"
        subtitle="兼容坚果云 / Alist / Nextcloud，按需动态申请该域名权限，密码仅存本地"
      >
        <label class="sp-input-group">
          <span>WebDAV 目录地址</span>
          <input
            type="url"
            placeholder="https://dav.jianguoyun.com/dav/nodeseek/"
            value={webDav.endpointUrl}
            onInput={(e) => handleWebDavPatch({ endpointUrl: (e.target as HTMLInputElement).value })}
            onBlur={() => void saveWebDavConfig(webDav)}
          />
        </label>
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="用户名 / 邮箱"
            value={webDav.username}
            onInput={(e) => handleWebDavPatch({ username: (e.target as HTMLInputElement).value })}
            onBlur={() => void saveWebDavConfig(webDav)}
          />
          <input
            type={showDavPass ? 'text' : 'password'}
            placeholder="应用密码"
            value={webDav.password}
            onInput={(e) => handleWebDavPatch({ password: (e.target as HTMLInputElement).value })}
            onBlur={() => void saveWebDavConfig(webDav)}
          />
          <button
            type="button"
            class="sp-chip"
            onClick={() => setShowDavPass((v) => !v)}
          >
            {showDavPass ? '隐藏' : '显示'}
          </button>
        </div>
        <label class="sp-input-group">
          <span>备份文件名</span>
          <input
            type="text"
            placeholder="nodeseek-theme-suite-backup.json"
            value={webDav.filename}
            onInput={(e) => handleWebDavPatch({ filename: (e.target as HTMLInputElement).value })}
            onBlur={() => void saveWebDavConfig(webDav)}
          />
        </label>
        <ToggleRow
          label="开启定时静默自动备份"
          hint="按间隔自动上传主备份并附加按日历史快照（需已测试连接并授权）"
          checked={Boolean(webDav.autoBackupEnabled)}
          onChange={(v) => {
            const next = { ...webDav, autoBackupEnabled: v };
            setWebDav(next);
            void saveWebDavConfig({ autoBackupEnabled: v });
          }}
        />
        {webDav.autoBackupEnabled && (
          <>
            <SliderRow
              label="自动备份间隔"
              value={webDav.autoBackupHours ?? 24}
              min={6}
              max={168}
              step={6}
              unit=" 小时"
              onChange={(v) => {
                setWebDav((prev) => ({ ...prev, autoBackupHours: v }));
                void saveWebDavConfig({ autoBackupHours: v });
              }}
            />
            <SliderRow
              label="保留按日快照份数（1 = 仅保留最新主文件）"
              value={webDav.keepSnapshots ?? 3}
              min={1}
              max={10}
              step={1}
              unit=" 份"
              onChange={(v) => {
                setWebDav((prev) => ({ ...prev, keepSnapshots: v }));
                void saveWebDavConfig({ keepSnapshots: v });
              }}
            />
          </>
        )}
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-primary"
            disabled={davBusy}
            onClick={() => void handleWebDavAction('sync')}
          >
            {davBusy ? '同步中…' : '双向同步'}
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={davBusy}
            onClick={() => void handleWebDavAction('upload')}
          >
            仅上传
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={davBusy}
            onClick={() => void handleWebDavAction('download')}
          >
            仅拉取
          </button>
        </div>
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={davBusy}
            onClick={() => void handleWebDavAction('test')}
          >
            测试连接
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={davBusy || !webDav.endpointUrl.trim()}
            onClick={() => void handleCopySafariToken()}
          >
            复制口令给手机 Safari
          </button>
        </div>
        {(webDav.lastUploadAt || webDav.lastDownloadAt) && (
          <div class="sp-muted-copy">
            上次上传：{formatTs(webDav.lastUploadAt)} · 上次恢复：{formatTs(webDav.lastDownloadAt)}
          </div>
        )}
        {davNotice && (
          <div class={davNotice.tone === 'ok' ? 'sp-inline-success' : 'sp-inline-error'}>
            {davNotice.text}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="后台未读消息角标（可选）"
        subtitle="未打开 NodeSeek 标签页时在扩展图标显示未读总数"
      >
        <ToggleRow
          label="启用扩展图标未读数字角标"
          hint="通过 chrome.alarms 低频访问官方接口，默认关闭"
          checked={settings.badgePollingEnabled}
          onChange={(v) => onUpdateExtSettings({ badgePollingEnabled: v })}
        />
        {settings.badgePollingEnabled && (
          <SliderRow
            label="后台轮询间隔"
            value={settings.badgePollMinutes}
            min={3}
            max={30}
            step={1}
            unit=" 分钟"
            onChange={(v) => onUpdateExtSettings({ badgePollMinutes: v })}
          />
        )}
      </SectionCard>

      <SectionCard
        title="多标签页维护"
        subtitle="自动检测并跳过正在编辑发帖/回复的标签页，防止丢稿"
      >
        <button
          type="button"
          class="sp-btn-secondary"
          disabled={busy || openNodeSeekTabs === 0}
          onClick={onReloadAllTabs}
        >
          {openNodeSeekTabs > 0
            ? `安全刷新全部 NodeSeek 标签页（${openNodeSeekTabs} 个）`
            : '当前无已打开的 NodeSeek 标签页'}
        </button>
      </SectionCard>

      <SectionCard
        title="本地 JSON 配置备份与恢复策略"
        subtitle="恢复策略同时作用于本地 JSON 导入、Chrome 云端拉取与 WebDAV 拉取"
      >
        <SegmentedControl
          label="导入 / 拉取恢复策略"
          value={importMode}
          options={[
            { id: 'merge', label: '智能合并（推荐）' },
            { id: 'overwrite', label: '完全覆盖' },
          ]}
          onChange={setImportMode}
        />
        <div class="sp-btn-row">
          <button type="button" class="sp-btn-primary" onClick={() => void handleExport()}>
            导出 JSON 备份
          </button>
          <label class="sp-btn-secondary">
            导入 JSON 备份
            <input
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImport(e)}
            />
          </label>
        </div>
        {backupNotice && (
          <div class={backupNotice.tone === 'ok' ? 'sp-inline-success' : 'sp-inline-error'}>
            {backupNotice.text}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="存储空间诊断与清理"
        subtitle="实时查看本地与云同步配额占用，按需清理高频阅读缓存"
        action={
          <button type="button" class="sp-link-sm" onClick={() => void refreshDiagnostics()}>
            刷新
          </button>
        }
      >
        {diag && (
          <div class="sp-kv-list">
            <div class="sp-kv">
              <span>本地存储占用 (storage.local)</span>
              <strong>{(diag.localBytes / 1024).toFixed(1)} KB</strong>
            </div>
            <div class="sp-kv">
              <span>云端同步占用 (storage.sync)</span>
              <strong>{(diag.syncBytes / 1024).toFixed(1)} / 100 KB</strong>
            </div>
            <div class="sp-kv">
              <span>已读记录 / 阅读历史 / 草稿</span>
              <strong>
                {diag.readMapCount} / {diag.historyCount} / {diag.draftCount}
              </strong>
            </div>
          </div>
        )}
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-secondary"
            onClick={() => void handleClearEphemeralCache('read')}
          >
            清理已读标记
          </button>
          <button
            type="button"
            class="sp-btn-secondary"
            onClick={() => void handleClearEphemeralCache('history')}
          >
            清理阅读历史
          </button>
        </div>
      </SectionCard>

      <SectionCard title="浏览器全局快捷键">
        <div class="sp-kv-list">
          <div class="sp-kv">
            <span>切换深浅色模式</span>
            <kbd>Alt + Shift + D</kbd>
          </div>
          <div class="sp-kv">
            <span>切换主题 / 原版 NodeSeek</span>
            <kbd>Alt + Shift + N</kbd>
          </div>
        </div>
        <button
          type="button"
          class="sp-link-sm"
          onClick={() => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
        >
          前往 Chrome 快捷键管理页自定义 →
        </button>
      </SectionCard>

      <SectionCard title={`上游主题清单（自动发现 ${UPSTREAM_THEMES.length} 套）`}>
        <div class="sp-kv-list">
          {UPSTREAM_THEMES.map((t) => (
            <div key={t.id} class="sp-kv">
              <span>
                <strong>{t.displayName}</strong> <code>{t.id}</code>
              </span>
              <span class="sp-theme-ver">v{t.version}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="恢复默认配置"
        subtitle="重置扩展、共同设置与各主题专属偏好（不会清除已读记录、历史与草稿）"
      >
        {!confirmFactoryReset ? (
          <button
            type="button"
            class="sp-btn-danger-outline"
            onClick={() => setConfirmFactoryReset(true)}
          >
            恢复全部默认配置
          </button>
        ) : (
          <div class="sp-confirm-row">
            <span class="sp-muted-copy">确认重置所有外观、共同偏好与主题专属配置？</span>
            <div class="sp-banner-actions">
              <button
                type="button"
                class="sp-btn-danger"
                onClick={() => void handleFactoryReset()}
              >
                确认恢复默认
              </button>
              <button
                type="button"
                class="sp-btn-ghost"
                onClick={() => setConfirmFactoryReset(false)}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
