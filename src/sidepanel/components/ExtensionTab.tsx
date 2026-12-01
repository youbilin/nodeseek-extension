import { useState } from 'preact/hooks';
import type { ExtSettings } from '../../shared/ext-settings';
import { UPSTREAM_THEMES } from '../../shared/generated-catalog';
import { SectionCard, SliderRow, ToggleRow } from './UiControls';

export function ExtensionTab({
  settings,
  onUpdateExtSettings,
  onReloadAllData,
}: {
  settings: ExtSettings;
  onUpdateExtSettings: (patch: Partial<ExtSettings>) => void;
  onReloadAllData: () => Promise<void>;
}) {
  const [backupNotice, setBackupNotice] = useState('');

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
    setBackupNotice('已导出全量配置备份（含共同偏好与各主题专属设置）');
  };

  const handleImport = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: Record<string, unknown> };
      if (!parsed || typeof parsed.data !== 'object' || !parsed.data) {
        throw new Error('备份 JSON 格式无效');
      }
      await chrome.storage.local.set(parsed.data);
      await onReloadAllData();
      setBackupNotice('配置导入成功，点击底部刷新按钮即可应用到页面');
    } catch (err) {
      setBackupNotice(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      input.value = '';
    }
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
        {backupNotice && <div class="sp-inline-notice">{backupNotice}</div>}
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
    </div>
  );
}
