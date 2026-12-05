/* ==========================================================================
   Unified Preferences Store & Schema Partition (Shared vs Theme-Specific)

   Clean Partition Model:
     1. Shared Preferences (`ns_ext_shared_profile_v1`):
        Configured once in Side Panel -> "共同设置", merged automatically into
        every upstream theme's `*_settings_v1` at runtime.
     2. Per-Theme Preferences:
        - `apple-ui`: `primaryNavKeys`, `showTopBarLevel`, `postSheetExpanded`, `postSheetSide`,
          `autoSplitReportTabs`, `reportDockWidth` (stored in `ns_apple_settings_v1`)
        - `modern-board`: `primaryNavKeys`, `autoSplitReportTabs`, `reportDockWidth`
          (in `ns_board_settings_v1`) + `ns_board_rail_collapsed_v2`,
          `ns_board_stream_w_v2` (via `local-storage-bridge.ts`)
        - `tg`: `ns_tg_wallpaper_v1`, `ns_tg_align_me_v1`, `ns_tg_list_w_v1`
          (via `local-storage-bridge.ts`)
        - `claude-code`: `logo`, `editorialSerif`, `compactList`, `fontSize`,
          `artifactCollapseDefault`, `sidebarCollapsed`, `sidebarWidth`,
          `inspectorWidth` (in `ns_claude_code_prefs_v1`)
   ========================================================================== */

import type {
  AutoCheckinMode,
  CustomStickerItem,
  ExportMdMode,
  KeywordFilterRule,
  ReportDockWidth,
  ReportRenderSize,
  ThemeBaseSettings,
  ThemeMode,
} from '@ns-shared/types/nodeseek';
import { DEFAULT_ENABLED_THEME_STICKER_GROUPS } from '@ns-shared/services/sticker-catalog';
import { normalizeCustomStickerList } from '@ns-shared/services/stickers';

export const SHARED_PROFILE_KEY = 'ns_ext_shared_profile_v1';
export const LOCAL_STORAGE_MIRROR_KEY = 'ns_ext_ls_mirror_v1';
export const SHARED_CUSTOM_STICKERS_KEY = 'ns_ext_shared_custom_stickers_v1';

/** Non-visual user asset suffixes redirected to shared keys when `syncSharedData` is ON. */
export const SHARED_ASSET_SUFFIXES = [
  '_read_map_v1',
  '_history_v1',
  '_drafts_v1',
  '_checkin_date_v1',
  '_custom_stickers_v1',
] as const;

/**
 * Shared `ThemeBaseSettings` fields governed by Side Panel -> "共同设置".
 * Per-theme layout fields (`primaryNavKeys`, `showTopBarLevel`, `postSheetExpanded`, `postSheetSide`,
 * `autoSplitReportTabs`, `reportDockWidth`) intentionally remain per-theme.
 */
export const SHARED_SETTINGS_FIELDS = [
  'theme',
  'adBlockEnabled',
  'hidePromotionInAll',
  'hideSoldPosts',
  'hideReadPosts',
  'showSignatures',
  'autoFoldLongCode',
  'extendedLevelEnabled',
  'autoCheckinEnabled',
  'autoCheckinMode',
  'defaultMdExportMode',
  'lowMemoryMode',
  'reportRenderSize',
  'keywordFilters',
  'blockedUsersLocal',
  'nodeImageApiKey',
  'nodeImageAutoFetchKey',
  'nodeImageFormat',
  'pollUnreadSeconds',
  'enabledThemeStickerGroups',
] as const;

export type SharedSettingField = (typeof SHARED_SETTINGS_FIELDS)[number];

export type SharedProfile = Pick<ThemeBaseSettings, SharedSettingField>;

export const DEFAULT_PRIMARY_NAV_KEYS: string[] = [
  'all',
  'hot',
  'lottery',
  'daily',
  'tech',
  'info',
  'review',
  'trade',
  'carpool',
];

export const DEFAULT_SHARED_PROFILE: SharedProfile = {
  theme: 'auto',
  adBlockEnabled: true,
  hidePromotionInAll: false,
  hideSoldPosts: false,
  hideReadPosts: false,
  showSignatures: false,
  autoFoldLongCode: true,
  extendedLevelEnabled: true,
  autoCheckinEnabled: false,
  autoCheckinMode: 'random',
  defaultMdExportMode: 'op-replies',
  lowMemoryMode: false,
  reportRenderSize: 'auto',
  keywordFilters: [],
  blockedUsersLocal: [],
  nodeImageApiKey: '',
  nodeImageAutoFetchKey: true,
  nodeImageFormat: 'markdown',
  pollUnreadSeconds: 90,
  enabledThemeStickerGroups: [...DEFAULT_ENABLED_THEME_STICKER_GROUPS],
};

