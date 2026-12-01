import { useEffect, useState } from 'preact/hooks';
import {
  DEFAULT_CATEGORIES,
  getAllNavCategoryOptions,
} from '@ns-shared/utils/categories';
import type { UpstreamThemeMeta } from '../../shared/generated-catalog';
import {
  DEFAULT_CLAUDE_THEME_PREFS,
  DEFAULT_PER_THEME_LAYOUT,
  DEFAULT_PRIMARY_NAV_KEYS,
  loadBridgedLocalStorage,
  loadClaudeThemePrefs,
  loadPerThemeLayout,
  saveBridgedLocalStorage,
  saveClaudeThemePrefs,
  savePerThemeLayout,
  type BridgedLocalStorageMap,
  type ClaudeLogoMode,
  type ClaudeThemePrefs,
  type ClaudeThemePrefsPatch,
  type PerThemeLayoutSettings,
  type TgWallpaperMode,
} from '../../shared/preferences-store';
import {
  SectionCard,
  SegmentedControl,
  SliderRow,
  ToggleRow,
} from './UiControls';

const ALL_NAV_OPTIONS = getAllNavCategoryOptions(DEFAULT_CATEGORIES, false);

function NavChipsEditor({
  selectedKeys,
  onChange,
}: {
  selectedKeys: string[];
  onChange: (next: string[]) => void;
}) {
  const toggleKey = (key: string) => {
    if (selectedKeys.includes(key)) {
      if (selectedKeys.length <= 1) return;
      onChange(selectedKeys.filter((k) => k !== key));
    } else {
      onChange([...selectedKeys, key]);
    }
  };

  return (
    <div class="sp-field">
      <div class="sp-slider-head">
        <div class="sp-row-text">
          <div class="sp-row-label">主导航栏版块（已选 {selectedKeys.length} 项）</div>
          <div class="sp-row-hint">点击勾选或取消显示在主导航中的版块</div>
        </div>
        <button
          type="button"
          class="sp-link-sm"
          onClick={() => onChange([...DEFAULT_PRIMARY_NAV_KEYS])}
        >
          恢复默认
        </button>
      </div>
      <div class="sp-chip-grid">
        {ALL_NAV_OPTIONS.map((opt) => {
          const active = selectedKeys.includes(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              class={`sp-chip ${active ? 'is-active' : ''}`}
              onClick={() => toggleKey(opt.key)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeDetailPanel({
  theme,
  isActive,
  onBack,
  onActivateTheme,
  onMarkDirty,
}: {
  theme: UpstreamThemeMeta;
  isActive: boolean;
  onBack: () => void;
  onActivateTheme: (themeId: string) => void;
  onMarkDirty: () => void;
}) {
  const [layout, setLayout] = useState<PerThemeLayoutSettings>(DEFAULT_PER_THEME_LAYOUT);
  const [bridged, setBridged] = useState<BridgedLocalStorageMap>({});
  const [claudePrefs, setClaudePrefs] = useState<ClaudeThemePrefs>(DEFAULT_CLAUDE_THEME_PREFS);

  useEffect(() => {
    const loadAll = async () => {
      const [l, b, c] = await Promise.all([
        loadPerThemeLayout(theme.storagePrefix),
        loadBridgedLocalStorage(),
        theme.id === 'claude-code'
          ? loadClaudeThemePrefs()
          : Promise.resolve(DEFAULT_CLAUDE_THEME_PREFS),
      ]);
      setLayout(l);
      setBridged(b);
      setClaudePrefs(c);
    };
    void loadAll();
  }, [theme.id, theme.storagePrefix]);

  const updateLayout = async (patch: Partial<PerThemeLayoutSettings>) => {
    const next = await savePerThemeLayout(theme.storagePrefix, patch);
    setLayout(next);
    onMarkDirty();
  };

  const updateBridged = async (patch: Partial<BridgedLocalStorageMap>) => {
    const next = await saveBridgedLocalStorage(patch);
    setBridged(next);
    onMarkDirty();
  };

  const updateClaude = async (patch: ClaudeThemePrefsPatch) => {
    const next = await saveClaudeThemePrefs(patch);
    setClaudePrefs(next);
    onMarkDirty();
  };

  const boardRailCollapsed = bridged.ns_board_rail_collapsed_v2 === '1';
  const boardStreamW = Number(bridged.ns_board_stream_w_v2) || 404;

  const tgWallpaper: TgWallpaperMode =
    bridged.ns_tg_wallpaper_v1 === 'solid' || bridged.ns_tg_wallpaper_v1 === 'minimal'
      ? bridged.ns_tg_wallpaper_v1
      : 'pattern';
  const tgAlignMeRight = bridged.ns_tg_align_me_v1 !== '0';
  const tgListW = Number(bridged.ns_tg_list_w_v1) || 380;

  return (
    <div class="sp-stack">
      <div class="sp-detail-bar">
        <button type="button" class="sp-back-btn" onClick={onBack}>
          ← 返回主题列表
        </button>
        {!isActive && (
          <button
            type="button"
            class="sp-btn-primary-sm"
            onClick={() => onActivateTheme(theme.id)}
          >
            切换为此主题
          </button>
        )}
      </div>

      <div class="sp-detail-hero">
        <span class="sp-swatches-lg" aria-hidden="true">
          <span style={{ background: theme.colors.light }} />
          <span style={{ background: theme.colors.dark }} />
        </span>
        <div class="sp-detail-hero-text">
          <div class="sp-theme-title-row">
            <strong>{theme.displayName}</strong>
            <span class="sp-theme-ver">v{theme.version}</span>
            {isActive && <span class="sp-pill-active">当前激活</span>}
          </div>
          <p>{theme.description}</p>
        </div>
      </div>

      {theme.id === 'apple-ui' && (
        <>
          <SectionCard title="顶栏与阅读抽屉" subtitle="仅对 NodeSeek Apple UI 生效">
            <ToggleRow
              label="顶栏显示当前账号等级徽章"
              checked={layout.showTopBarLevel}
              onChange={(v) => void updateLayout({ showTopBarLevel: v })}
            />
            <ToggleRow
              label="默认宽幅展开悬浮阅读抽屉"
              hint="适合 2K / 超宽屏显示器"
              checked={layout.postSheetExpanded}
              onChange={(v) => void updateLayout({ postSheetExpanded: v })}
            />
            <NavChipsEditor
              selectedKeys={layout.primaryNavKeys}
              onChange={(keys) => void updateLayout({ primaryNavKeys: keys })}
            />
          </SectionCard>

          <SectionCard title="测评报告左侧分屏（ReportDock）">
            <ToggleRow
              label="宽屏自动分屏打开 NQ / ANSI 测评报告"
              checked={layout.autoSplitReportTabs}
              onChange={(v) => void updateLayout({ autoSplitReportTabs: v })}
            />
            <SegmentedControl
              label="左侧测评区宽度"
              value={layout.reportDockWidth}
              options={[
                { id: 'compact', label: '紧凑' },
                { id: 'standard', label: '标准' },
                { id: 'wide', label: '宽幅' },
              ]}
              onChange={(v) => void updateLayout({ reportDockWidth: v })}
            />
          </SectionCard>
        </>
      )}

      {theme.id === 'modern-board' && (
        <>
          <SectionCard
            title="分屏工作台布局"
            subtitle="通过扩展 localStorage 双向桥接同步至 Modern Board"
          >
            <ToggleRow
              label="默认折叠左侧工作区导轨"
              checked={boardRailCollapsed}
              onChange={(v) => void updateBridged({ ns_board_rail_collapsed_v2: v ? '1' : '0' })}
            />
            <SliderRow
              label="中间讨论流列表宽度"
              value={Math.max(300, Math.min(560, boardStreamW))}
              min={300}
              max={560}
              step={8}
              onChange={(v) => void updateBridged({ ns_board_stream_w_v2: String(v) })}
            />
          </SectionCard>

          <SectionCard title="导轨版块与测评区">
            <NavChipsEditor
              selectedKeys={layout.primaryNavKeys}
              onChange={(keys) => void updateLayout({ primaryNavKeys: keys })}
            />
            <ToggleRow
              label="宽屏自动展开测评多标签报告"
              checked={layout.autoSplitReportTabs}
              onChange={(v) => void updateLayout({ autoSplitReportTabs: v })}
            />
            <SegmentedControl
              label="测评区宽度"
              value={layout.reportDockWidth}
              options={[
                { id: 'compact', label: '紧凑' },
                { id: 'standard', label: '标准' },
                { id: 'wide', label: '宽幅' },
              ]}
              onChange={(v) => void updateLayout({ reportDockWidth: v })}
            />
          </SectionCard>
        </>
      )}

      {theme.id === 'tg' && (
        <SectionCard
          title="Telegram 聊天画布设置"
          subtitle="通过扩展 localStorage 双向桥接同步至 NodeSeek TG"
        >
          <SegmentedControl<TgWallpaperMode>
            label="聊天区背景壁纸"
            value={tgWallpaper}
            options={[
              { id: 'pattern', label: '经典涂鸦' },
              { id: 'solid', label: '纯色柔和' },
              { id: 'minimal', label: '极简留白' },
            ]}
            onChange={(v) => void updateBridged({ ns_tg_wallpaper_v1: v })}
          />
          <ToggleRow
            label="我的回复气泡靠右对齐"
            hint="仿 Telegram 己方消息布局"
            checked={tgAlignMeRight}
            onChange={(v) => void updateBridged({ ns_tg_align_me_v1: v ? '1' : '0' })}
          />
          <SliderRow
            label="左侧聊天列表栏宽度"
            value={Math.max(260, Math.min(520, tgListW))}
            min={260}
            max={520}
            step={8}
            onChange={(v) => void updateBridged({ ns_tg_list_w_v1: String(v) })}
          />
        </SectionCard>
      )}

      {theme.id === 'claude-code' && (
        <>
          <SectionCard title="品牌 Logo 工坊" subtitle="自定义侧栏顶部图标与名称">
            <SegmentedControl<ClaudeLogoMode>
              label="图标风格"
              value={claudePrefs.logo.mode}
              options={[
                { id: 'claude-code', label: 'Code' },
                { id: 'claude-spark', label: 'Spark' },
                { id: 'terminal', label: '终端' },
                { id: 'minimal-ns', label: 'NS' },
                { id: 'custom-text', label: '文字' },
              ]}
              onChange={(mode) => void updateClaude({ logo: { mode } })}
            />
            <div class="sp-inline-grid">
              <label class="sp-input-group">
                <span>品牌主标题</span>
                <input
                  type="text"
                  maxLength={24}
                  value={claudePrefs.logo.brandTitle}
                  onInput={(e) =>
                    void updateClaude({
                      logo: { brandTitle: (e.target as HTMLInputElement).value },
                    })
                  }
                />
              </label>
              <label class="sp-input-group">
                <span>后缀徽标</span>
                <input
                  type="text"
                  maxLength={12}
                  value={claudePrefs.logo.brandBadge}
                  onInput={(e) =>
                    void updateClaude({
                      logo: { brandBadge: (e.target as HTMLInputElement).value },
                    })
                  }
                />
              </label>
            </div>
            {claudePrefs.logo.mode === 'custom-text' && (
              <div class="sp-inline-grid">
                <label class="sp-input-group">
                  <span>自定义文字/符号</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={claudePrefs.logo.customText}
                    onInput={(e) =>
                      void updateClaude({
                        logo: { customText: (e.target as HTMLInputElement).value },
                      })
                    }
                  />
                </label>
                <label class="sp-input-group">
                  <span>徽标底色</span>
                  <input
                    type="color"
                    value={claudePrefs.logo.customBg}
                    onInput={(e) =>
                      void updateClaude({
                        logo: { customBg: (e.target as HTMLInputElement).value },
                      })
                    }
                  />
                </label>
              </div>
            )}
            <label class="sp-input-group">
              <span>自定义图片 URL（填写后可切为图片模式）</span>
              <div class="sp-input-row">
                <input
                  type="url"
                  placeholder="https://..."
                  value={claudePrefs.logo.customUrl}
                  onInput={(e) =>
                    void updateClaude({
                      logo: { customUrl: (e.target as HTMLInputElement).value },
                    })
                  }
                />
                {claudePrefs.logo.customUrl.trim() && (
                  <button
                    type="button"
                    class={`sp-chip ${claudePrefs.logo.mode === 'custom-url' ? 'is-active' : ''}`}
                    onClick={() => void updateClaude({ logo: { mode: 'custom-url' } })}
                  >
                    启用图链
                  </button>
                )}
              </div>
            </label>
          </SectionCard>

          <SectionCard title="排版与多会话工作台">
            <ToggleRow
              label="正文使用衬线编辑体（Editorial Serif）"
              checked={claudePrefs.editorialSerif}
              onChange={(v) => void updateClaude({ editorialSerif: v })}
            />
            <ToggleRow
              label="紧凑广场列表密度"
              checked={claudePrefs.compactList}
              onChange={(v) => void updateClaude({ compactList: v })}
            />
            <SegmentedControl
              label="正文阅读字号"
              value={claudePrefs.fontSize}
              options={[
                { id: 'sm', label: '紧凑' },
                { id: 'md', label: '标准' },
                { id: 'lg', label: '舒适大字' },
              ]}
              onChange={(v) => void updateClaude({ fontSize: v })}
            />
            <ToggleRow
              label="右侧 Artifact / 测评副屏默认收起"
              checked={claudePrefs.artifactCollapseDefault}
              onChange={(v) => void updateClaude({ artifactCollapseDefault: v })}
            />
            <ToggleRow
              label="默认收起左侧 Sessions 侧栏"
              checked={claudePrefs.sidebarCollapsed}
              onChange={(v) => void updateClaude({ sidebarCollapsed: v })}
            />
            <SliderRow
              label="左侧 Sessions 宽度"
              value={claudePrefs.sidebarWidth}
              min={210}
              max={340}
              step={4}
              onChange={(v) => void updateClaude({ sidebarWidth: v })}
            />
            <SliderRow
              label="右侧 Inspector / Artifact 宽度"
              value={claudePrefs.inspectorWidth}
              min={340}
              max={720}
              step={8}
              onChange={(v) => void updateClaude({ inspectorWidth: v })}
            />
          </SectionCard>
        </>
      )}

      {theme.id !== 'apple-ui' &&
        theme.id !== 'modern-board' &&
        theme.id !== 'tg' &&
        theme.id !== 'claude-code' && (
          <SectionCard
            title="自动兼容模式"
            subtitle="该主题由上游自动发现，尚未登记单独专属 Schema"
          >
            <p class="sp-muted-copy">
              所有「共同设置」（过滤词、屏蔽用户、图床配置、自动签到、阅读习惯与表情包）均已自动继承到
              <strong> {theme.displayName}</strong>。如需配置其专属选项，可在 NodeSeek
              页面内打开该主题原生设置弹窗。
            </p>
          </SectionCard>
        )}
    </div>
  );
}
