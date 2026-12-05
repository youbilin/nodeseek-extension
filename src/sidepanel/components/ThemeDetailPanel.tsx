import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_CATEGORIES,
  getAllNavCategoryOptions,
} from '@ns-shared/utils/categories';
import type { UpstreamThemeMeta } from '../../shared/generated-catalog';
import {
  CLAUDE_PREFS_STORAGE_KEY,
  DEFAULT_CLAUDE_THEME_PREFS,
  DEFAULT_PER_THEME_LAYOUT,
  DEFAULT_PRIMARY_NAV_KEYS,
  LOCAL_STORAGE_MIRROR_KEY,
  loadBridgedLocalStorage,
  loadClaudeThemePrefs,
  loadPerThemeLayout,
  resetThemeSpecificSettings,
  saveBridgedLocalStorage,
  saveClaudeThemePrefs,
  savePerThemeLayout,
  themeSettingsStorageKey,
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
          <div class="sp-row-hint">点击勾选或取消显示在主导航中的版块（实时生效）</div>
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
  onNotify,
}: {
  theme: UpstreamThemeMeta;
  isActive: boolean;
  onBack: () => void;
  onActivateTheme: (themeId: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [layout, setLayout] = useState<PerThemeLayoutSettings>(DEFAULT_PER_THEME_LAYOUT);
  const [bridged, setBridged] = useState<BridgedLocalStorageMap>({});
  const [claudePrefs, setClaudePrefs] = useState<ClaudeThemePrefs>(DEFAULT_CLAUDE_THEME_PREFS);
  const [confirmReset, setConfirmReset] = useState(false);

  // Debounced local draft for Claude Logo text fields
  const [logoDraft, setLogoDraft] = useState(DEFAULT_CLAUDE_THEME_PREFS.logo);
  const logoTimerRef = useRef<number | null>(null);

  const loadAll = useCallback(async () => {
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
    setLogoDraft(c.logo);
  }, [theme.id, theme.storagePrefix]);

  useEffect(() => {
    setConfirmReset(false);
    void loadAll();

    const themeKey = themeSettingsStorageKey(theme.storagePrefix);
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (
        changes[themeKey] ||
        changes[LOCAL_STORAGE_MIRROR_KEY] ||
        (theme.id === 'claude-code' && changes[CLAUDE_PREFS_STORAGE_KEY])
      ) {
        void loadAll();
      }
    };
    chrome.storage.onChanged.addListener(onStorageChange);
    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange);
      if (logoTimerRef.current !== null) {
        window.clearTimeout(logoTimerRef.current);
      }
    };
  }, [theme.id, theme.storagePrefix, loadAll]);

  const updateLayout = async (patch: Partial<PerThemeLayoutSettings>) => {
    const next = await savePerThemeLayout(theme.storagePrefix, patch);
    setLayout(next);
  };

  const updateBridged = async (patch: Partial<BridgedLocalStorageMap>) => {
    const next = await saveBridgedLocalStorage(patch);
    setBridged(next);
  };

  const updateClaude = async (patch: ClaudeThemePrefsPatch) => {
    const next = await saveClaudeThemePrefs(patch);
    setClaudePrefs(next);
    setLogoDraft(next.logo);
  };

  const scheduleLogoField = (patch: Partial<ClaudeThemePrefs['logo']>, immediate = false) => {
    setLogoDraft((prev) => ({ ...prev, ...patch }));
    if (logoTimerRef.current !== null) {
      window.clearTimeout(logoTimerRef.current);
      logoTimerRef.current = null;
    }
    if (immediate) {
      void updateClaude({ logo: patch });
      return;
    }
    logoTimerRef.current = window.setTimeout(() => {
      logoTimerRef.current = null;
      void updateClaude({ logo: patch });
    }, 240);
  };

  const handleResetTheme = async () => {
    await resetThemeSpecificSettings(theme.id, theme.storagePrefix);
    await loadAll();
    setConfirmReset(false);
    onNotify(`已重置 ${theme.displayName} 专属设置`);
  };

  const boardRailCollapsed = bridged.ns_board_rail_collapsed_v2 === '1';
  const boardStreamW = Number(bridged.ns_board_stream_w_v2) || 404;

  const tgWallpaper: TgWallpaperMode =
    bridged.ns_tg_wallpaper_v1 === 'gradient' || bridged.ns_tg_wallpaper_v1 === 'solid'
      ? bridged.ns_tg_wallpaper_v1
      : 'pattern';
  const tgAlignMeRight = bridged.ns_tg_align_me_v1 !== '0';
  const tgListW = Number(bridged.ns_tg_list_w_v1) || 380;

  const hasCustomSchema =
    theme.id === 'apple-ui' ||
    theme.id === 'modern-board' ||
    theme.id === 'tg' ||
    theme.id === 'claude-code';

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
          <SectionCard title="顶栏与阅读抽屉" subtitle="仅对 NodeSeek Apple UI 生效（实时热同步）">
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
            <SegmentedControl
              label="帖子抽屉展开方向"
              value={layout.postSheetSide}
              options={[
                { id: 'right', label: '从右侧' },
                { id: 'left', label: '从左侧' },
              ]}
              onChange={(v) => void updateLayout({ postSheetSide: v })}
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
            subtitle="通过扩展 localStorage 双向实时桥接至 Modern Board"
          >
            <ToggleRow
              label="默认折叠左侧工作区导轨"
              checked={boardRailCollapsed}
              onChange={(v) => void updateBridged({ ns_board_rail_collapsed_v2: v ? '1' : '0' })}
            />
            <SliderRow
              label="中间讨论流列表宽度"
              value={Math.max(320, Math.min(560, boardStreamW))}
              min={320}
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
          subtitle="通过扩展 localStorage 双向实时桥接至 NodeSeek TG"
        >
          <SegmentedControl<TgWallpaperMode>
            label="聊天区背景壁纸"
            value={tgWallpaper}
            options={[
              { id: 'pattern', label: '经典涂鸦' },
              { id: 'gradient', label: '柔光渐变' },
              { id: 'solid', label: '纯色柔和' },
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
            value={Math.max(300, Math.min(540, tgListW))}
            min={300}
            max={540}
            step={8}
            onChange={(v) => void updateBridged({ ns_tg_list_w_v1: String(v) })}
          />
        </SectionCard>
      )}

      {theme.id === 'claude-code' && (
        <>
          <SectionCard title="品牌 Logo 工坊" subtitle="自定义侧栏顶部图标与名称（实时生效）">
            <SegmentedControl<ClaudeLogoMode>
              label="图标风格"
              value={logoDraft.mode}
              options={[
                { id: 'claude-code', label: 'Code' },
                { id: 'claude-spark', label: 'Spark' },
                { id: 'terminal', label: '终端' },
                { id: 'minimal-ns', label: '原版' },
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
                  value={logoDraft.brandTitle}
                  onInput={(e) =>
                    scheduleLogoField({ brandTitle: (e.target as HTMLInputElement).value })
                  }
                  onBlur={() => scheduleLogoField({ brandTitle: logoDraft.brandTitle }, true)}
                />
              </label>
              <label class="sp-input-group">
                <span>后缀徽标</span>
                <input
                  type="text"
                  maxLength={12}
                  value={logoDraft.brandBadge}
                  onInput={(e) =>
                    scheduleLogoField({ brandBadge: (e.target as HTMLInputElement).value })
                  }
                  onBlur={() => scheduleLogoField({ brandBadge: logoDraft.brandBadge }, true)}
                />
              </label>
            </div>
            {logoDraft.mode === 'custom-text' && (
              <div class="sp-inline-grid">
                <label class="sp-input-group">
                  <span>自定义文字/符号</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={logoDraft.customText}
                    onInput={(e) =>
                      scheduleLogoField({ customText: (e.target as HTMLInputElement).value })
                    }
                    onBlur={() => scheduleLogoField({ customText: logoDraft.customText }, true)}
                  />
                </label>
                <label class="sp-input-group">
                  <span>徽标底色</span>
                  <input
                    type="color"
                    value={logoDraft.customBg}
                    onInput={(e) =>
                      scheduleLogoField({ customBg: (e.target as HTMLInputElement).value })
                    }
                    onChange={(e) =>
                      scheduleLogoField({ customBg: (e.target as HTMLInputElement).value }, true)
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
                  value={logoDraft.customUrl}
                  onInput={(e) =>
                    scheduleLogoField({ customUrl: (e.target as HTMLInputElement).value })
                  }
                  onBlur={() => scheduleLogoField({ customUrl: logoDraft.customUrl }, true)}
                />
                {logoDraft.customUrl.trim() && (
                  <button
                    type="button"
                    class={`sp-chip ${logoDraft.mode === 'custom-url' ? 'is-active' : ''}`}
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
              label="默认收起左侧整个侧栏"
              checked={claudePrefs.sidebarCollapsed}
              onChange={(v) => void updateClaude({ sidebarCollapsed: v })}
            />
            <ToggleRow
              label="折叠左侧「最近浏览」帖子列表"
              checked={claudePrefs.sessionsCollapsed}
              onChange={(v) => void updateClaude({ sessionsCollapsed: v })}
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

      {!hasCustomSchema && (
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

      {hasCustomSchema && (
        <SectionCard title="重置本主题专属设置" subtitle="仅恢复此主题的布局/外观专属项，不影响共同设置">
          {!confirmReset ? (
            <button
              type="button"
              class="sp-btn-danger-outline"
              onClick={() => setConfirmReset(true)}
            >
              重置 {theme.displayName} 专属设置
            </button>
          ) : (
            <div class="sp-confirm-row">
              <span class="sp-muted-copy">确认恢复该主题的默认布局与专属偏好？</span>
              <div class="sp-banner-actions">
                <button
                  type="button"
                  class="sp-btn-danger"
                  onClick={() => void handleResetTheme()}
                >
                  确认重置
                </button>
                <button
                  type="button"
                  class="sp-btn-ghost"
                  onClick={() => setConfirmReset(false)}
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
