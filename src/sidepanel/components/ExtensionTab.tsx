import { useState } from 'preact/hooks';
import {
  DEFAULT_EXT_SETTINGS,
  EXT_SETTINGS_KEY,
  normalizeExtSettings,
  type ExtSettings,
} from '../../shared/ext-settings';
import { UPSTREAM_THEMES } from '../../shared/generated-catalog';
import {
  CLAUDE_PREFS_STORAGE_KEY,
  DEFAULT_CLAUDE_THEME_PREFS,
  DEFAULT_SHARED_PROFILE,
  LOCAL_STORAGE_MIRROR_KEY,
  SHARED_PROFILE_KEY,
  normalizeSharedProfile,
} from '../../shared/preferences-store';
import { SectionCard, SliderRow, ToggleRow } from './UiControls';

function isAllowedBackupKey(key: string): boolean {
  return key.startsWith('ns_') && key.length <= 80;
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
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);

  const handleExport = async () => {
    const all = await chrome.storage.local.get(null);
    const payload = {
      schema: 'nodeseek-extension-backup-v2',
      exportedAt: new Date().toISOString(),
      data: all,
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
      text: '已导出全量配置备份（含共同偏好与各主题专属设置）',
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

      const sanitized: Record<string, unknown> = {};
      let acceptedKeys = 0;
      for (const [k, v] of Object.entries(parsed.data)) {
        if (!isAllowedBackupKey(k)) continue;
        if (k === EXT_SETTINGS_KEY) {
          sanitized[k] = normalizeExtSettings(v);
        } else if (k === SHARED_PROFILE_KEY) {
          sanitized[k] = normalizeSharedProfile(v);
        } else {
          sanitized[k] = v;
        }
        acceptedKeys += 1;
      }

      if (acceptedKeys === 0) {
        throw new Error('备份文件中未找到有效的 NodeSeek 扩展配置项');
      }

      await chrome.storage.local.set(sanitized);
      await onReloadAllData(`已导入 ${acceptedKeys} 项配置并同步后台脚本`);
      setBackupNotice({
        tone: 'ok',
        text: `已导入 ${acceptedKeys} 项配置，后台主题注册与外观状态已同步`,
      });
      onNotify(`成功导入 ${acceptedKeys} 项配置`, 'success');
    } catch (err) {
      const msg = `导入失败：${err instanceof Error ? err.message : String(err)}`;
      setBackupNotice({ tone: 'err', text: msg });
      onNotify(msg, 'warn');
    } finally {
      input.value = '';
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
    });
    await onReloadAllData('已恢复全部默认偏好（已保留阅读记录与草稿）');
    onNotify('已恢复全部默认配置', 'success');
  };

  return (
    <div class="sp-stack">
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

      <SectionCard title="配置备份与迁移">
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