/* ── Bridged localStorage Keys (modern-board & tg) ───────────────────────── */
export const BRIDGED_LS_KEYS = [
  'ns_board_rail_collapsed_v2',
  'ns_board_stream_w_v2',
  'ns_tg_wallpaper_v1',
  'ns_tg_align_me_v1',
  'ns_tg_list_w_v1',
] as const;

export type BridgedLsKey = (typeof BRIDGED_LS_KEYS)[number];
export type TgWallpaperMode = 'pattern' | 'gradient' | 'solid';

export interface BridgedLocalStorageMap {
  ns_board_rail_collapsed_v2?: string;
  ns_board_stream_w_v2?: string;
  ns_tg_wallpaper_v1?: TgWallpaperMode;
  ns_tg_align_me_v1?: string;
  ns_tg_list_w_v1?: string;
}

/* ── Theme-Specific Settings Types ───────────────────────────────────────── */
export type PostSheetSide = 'left' | 'right';

export interface PerThemeLayoutSettings {
  primaryNavKeys: string[];
  showTopBarLevel: boolean;
  postSheetExpanded: boolean;
  postSheetSide: PostSheetSide;
  autoSplitReportTabs: boolean;
  reportDockWidth: ReportDockWidth;
}

export const DEFAULT_PER_THEME_LAYOUT: PerThemeLayoutSettings = {
  primaryNavKeys: [...DEFAULT_PRIMARY_NAV_KEYS],
  showTopBarLevel: true,
  postSheetExpanded: false,
  postSheetSide: 'right',
  autoSplitReportTabs: true,
  reportDockWidth: 'standard',
};

export type ClaudeLogoMode =
  | 'claude-code'
  | 'claude-spark'
  | 'terminal'
  | 'minimal-ns'
  | 'custom-url'
  | 'custom-text';

export interface ClaudeLogoConfig {
  mode: ClaudeLogoMode;
  customUrl: string;
  customText: string;
  customBg: string;
  brandTitle: string;
  brandBadge: string;
}

export interface ClaudeThemePrefs {
  logo: ClaudeLogoConfig;
  editorialSerif: boolean;
  compactList: boolean;
  artifactCollapseDefault: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  sidebarCollapsed: boolean;
  sessionsCollapsed: boolean;
  sidebarWidth: number;
  inspectorWidth: number;
}

export const CLAUDE_PREFS_STORAGE_KEY = 'ns_claude_code_prefs_v1';

