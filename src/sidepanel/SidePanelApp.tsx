import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_EXT_SETTINGS,
  EXT_SETTINGS_KEY,
  loadExtSettings,
  saveExtSettings,
  type ExtSettings,
} from '../shared/ext-settings';
import { UPSTREAM_THEMES, type UpstreamThemeMeta } from '../shared/generated-catalog';
import {
  DEFAULT_SHARED_PROFILE,
  loadSharedProfile,
  resetSharedProfile,
  saveSharedProfile,
  SHARED_PROFILE_KEY,
  type SharedProfile,
} from '../shared/preferences-store';
import type {
  ExtColorMode,
  GetTabStatusResponse,
  ReloadAllTabsResponse,
  SwitchActionResponse,
} from '../shared/protocol';
import { ExtensionTab } from './components/ExtensionTab';
import { SharedPrefsTab } from './components/SharedPrefsTab';
import { StickersTab } from './components/StickersTab';
import { ThemeDetailPanel } from './components/ThemeDetailPanel';
import { ThemesTab } from './components/ThemesTab';

type MainTab = 'themes' | 'stickers' | 'shared' | 'extension';

interface PendingForceAction {
  kind: 'theme' | 'toggle' | 'reload';
  themeId?: string;
  enabled?: boolean;
  reason: string;
}

interface ToastItem {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'warn';
}

function getThemeDisplayName(themeId?: string): string {
  if (!themeId) return 'NodeSeek UI';
  return UPSTREAM_THEMES.find((t) => t.id === themeId)?.displayName ?? themeId;
}

