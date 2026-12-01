import { useCallback, useEffect, useState } from 'preact/hooks';
import {
  DEFAULT_EXT_SETTINGS,
  EXT_SETTINGS_KEY,
  loadExtSettings,
  saveExtSettings,
  type ExtSettings,
} from '../shared/ext-settings';
import type { UpstreamThemeMeta } from '../shared/generated-catalog';
import {
  DEFAULT_SHARED_PROFILE,
  loadSharedProfile,
  saveSharedProfile,
  SHARED_PROFILE_KEY,
  type SharedProfile,
} from '../shared/preferences-store';
import type { ExtColorMode, SwitchActionResponse } from '../shared/protocol';
import { ExtensionTab } from './components/ExtensionTab';
import { SharedPrefsTab } from './components/SharedPrefsTab';
import { ThemeDetailPanel } from './components/ThemeDetailPanel';
import { ThemesTab } from './components/ThemesTab';

type MainTab = 'themes' | 'shared' | 'extension';

interface PendingForceAction {
  kind: 'theme' | 'toggle' | 'reload';
  themeId?: string;
  enabled?: boolean;
  reason: string;
}

export function SidePanelApp() {
  const [activeTab, setActiveTab] = useState<MainTab>('themes');
  const [detailTheme, setDetailTheme] = useState<UpstreamThemeMeta | null>(null);
  const [extSettings, setExtSettings] = useState<ExtSettings>(DEFAULT_EXT_SETTINGS);
  const [sharedProfile, setSharedProfile] = useState<SharedProfile>(DEFAULT_SHARED_PROFILE);
  const [busy, setBusy] = useState(false);
  const [hasUnappliedChanges, setHasUnappliedChanges] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingForceAction | null>(null);

  const reloadAllFromStorage = useCallback(async () => {
    const [ext, shared] = await Promise.all([loadExtSettings(), loadSharedProfile()]);
    setExtSettings(ext);
    setSharedProfile(shared);
  }, []);

  useEffect(() => {
    void reloadAllFromStorage();

    // Live bidirectional sync when user edits settings inside NodeSeek's in-page SettingsModal
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (changes[EXT_SETTINGS_KEY] || changes[SHARED_PROFILE_KEY]) {
        void reloadAllFromStorage();
      }
    };
    chrome.storage.onChanged.addListener(onStorageChange);
    return () => chrome.storage.onChanged.removeListener(onStorageChange);
  }, [reloadAllFromStorage]);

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
        setHasUnappliedChanges(false);
      }
    } finally {
      setBusy(false);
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
      if (res?.blockedByDirtyComposer) {
        setPendingConfirm({
          kind: 'theme',
          themeId,
          reason: res.error || '当前页面存在未提交内容',
        });
      } else {
        setHasUnappliedChanges(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleColorMode = async (mode: ExtColorMode) => {
    setExtSettings((prev) => ({ ...prev, colorMode: mode }));
    setSharedProfile((prev) => ({ ...prev, theme: mode }));
    await chrome.runtime.sendMessage({
      type: 'NS_EXT_SET_COLOR_MODE',
      payload: { mode },
    });
  };

  const handleUpdateSharedProfile = async (patch: Partial<SharedProfile>) => {
    const next = await saveSharedProfile(patch);
    setSharedProfile(next);
    setHasUnappliedChanges(true);
  };

  const handleUpdateExtSettings = async (patch: Partial<ExtSettings>) => {
    const next = await saveExtSettings(patch);
    setExtSettings(next);
    if (patch.syncSharedData !== undefined) {
      setHasUnappliedChanges(true);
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
      } else {
        setHasUnappliedChanges(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="sp-shell">
      <header class="sp-header">
        <div class="sp-header-brand">
          <div class="sp-logo-dot">N</div>
          <div>
            <h1 class="sp-title">NodeSeek Theme Studio</h1>
            <p class="sp-subtitle">
              {extSettings.enabled
                ? `已启用 · ${extSettings.activeThemeId}`
                : '已暂停 · 原版 NodeSeek'}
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

      <nav class="sp-tabs" aria-label="主功能导航">
        {(
          [
            { id: 'themes', label: '主题' },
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
            onMarkDirty={() => setHasUnappliedChanges(true)}
          />
        )}

        {activeTab === 'themes' && !detailTheme && (
          <ThemesTab
            settings={extSettings}
            busy={busy}
            onSelectTheme={(id) => void handleSelectTheme(id)}
            onColorMode={(m) => void handleColorMode(m)}
            onOpenThemeDetail={(t) => setDetailTheme(t)}
          />
        )}

        {activeTab === 'shared' && (
          <SharedPrefsTab
            profile={sharedProfile}
            onUpdateProfile={(patch) => void handleUpdateSharedProfile(patch)}
          />
        )}

        {activeTab === 'extension' && (
          <ExtensionTab
            settings={extSettings}
            onUpdateExtSettings={(patch) => void handleUpdateExtSettings(patch)}
            onReloadAllData={async () => {
              await reloadAllFromStorage();
              setHasUnappliedChanges(true);
            }}
          />
        )}
      </main>

      {hasUnappliedChanges && (
        <div class="sp-apply-bar">
          <span>偏好已自动保存</span>
          <button
            type="button"
            class="sp-btn-apply"
            disabled={busy}
            onClick={() => void handleApplyAndReload(false)}
          >
            应用并刷新当前页
          </button>
        </div>
      )}
    </div>
  );
}