export const DEFAULT_CLAUDE_THEME_PREFS: ClaudeThemePrefs = {
  logo: {
    mode: 'claude-code',
    customUrl: '',
    customText: '✦',
    customBg: '#d97757',
    brandTitle: 'NodeSeek',
    brandBadge: 'Code',
  },
  editorialSerif: true,
  compactList: false,
  artifactCollapseDefault: true,
  fontSize: 'md',
  sidebarCollapsed: false,
  sessionsCollapsed: false,
  sidebarWidth: 256,
  inspectorWidth: 460,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function normalizeThemeMode(v: unknown): ThemeMode {
  return v === 'light' || v === 'dark' || v === 'auto' ? v : DEFAULT_SHARED_PROFILE.theme;
}

function normalizeCheckinMode(v: unknown): AutoCheckinMode {
  return v === 'fixed' || v === 'random' ? v : DEFAULT_SHARED_PROFILE.autoCheckinMode;
}

function normalizeExportMode(v: unknown): ExportMdMode {
  return v === 'op' || v === 'op-replies' || v === 'all'
    ? v
    : DEFAULT_SHARED_PROFILE.defaultMdExportMode;
}

function normalizeReportSize(v: unknown): ReportRenderSize {
  return v === 'auto' || v === 'compact' || v === 'standard' || v === 'large' || v === 'xlarge'
    ? v
    : DEFAULT_SHARED_PROFILE.reportRenderSize;
}

function normalizeDockWidth(v: unknown): ReportDockWidth {
  return v === 'compact' || v === 'standard' || v === 'wide' ? v : 'standard';
}

export function normalizeSharedProfile(raw: unknown): SharedProfile {
  const input = isRecord(raw) ? (raw as Partial<SharedProfile>) : {};
  const pollRaw = Number(input.pollUnreadSeconds);
  const pollUnreadSeconds = Number.isFinite(pollRaw)
    ? Math.max(45, Math.min(600, Math.round(pollRaw)))
    : DEFAULT_SHARED_PROFILE.pollUnreadSeconds;

  return {
    ...DEFAULT_SHARED_PROFILE,
    ...input,
    theme: normalizeThemeMode(input.theme),
    autoCheckinEnabled: Boolean(input.autoCheckinEnabled),
    autoCheckinMode: normalizeCheckinMode(input.autoCheckinMode),
    defaultMdExportMode: normalizeExportMode(input.defaultMdExportMode),
    reportRenderSize: normalizeReportSize(input.reportRenderSize),
    nodeImageFormat: input.nodeImageFormat === 'direct' ? 'direct' : 'markdown',
    pollUnreadSeconds,
    keywordFilters: Array.isArray(input.keywordFilters)
      ? input.keywordFilters.filter(
          (r): r is KeywordFilterRule =>
            Boolean(r && typeof r === 'object' && typeof r.pattern === 'string' && r.pattern)
        )
      : [],
    blockedUsersLocal: Array.isArray(input.blockedUsersLocal)
      ? input.blockedUsersLocal.filter((u): u is string => typeof u === 'string' && Boolean(u.trim()))
      : [],
    enabledThemeStickerGroups: Array.isArray(input.enabledThemeStickerGroups)
      ? input.enabledThemeStickerGroups.filter((id): id is string => typeof id === 'string')
      : [...DEFAULT_SHARED_PROFILE.enabledThemeStickerGroups],
  };
}

export async function loadSharedProfile(): Promise<SharedProfile> {
  const res = await chrome.storage.local.get(SHARED_PROFILE_KEY);
  return normalizeSharedProfile(res[SHARED_PROFILE_KEY]);
}

export async function saveSharedProfile(patch: Partial<SharedProfile>): Promise<SharedProfile> {
  const current = await loadSharedProfile();
  const next = normalizeSharedProfile({ ...current, ...patch });
  await chrome.storage.local.set({ [SHARED_PROFILE_KEY]: next });
  return next;
}

export async function loadSharedCustomStickers(): Promise<CustomStickerItem[]> {
  const res = await chrome.storage.local.get(SHARED_CUSTOM_STICKERS_KEY);
  return normalizeCustomStickerList(res[SHARED_CUSTOM_STICKERS_KEY]);
}

export async function saveSharedCustomStickers(
  items: CustomStickerItem[]
): Promise<CustomStickerItem[]> {
  const normalized = normalizeCustomStickerList(items);
  await chrome.storage.local.set({ [SHARED_CUSTOM_STICKERS_KEY]: normalized });
  return normalized;
}

export function themeSettingsStorageKey(storagePrefix: string): string {
  return `${storagePrefix}_settings_v1`;
}

export async function loadPerThemeLayout(storagePrefix: string): Promise<PerThemeLayoutSettings> {
  const key = themeSettingsStorageKey(storagePrefix);
  const res = await chrome.storage.local.get(key);
  const raw = isRecord(res[key]) ? res[key] : {};
  const nav = Array.isArray(raw.primaryNavKeys)
    ? raw.primaryNavKeys.filter((k): k is string => typeof k === 'string' && Boolean(k.trim()))
    : [];

  return {
    primaryNavKeys: nav.length > 0 ? nav : [...DEFAULT_PRIMARY_NAV_KEYS],
    showTopBarLevel:
      typeof raw.showTopBarLevel === 'boolean'
        ? raw.showTopBarLevel
        : DEFAULT_PER_THEME_LAYOUT.showTopBarLevel,
    postSheetExpanded: Boolean(raw.postSheetExpanded),
    postSheetSide: raw.postSheetSide === 'left' ? 'left' : 'right',
    autoSplitReportTabs:
      typeof raw.autoSplitReportTabs === 'boolean'
        ? raw.autoSplitReportTabs
        : DEFAULT_PER_THEME_LAYOUT.autoSplitReportTabs,
    reportDockWidth: normalizeDockWidth(raw.reportDockWidth),
  };
}

export async function savePerThemeLayout(
  storagePrefix: string,
  patch: Partial<PerThemeLayoutSettings>
): Promise<PerThemeLayoutSettings> {
  const key = themeSettingsStorageKey(storagePrefix);
  const res = await chrome.storage.local.get(key);
  const prev = isRecord(res[key]) ? res[key] : {};
  const nextLayout = {
    ...(await loadPerThemeLayout(storagePrefix)),
    ...patch,
  };
  await chrome.storage.local.set({
    [key]: {
      ...prev,
      ...nextLayout,
    },
  });
  return nextLayout;
}

export async function loadBridgedLocalStorage(): Promise<BridgedLocalStorageMap> {
  const res = await chrome.storage.local.get(LOCAL_STORAGE_MIRROR_KEY);
  return isRecord(res[LOCAL_STORAGE_MIRROR_KEY])
    ? (res[LOCAL_STORAGE_MIRROR_KEY] as BridgedLocalStorageMap)
    : {};
}

export async function saveBridgedLocalStorage(
  patch: Partial<BridgedLocalStorageMap>
): Promise<BridgedLocalStorageMap> {
  const prev = await loadBridgedLocalStorage();
  const next: BridgedLocalStorageMap = { ...prev, ...patch };
  await chrome.storage.local.set({ [LOCAL_STORAGE_MIRROR_KEY]: next });
  return next;
}

export async function loadClaudeThemePrefs(): Promise<ClaudeThemePrefs> {
  const res = await chrome.storage.local.get(CLAUDE_PREFS_STORAGE_KEY);
  const raw = isRecord(res[CLAUDE_PREFS_STORAGE_KEY])
    ? (res[CLAUDE_PREFS_STORAGE_KEY] as Partial<ClaudeThemePrefs>)
    : {};
  const rawLogo = isRecord(raw.logo) ? (raw.logo as Partial<ClaudeLogoConfig>) : {};
  const fontSize = raw.fontSize === 'sm' || raw.fontSize === 'lg' ? raw.fontSize : 'md';

  return {
    logo: {
      ...DEFAULT_CLAUDE_THEME_PREFS.logo,
      ...rawLogo,
    },
    editorialSerif: raw.editorialSerif !== false,
    compactList: Boolean(raw.compactList),
    artifactCollapseDefault: raw.artifactCollapseDefault !== false,
    fontSize,
    sidebarCollapsed: Boolean(raw.sidebarCollapsed),
    sessionsCollapsed: Boolean(raw.sessionsCollapsed),
    sidebarWidth:
      typeof raw.sidebarWidth === 'number' && Number.isFinite(raw.sidebarWidth)
        ? Math.max(210, Math.min(340, Math.round(raw.sidebarWidth)))
        : DEFAULT_CLAUDE_THEME_PREFS.sidebarWidth,
    inspectorWidth:
      typeof raw.inspectorWidth === 'number' && Number.isFinite(raw.inspectorWidth)
        ? Math.max(340, Math.min(720, Math.round(raw.inspectorWidth)))
        : DEFAULT_CLAUDE_THEME_PREFS.inspectorWidth,
  };
}

export type ClaudeThemePrefsPatch = Partial<Omit<ClaudeThemePrefs, 'logo'>> & {
  logo?: Partial<ClaudeLogoConfig>;
};

export async function saveClaudeThemePrefs(
  patch: ClaudeThemePrefsPatch
): Promise<ClaudeThemePrefs> {
  const prev = await loadClaudeThemePrefs();
  const next: ClaudeThemePrefs = {
    ...prev,
    ...patch,
    logo: patch.logo ? { ...prev.logo, ...patch.logo } : prev.logo,
  };
  await chrome.storage.local.set({ [CLAUDE_PREFS_STORAGE_KEY]: next });
  return next;
}

export async function resetSharedProfile(): Promise<SharedProfile> {
  const fresh: SharedProfile = {
    ...DEFAULT_SHARED_PROFILE,
    keywordFilters: [],
    blockedUsersLocal: [],
    enabledThemeStickerGroups: [...DEFAULT_SHARED_PROFILE.enabledThemeStickerGroups],
  };
  await chrome.storage.local.set({ [SHARED_PROFILE_KEY]: fresh });
  return fresh;
}

export async function resetThemeSpecificSettings(
  themeId: string,
  storagePrefix: string
): Promise<void> {
  if (themeId === 'apple-ui') {
    await savePerThemeLayout(storagePrefix, {
      ...DEFAULT_PER_THEME_LAYOUT,
      primaryNavKeys: [...DEFAULT_PRIMARY_NAV_KEYS],
    });
  } else if (themeId === 'modern-board') {
    await Promise.all([
      savePerThemeLayout(storagePrefix, {
        ...DEFAULT_PER_THEME_LAYOUT,
        primaryNavKeys: [...DEFAULT_PRIMARY_NAV_KEYS],
      }),
      saveBridgedLocalStorage({
        ns_board_rail_collapsed_v2: '0',
        ns_board_stream_w_v2: '404',
      }),
    ]);
  } else if (themeId === 'tg') {
    await saveBridgedLocalStorage({
      ns_tg_wallpaper_v1: 'pattern',
      ns_tg_align_me_v1: '1',
      ns_tg_list_w_v1: '380',
    });
  } else if (themeId === 'claude-code') {
    await chrome.storage.local.set({
      [CLAUDE_PREFS_STORAGE_KEY]: {
        ...DEFAULT_CLAUDE_THEME_PREFS,
        logo: { ...DEFAULT_CLAUDE_THEME_PREFS.logo },
      },
    });
  }
}