function resolveColorScheme(mode: ExtColorMode): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function SidePanelApp() {
  const [activeTab, setActiveTab] = useState<MainTab>('themes');
  const [detailTheme, setDetailTheme] = useState<UpstreamThemeMeta | null>(null);
  const [extSettings, setExtSettings] = useState<ExtSettings>(DEFAULT_EXT_SETTINGS);
  const [sharedProfile, setSharedProfile] = useState<SharedProfile>(DEFAULT_SHARED_PROFILE);
  const [tabStatus, setTabStatus] = useState<GetTabStatusResponse>({
    status: 'non-nodeseek',
    openNodeSeekTabs: 0,
  });
  const [busy, setBusy] = useState(false);
  const [needsReloadNotice, setNeedsReloadNotice] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingForceAction | null>(null);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const tabStatusTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: ToastItem['kind'] = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, text, kind });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const refreshTabStatus = useCallback(async () => {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_GET_TAB_STATUS',
      })) as GetTabStatusResponse | undefined;
      if (res) {
        setTabStatus(res);
      }
    } catch {
      // ignore if service worker is waking up
    }
  }, []);

  const reloadAllFromStorage = useCallback(async () => {
    const [ext, shared] = await Promise.all([loadExtSettings(), loadSharedProfile()]);
    setExtSettings(ext);
    setSharedProfile(shared);
  }, []);

  // Keep Side Panel's own light/dark theme in 0ms sync with `extSettings.colorMode`
  useEffect(() => {
    const apply = () => {
      const resolved = resolveColorScheme(extSettings.colorMode);
      document.documentElement.setAttribute('data-sp-theme', resolved);
    };
    apply();
    if (extSettings.colorMode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [extSettings.colorMode]);

  const scheduleTabStatusRefresh = useCallback(
    (delayMs = 120) => {
      if (tabStatusTimerRef.current !== null) {
        window.clearTimeout(tabStatusTimerRef.current);
      }
      tabStatusTimerRef.current = window.setTimeout(() => {
        tabStatusTimerRef.current = null;
        void refreshTabStatus();
      }, delayMs);
    },
    [refreshTabStatus]
  );

  useEffect(() => {
    void reloadAllFromStorage();
    void refreshTabStatus();

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (changes[EXT_SETTINGS_KEY] || changes[SHARED_PROFILE_KEY]) {
        void reloadAllFromStorage();
        scheduleTabStatusRefresh(80);
      }
    };

    const onTabActivated = () => {
      scheduleTabStatusRefresh(80);
    };
    const onTabUpdated = (_tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (changeInfo.status === 'complete' || changeInfo.url) {
        scheduleTabStatusRefresh(120);
      }
    };
    const onTabRemoved = () => {
      scheduleTabStatusRefresh(120);
    };

    chrome.storage.onChanged.addListener(onStorageChange);
    chrome.tabs?.onActivated?.addListener(onTabActivated);
    chrome.tabs?.onUpdated?.addListener(onTabUpdated);
    chrome.tabs?.onRemoved?.addListener(onTabRemoved);

    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange);
      chrome.tabs?.onActivated?.removeListener(onTabActivated);
      chrome.tabs?.onUpdated?.removeListener(onTabUpdated);
      chrome.tabs?.onRemoved?.removeListener(onTabRemoved);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (tabStatusTimerRef.current !== null) {
        window.clearTimeout(tabStatusTimerRef.current);
      }
    };
  }, [reloadAllFromStorage, refreshTabStatus, scheduleTabStatusRefresh]);

  const activeThemeName = useMemo(
    () => getThemeDisplayName(extSettings.activeThemeId),
    [extSettings.activeThemeId]
  );

  const handleToggleMaster = async (nextEnabled: boolean, forceReload = false) => {
    setBusy(true);
    setPendingConfirm(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_TOGGLE_ENABLED',
        payload: { enabled: nextEnabled, forceReload },
      })) as SwitchActionResponse | undefined;
      setExtSettings((prev) => ({ ...prev, enabled: nextEnabled }));
      if (res?.blockedByDirtyComposer) {
        setPendingConfirm({
          kind: 'toggle',
          enabled: nextEnabled,
          reason: res.error || '当前页面存在未提交内容',
        });
      } else {
        setNeedsReloadNotice(null);
        showToast(
          nextEnabled
            ? res?.reloadedTabId
              ? `已开启 ${activeThemeName} 并刷新当前页`
              : `已开启 ${activeThemeName}`
            : res?.reloadedTabId
              ? '已暂停主题并切回原版 NodeSeek'
              : '已暂停主题套件',
          'success'
        );
      }
    } finally {
      setBusy(false);
      window.setTimeout(() => void refreshTabStatus(), 350);
    }
  };

  const handleSelectTheme = async (themeId: string, forceReload = false) => {
    if (busy) return;
    setBusy(true);
    setPendingConfirm(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_SWITCH_THEME',
        payload: { themeId, forceReload },
      })) as SwitchActionResponse | undefined;
      setExtSettings((prev) => ({ ...prev, enabled: true, activeThemeId: themeId }));
      const name = getThemeDisplayName(themeId);
      if (res?.blockedByDirtyComposer) {
        setPendingConfirm({
          kind: 'theme',
          themeId,
          reason: res.error || '当前页面存在未提交内容',
        });
      } else {
        setNeedsReloadNotice(null);
        showToast(
          res?.reloadedTabId
            ? `已切换为 ${name} 并刷新当前页`
            : `已切换为 ${name}（打开或刷新 NodeSeek 生效）`,
          'success'
        );
      }
    } finally {
      setBusy(false);
      window.setTimeout(() => void refreshTabStatus(), 350);
    }
  };

  const handleColorMode = async (mode: ExtColorMode) => {
    setExtSettings((prev) => ({ ...prev, colorMode: mode }));
    setSharedProfile((prev) => ({ ...prev, theme: mode }));
    await chrome.runtime.sendMessage({
      type: 'NS_EXT_SET_COLOR_MODE',
      payload: { mode },
    });
    const label = mode === 'auto' ? '跟随系统' : mode === 'dark' ? '深色模式' : '浅色模式';
    showToast(`外观已实时切换为${label}`, 'success');
  };

  const handleUpdateSharedProfile = async (patch: Partial<SharedProfile>) => {
    const next = await saveSharedProfile(patch);
    setSharedProfile(next);
  };

  const handleResetSharedProfile = async () => {
    const fresh = await resetSharedProfile();
    setSharedProfile(fresh);
    await chrome.runtime.sendMessage({
      type: 'NS_EXT_SET_COLOR_MODE',
      payload: { mode: fresh.theme },
    });
    showToast('已恢复全部共同设置默认值并实时同步', 'success');
  };

  const handleUpdateExtSettings = async (patch: Partial<ExtSettings>) => {
    const next = await saveExtSettings(patch);
    setExtSettings(next);
    if (patch.syncSharedData !== undefined) {
      setNeedsReloadNotice('跨主题数据共享策略已更新，刷新当前页即可生效');
    }
  };

  const handleApplyAndReload = async (forceReload = false) => {
    setBusy(true);
    setPendingConfirm(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_RELOAD_ACTIVE_TAB',
        payload: { forceReload },
      })) as SwitchActionResponse | undefined;
      if (res?.blockedByDirtyComposer) {
        setPendingConfirm({
          kind: 'reload',
          reason: res.error || '当前页面存在未提交内容',
        });
      } else if (res?.reloadedTabId) {
        setNeedsReloadNotice(null);
        showToast('已刷新当前 NodeSeek 标签页', 'success');
      } else {
        setNeedsReloadNotice(null);
        showToast('当前聚焦的不是 NodeSeek 标签页，设置已自动保存', 'info');
      }
    } finally {
      setBusy(false);
      window.setTimeout(() => void refreshTabStatus(), 400);
    }
  };

  const handleReloadAllTabs = async () => {
    setBusy(true);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_RELOAD_ALL_TABS',
        payload: { forceReload: false },
      })) as ReloadAllTabsResponse | undefined;
      if (!res || res.totalTabs === 0) {
        showToast('当前没有已打开的 NodeSeek 标签页', 'info');
      } else if (res.skippedDirtyCount > 0) {
        showToast(
          `已刷新 ${res.reloadedCount} 个标签页，跳过 ${res.skippedDirtyCount} 个有未提交输入的页面`,
          'warn'
        );
      } else {
        setNeedsReloadNotice(null);
        showToast(`已安全刷新全部 ${res.reloadedCount} 个 NodeSeek 标签页`, 'success');
      }
    } finally {
      setBusy(false);
      window.setTimeout(() => void refreshTabStatus(), 450);
    }
  };

  const handleOpenOrFocusNodeSeek = async () => {
    await chrome.runtime.sendMessage({ type: 'NS_EXT_OPEN_OR_FOCUS_NODESEEK' });
    window.setTimeout(() => void refreshTabStatus(), 450);
  };

  const mountedMismatch =
    tabStatus.status === 'connected' &&
    Boolean(tabStatus.mountedThemeId) &&
    tabStatus.mountedThemeId !== extSettings.activeThemeId;

  const statusMeta = useMemo((): {
    tone: 'ok' | 'warn' | 'info' | 'muted';
    text: string;
    actionLabel: string | null;
    onAction: (() => void) | null;
  } => {
    if (tabStatus.status === 'connected') {
      if (mountedMismatch) {
        return {
          tone: 'warn',
          text: `当前页仍为 ${getThemeDisplayName(tabStatus.mountedThemeId)}，刷新后切至 ${activeThemeName}`,
          actionLabel: '立即刷新',
          onAction: () => {
            void handleApplyAndReload(false);
          },
        };
      }
      return {
        tone: 'ok',
        text: `已连接 · ${getThemeDisplayName(tabStatus.mountedThemeId || extSettings.activeThemeId)}（实时热同步）`,
        actionLabel: null,
        onAction: null,
      };
    }
    if (tabStatus.status === 'unmounted') {
      return {
        tone: 'warn',
        text: '当前 NodeSeek 页尚未挂载最新脚本，刷新后启用实时同步',
        actionLabel: '刷新此页',
        onAction: () => {
          void handleApplyAndReload(false);
        },
      };
    }
    if (tabStatus.status === 'excluded') {
      return {
        tone: 'info',
        text: '登录 / 验证安全页已自动保护，未注入主题脚本',
        actionLabel: null,
        onAction: null,
      };
    }
    if (tabStatus.status === 'paused') {
      return {
        tone: 'muted',
        text: '主题已暂停 · 当前浏览原版 NodeSeek',
        actionLabel: null,
        onAction: null,
      };
    }
    return {
      tone: 'muted',
      text:
        tabStatus.openNodeSeekTabs > 0
          ? `当前非 NodeSeek 页面（后台有 ${tabStatus.openNodeSeekTabs} 个 NodeSeek 标签页）`
          : '当前非 NodeSeek 页面',
      actionLabel: tabStatus.openNodeSeekTabs > 0 ? '切回 NodeSeek' : '打开 NodeSeek',
      onAction: () => {
        void handleOpenOrFocusNodeSeek();
      },
    };
  }, [tabStatus, mountedMismatch, activeThemeName, extSettings.activeThemeId]);

  return (
    <div class="sp-shell">
      <header class="sp-header">
        <div class="sp-header-brand">
          <img
            src="../icons/logo.svg"
            alt="NodeSeek Theme Studio"
            class="sp-logo-img"
            width={34}
            height={34}
          />
          <div>
            <h1 class="sp-title">NodeSeek Theme Studio</h1>
            <p class="sp-subtitle">
              {extSettings.enabled ? `已启用 · ${activeThemeName}` : '已暂停 · 原版 NodeSeek'}
            </p>
          </div>
        </div>
        <button
          type="button"
          class={`sp-switch ${extSettings.enabled ? 'is-on' : ''}`}
          role="switch"
          aria-checked={extSettings.enabled}
          disabled={busy}
          title={extSettings.enabled ? '关闭主题，切回原版 NodeSeek' : '开启主题套件'}
          onClick={() => void handleToggleMaster(!extSettings.enabled)}
        >
          <span class="sp-switch-thumb" />
        </button>
      </header>

      <div class={`sp-status-bar is-${statusMeta.tone}`}>
        <span class={`sp-status-dot is-${statusMeta.tone}`} aria-hidden="true" />
        <span class="sp-status-text">{statusMeta.text}</span>
        {statusMeta.actionLabel && statusMeta.onAction && (
          <button
            type="button"
            class="sp-status-action"
            disabled={busy}
            onClick={statusMeta.onAction}
          >
            {statusMeta.actionLabel}
          </button>
        )}
      </div>

      <nav class="sp-tabs" aria-label="主功能导航">
        {(
          [
            { id: 'themes', label: '主题' },
            { id: 'stickers', label: '表情包' },
            { id: 'shared', label: '共同设置' },
            { id: 'extension', label: '扩展与备份' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            class={`sp-tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab(tab.id);
              setDetailTheme(null);
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {pendingConfirm && (
        <div class="sp-banner-warn" role="alert">
          <div>
            配置已保存，但检测到{pendingConfirm.reason}，暂未自动刷新当前页。
          </div>
          <div class="sp-banner-actions">
            <button
              type="button"
              class="sp-btn-warn"
              onClick={() => {
                if (pendingConfirm.kind === 'theme' && pendingConfirm.themeId) {
                  void handleSelectTheme(pendingConfirm.themeId, true);
                } else if (
                  pendingConfirm.kind === 'toggle' &&
                  typeof pendingConfirm.enabled === 'boolean'
                ) {
                  void handleToggleMaster(pendingConfirm.enabled, true);
                } else {
                  void handleApplyAndReload(true);
                }
              }}
            >
              仍然刷新
            </button>
            <button
              type="button"
              class="sp-btn-ghost"
              onClick={() => setPendingConfirm(null)}
            >
              稍后手动刷新
            </button>
          </div>
        </div>
      )}

      <main class="sp-content">
        {activeTab === 'themes' && detailTheme && (
          <ThemeDetailPanel
            theme={detailTheme}
            isActive={extSettings.enabled && extSettings.activeThemeId === detailTheme.id}
            onBack={() => setDetailTheme(null)}
            onActivateTheme={(id) => void handleSelectTheme(id)}
            onNotify={(msg) => showToast(msg, 'success')}
          />
        )}

        {activeTab === 'themes' && !detailTheme && (
          <ThemesTab
            settings={extSettings}
            busy={busy}
            openNodeSeekTabs={tabStatus.openNodeSeekTabs}
            onSelectTheme={(id) => void handleSelectTheme(id)}
            onColorMode={(m) => void handleColorMode(m)}
            onOpenThemeDetail={(t) => setDetailTheme(t)}
            onReloadAllTabs={() => void handleReloadAllTabs()}
          />
        )}

        {activeTab === 'stickers' && (
          <StickersTab
            profile={sharedProfile}
            onUpdateProfile={(patch) => void handleUpdateSharedProfile(patch)}
            onNotify={(msg, kind) => showToast(msg, kind)}
          />
        )}

        {activeTab === 'shared' && (
          <SharedPrefsTab
            profile={sharedProfile}
            onUpdateProfile={(patch) => void handleUpdateSharedProfile(patch)}
            onResetProfile={() => void handleResetSharedProfile()}
            onNotify={(msg, kind) => showToast(msg, kind)}
          />
        )}

        {activeTab === 'extension' && (
          <ExtensionTab
            settings={extSettings}
            busy={busy}
            openNodeSeekTabs={tabStatus.openNodeSeekTabs}
            onUpdateExtSettings={(patch) => void handleUpdateExtSettings(patch)}
            onReloadAllTabs={() => void handleReloadAllTabs()}
            onReloadAllData={async (notice) => {
              await chrome.runtime.sendMessage({ type: 'NS_EXT_SYNC_RUNTIME_STATE' });
              await reloadAllFromStorage();
              await refreshTabStatus();
              setNeedsReloadNotice(notice || '已导入配置并同步脚本，建议刷新当前页');
            }}
            onNotify={(msg, kind) => showToast(msg, kind)}
          />
        )}
      </main>

      {toast && (
        <div class={`sp-toast is-${toast.kind}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}

      {needsReloadNotice && (
        <div class="sp-apply-bar">
          <span>{needsReloadNotice}</span>
          <button
            type="button"
            class="sp-btn-apply"
            disabled={busy}
            onClick={() => void handleApplyAndReload(false)}
          >
            刷新当前页
          </button>
        </div>
      )}
    </div>
  );
}
