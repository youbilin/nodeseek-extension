import type { ExtSettings } from '../../shared/ext-settings';
import { UPSTREAM_THEMES, type UpstreamThemeMeta } from '../../shared/generated-catalog';
import type { ExtColorMode } from '../../shared/protocol';
import { SectionCard, SegmentedControl } from './UiControls';

const THEME_FEATURE_HINTS: Record<string, string> = {
  'apple-ui': '顶栏导航 · 抽屉宽度 · 测评左侧分屏',
  'modern-board': '导轨折叠 · 讨论流宽度 · 导航与测评',
  tg: '涂鸦壁纸 · 气泡右对齐 · 聊天列表宽度',
  'claude-code': 'Logo 工坊 · 衬线与字号 · 侧栏/Artifact 宽度',
};

export function ThemesTab({
  settings,
  busy,
  onSelectTheme,
  onColorMode,
  onOpenThemeDetail,
}: {
  settings: ExtSettings;
  busy: boolean;
  onSelectTheme: (themeId: string) => void;
  onColorMode: (mode: ExtColorMode) => void;
  onOpenThemeDetail: (theme: UpstreamThemeMeta) => void;
}) {
  return (
    <div class="sp-stack">
      <SectionCard
        title="外观模式"
        subtitle="切换后 0ms 无刷新实时推送至所有已打开的 NodeSeek 标签页"
      >
        <SegmentedControl
          value={settings.colorMode}
          options={[
            { id: 'auto', label: '跟随系统' },
            { id: 'light', label: '浅色' },
            { id: 'dark', label: '深色' },
          ]}
          onChange={onColorMode}
        />
      </SectionCard>

      <SectionCard
        title={`主题画廊（${UPSTREAM_THEMES.length} 套）`}
        subtitle="点击卡片切换主题；点击右侧设置按钮单独定制该主题专属偏好"
      >
        <div class="sp-theme-list">
          {UPSTREAM_THEMES.map((theme) => {
            const isActive = settings.enabled && settings.activeThemeId === theme.id;
            const hint = THEME_FEATURE_HINTS[theme.id];
            return (
              <div
                key={theme.id}
                class={`sp-theme-card ${isActive ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  class="sp-theme-main"
                  disabled={busy}
                  onClick={() => onSelectTheme(theme.id)}
                >
                  <span class="sp-swatches" aria-hidden="true">
                    <span class="sp-swatch" style={{ background: theme.colors.light }} />
                    <span class="sp-swatch" style={{ background: theme.colors.dark }} />
                  </span>
                  <span class="sp-theme-info">
                    <span class="sp-theme-title-row">
                      <strong class="sp-theme-name">{theme.displayName}</strong>
                      <span class="sp-theme-ver">v{theme.version}</span>
                      {isActive && <span class="sp-pill-active">使用中</span>}
                    </span>
                    <span class="sp-theme-desc">{theme.description}</span>
                    {hint && <span class="sp-theme-feature-hint">专属可配：{hint}</span>}
                  </span>
                </button>
                <button
                  type="button"
                  class="sp-theme-gear"
                  title={`配置 ${theme.displayName} 专属偏好`}
                  onClick={() => onOpenThemeDetail(theme)}
                >
                  ⚙
                </button>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
