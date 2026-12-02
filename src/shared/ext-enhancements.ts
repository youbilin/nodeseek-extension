/* ==========================================================================
   Extension-Owned Feature Enhancements Schema, Persistence & Pure Helpers

   Stored under `ns_ext_enhancements_v1` in `chrome.storage.local` so all 4
   upstream themes share the exact same enhancement state with 0ms live sync
   and full JSON backup/import compatibility, without modifying `../nodeseek-ui`.
   ========================================================================== */

export const EXT_ENHANCEMENTS_KEY = 'ns_ext_enhancements_v1';

export const HIGHLIGHT_COLOR_IDS = ['amber', 'sky', 'rose', 'emerald', 'violet'] as const;
export type HighlightColorId = (typeof HIGHLIGHT_COLOR_IDS)[number];

export interface HighlightColorMeta {
  readonly id: HighlightColorId;
  readonly label: string;
  readonly swatch: string;
}

export const HIGHLIGHT_COLORS: readonly HighlightColorMeta[] = [
  { id: 'amber', label: '琥珀黄', swatch: '#f59e0b' },
  { id: 'sky', label: '天空蓝', swatch: '#0ea5e9' },
  { id: 'rose', label: '玫瑰红', swatch: '#f43f5e' },
  { id: 'emerald', label: '翡翠绿', swatch: '#10b981' },
  { id: 'violet', label: '紫罗兰', swatch: '#8b5cf6' },
];

export type HighlightTarget = 'title' | 'content' | 'both';

export interface KeywordHighlightRule {
  id: string;
  pattern: string;
  isRegex?: boolean;
  target: HighlightTarget;
  color: HighlightColorId;
  enabled: boolean;
  caseSensitive?: boolean;
}

export const USER_NOTE_TONES = ['neutral', 'good', 'info', 'warn', 'danger'] as const;
export type UserNoteTone = (typeof USER_NOTE_TONES)[number];

export interface UserNoteToneMeta {
  readonly id: UserNoteTone;
  readonly label: string;
  readonly swatch: string;
}

export const USER_NOTE_TONE_LIST: readonly UserNoteToneMeta[] = [
  { id: 'neutral', label: '普通', swatch: '#64748b' },
  { id: 'good', label: '靠谱', swatch: '#10b981' },
  { id: 'info', label: '关注', swatch: '#0ea5e9' },
  { id: 'warn', label: '谨慎', swatch: '#f59e0b' },
  { id: 'danger', label: '警惕', swatch: '#ef4444' },
];

export interface UserNoteEntry {
  uid?: number;
  name: string;
  note: string;
  tone: UserNoteTone;
  updatedAt: number;
}

export interface QuickReplySnippet {
  id: string;
  label: string;
  content: string;
  /** Optional slash command trigger without leading slash (e.g. "fm" -> type "/fm " to expand). */
  shortcut?: string;
}

export interface KeywordWatchRule {
  id: string;
  pattern: string;
  isRegex?: boolean;
  /** Optional category filter (e.g. 'all', 'trade', 'lottery', 'daily', 'tech', 'info'). */
  category?: string;
  /** Optional pipe-separated or regex exclude pattern (e.g. '已出|已收|收'). */
  excludePattern?: string;
  enabled: boolean;
}

export const DEFAULT_QUICK_REPLY_SNIPPETS: readonly QuickReplySnippet[] = [
  { id: 'qr_1', label: '分母', shortcut: 'fm', content: '来当分母，祝楼主好运！' },
  { id: 'qr_2', label: '帮顶', shortcut: 'bd', content: '好鸡帮顶，祝早出！' },
  { id: 'qr_3', label: '已 PM', shortcut: 'pm', content: '已私信，请查收。' },
  { id: 'qr_4', label: '绑定', shortcut: 'bind', content: '绑定，路过看看。' },
];

export interface PinnedDmUser {
  /** Peer numeric UID when available (apple-ui / modern-board / tg). */
  uid?: number;
  /** Peer display name (present across all 4 themes including claude-code). */
  name: string;
  pinnedAt: number;
}

export interface ExtEnhancements {
  /** Show user registration days joined right beside the level badge in user profile views. */
  showProfileJoinDays: boolean;
  /** Warn when interacting with newly registered accounts (trade safety). */
  newAccountWarnEnabled: boolean;
  /** Account age threshold in days below which the new-account warning badge appears. */
  newAccountWarnDays: number;
  /** Master switch for keyword highlighting in post titles & floor content. */
  keywordHighlightsEnabled: boolean;
  /** Show floating highlight navigator & "highlights only" feed filter when matches exist. */
  keywordHighlightNavEnabled: boolean;
  /** Ordered keyword highlight rules. */
  keywordHighlights: KeywordHighlightRule[];
  /** Inject quick-block button on every reply floor & fold blocked users' replies inline. */
  floorQuickBlockEnabled: boolean;
  /** Enable pinning DM conversations to the top of the conversation list. */
  dmPinEnabled: boolean;
  /** Enable inline search & pinned/unread filter bar in DM conversation lists. */
  dmSearchEnabled: boolean;
  /** Ordered list of pinned DM peers (index 0 appears first). */
  pinnedDmUsers: PinnedDmUser[];
  /** Enable local user notes & trade reputation badges across profiles, feeds & floors. */
  userNotesEnabled: boolean;
  /** Stored local user notes. */
  userNotes: UserNoteEntry[];
  /** Show one-click quick-reply snippet chips above reply/DM textareas. */
  quickReplyEnabled: boolean;
  /** User-configurable quick-reply snippets. */
  quickReplySnippets: QuickReplySnippet[];
  /** Optional background keyword radar polling via chrome.alarms + desktop notifications. */
  keywordRadarEnabled: boolean;
  /** Background keyword radar poll interval in minutes (minimum 3 min). */
  keywordRadarMinutes: number;
  /** Watchlist rules monitored by the background keyword radar. */
  keywordWatchlist: KeywordWatchRule[];
}

export const DEFAULT_EXT_ENHANCEMENTS: ExtEnhancements = {
  showProfileJoinDays: true,
  newAccountWarnEnabled: true,
  newAccountWarnDays: 30,
  keywordHighlightsEnabled: true,
  keywordHighlightNavEnabled: true,
  keywordHighlights: [],
  floorQuickBlockEnabled: true,
  dmPinEnabled: true,
  dmSearchEnabled: true,
  pinnedDmUsers: [],
  userNotesEnabled: true,
  userNotes: [],
  quickReplyEnabled: true,
  quickReplySnippets: [...DEFAULT_QUICK_REPLY_SNIPPETS],
  keywordRadarEnabled: false,
  keywordRadarMinutes: 5,
  keywordWatchlist: [],
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidHighlightColor(v: unknown): v is HighlightColorId {
  return typeof v === 'string' && (HIGHLIGHT_COLOR_IDS as readonly string[]).includes(v);
}

function isValidHighlightTarget(v: unknown): v is HighlightTarget {
  return v === 'title' || v === 'content' || v === 'both';
}

function isValidUserNoteTone(v: unknown): v is UserNoteTone {
  return typeof v === 'string' && (USER_NOTE_TONES as readonly string[]).includes(v);
}

export function normalizeUserNoteEntry(raw: unknown): UserNoteEntry | null {
  if (!isRecord(raw)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 60) : '';
  const uidNum = typeof raw.uid === 'number' ? raw.uid : Number(raw.uid);
  const uid = Number.isFinite(uidNum) && uidNum > 0 ? Math.floor(uidNum) : undefined;
  if ((!name && !uid) || !note) return null;
  const updatedRaw = Number(raw.updatedAt);
  return {
    ...(uid ? { uid } : {}),
    name: name || `UID ${uid}`,
    note,
    tone: isValidUserNoteTone(raw.tone) ? raw.tone : 'neutral',
    updatedAt: Number.isFinite(updatedRaw) && updatedRaw > 0 ? updatedRaw : Date.now(),
  };
}

export function normalizeHighlightRule(raw: unknown): KeywordHighlightRule | null {
  if (!isRecord(raw)) return null;
  const pattern = typeof raw.pattern === 'string' ? raw.pattern.trim() : '';
  if (!pattern) return null;
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `hl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    pattern,
    isRegex: Boolean(raw.isRegex),
    target: isValidHighlightTarget(raw.target) ? raw.target : 'both',
    color: isValidHighlightColor(raw.color) ? raw.color : 'amber',
    enabled: raw.enabled !== false,
    caseSensitive: Boolean(raw.caseSensitive),
  };
}

export function normalizePinnedDmUser(raw: unknown): PinnedDmUser | null {
  if (!isRecord(raw)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const uidNum = typeof raw.uid === 'number' ? raw.uid : Number(raw.uid);
  const uid = Number.isFinite(uidNum) && uidNum > 0 ? Math.floor(uidNum) : undefined;
  if (!name && !uid) return null;
  const pinnedAtRaw = Number(raw.pinnedAt);
  const pinnedAt = Number.isFinite(pinnedAtRaw) && pinnedAtRaw > 0 ? pinnedAtRaw : Date.now();
  return {
    ...(uid ? { uid } : {}),
    name: name || `UID ${uid}`,
    pinnedAt,
  };
}

export function normalizeExtEnhancements(raw: unknown): ExtEnhancements {
  const input = isRecord(raw) ? (raw as Partial<ExtEnhancements>) : {};

  const rules: KeywordHighlightRule[] = [];
  if (Array.isArray(input.keywordHighlights)) {
    const seenIds = new Set<string>();
    for (const item of input.keywordHighlights) {
      const norm = normalizeHighlightRule(item);
      if (!norm || seenIds.has(norm.id)) continue;
      seenIds.add(norm.id);
      rules.push(norm);
    }
  }

  const pinned: PinnedDmUser[] = [];
  if (Array.isArray(input.pinnedDmUsers)) {
    for (const item of input.pinnedDmUsers) {
      const norm = normalizePinnedDmUser(item);
      if (!norm) continue;
      if (findPinnedDmIndex(pinned, norm) >= 0) continue;
      pinned.push(norm);
    }
  }

  const notes: UserNoteEntry[] = [];
  if (Array.isArray(input.userNotes)) {
    for (const item of input.userNotes) {
      const norm = normalizeUserNoteEntry(item);
      if (!norm) continue;
      if (findUserNoteIndex(notes, norm) >= 0) continue;
      notes.push(norm);
    }
  }

  let snippets: QuickReplySnippet[];
  if (Array.isArray(input.quickReplySnippets)) {
    snippets = [];
    const seenSnippetIds = new Set<string>();
    for (const item of input.quickReplySnippets) {
      if (!isRecord(item)) continue;
      const content = typeof item.content === 'string' ? item.content.trim().slice(0, 300) : '';
      if (!content) continue;
      const label =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 16)
          : content.slice(0, 10);
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const rawShortcut =
        typeof item.shortcut === 'string'
          ? item.shortcut.trim().replace(/^\/+/, '').replace(/\s+/g, '').slice(0, 12).toLowerCase()
          : '';
      if (seenSnippetIds.has(id)) continue;
      seenSnippetIds.add(id);
      snippets.push({
        id,
        label,
        content,
        ...(rawShortcut ? { shortcut: rawShortcut } : {}),
      });
    }
  } else {
    snippets = [...DEFAULT_QUICK_REPLY_SNIPPETS];
  }

  const watchlist: KeywordWatchRule[] = [];
  if (Array.isArray(input.keywordWatchlist)) {
    const seenWatchIds = new Set<string>();
    for (const item of input.keywordWatchlist) {
      if (!isRecord(item)) continue;
      const pattern = typeof item.pattern === 'string' ? item.pattern.trim() : '';
      if (!pattern) continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `kwm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (seenWatchIds.has(id)) continue;
      seenWatchIds.add(id);
      const category =
        typeof item.category === 'string' && item.category.trim()
          ? item.category.trim().toLowerCase()
          : 'all';
      const excludePattern =
        typeof item.excludePattern === 'string' ? item.excludePattern.trim().slice(0, 80) : '';
      watchlist.push({
        id,
        pattern,
        isRegex: Boolean(item.isRegex),
        category,
        ...(excludePattern ? { excludePattern } : {}),
        enabled: item.enabled !== false,
      });
    }
  }

  const warnDaysRaw = Number(input.newAccountWarnDays);
  const newAccountWarnDays = Number.isFinite(warnDaysRaw)
    ? Math.max(7, Math.min(365, Math.round(warnDaysRaw)))
    : DEFAULT_EXT_ENHANCEMENTS.newAccountWarnDays;

  const radarMinRaw = Number(input.keywordRadarMinutes);
  const keywordRadarMinutes = Number.isFinite(radarMinRaw)
    ? Math.max(3, Math.min(60, Math.round(radarMinRaw)))
    : DEFAULT_EXT_ENHANCEMENTS.keywordRadarMinutes;

  return {
    showProfileJoinDays:
      typeof input.showProfileJoinDays === 'boolean'
        ? input.showProfileJoinDays
        : DEFAULT_EXT_ENHANCEMENTS.showProfileJoinDays,
    newAccountWarnEnabled:
      typeof input.newAccountWarnEnabled === 'boolean'
        ? input.newAccountWarnEnabled
        : DEFAULT_EXT_ENHANCEMENTS.newAccountWarnEnabled,
    newAccountWarnDays,
    keywordHighlightsEnabled:
      typeof input.keywordHighlightsEnabled === 'boolean'
        ? input.keywordHighlightsEnabled
        : DEFAULT_EXT_ENHANCEMENTS.keywordHighlightsEnabled,
    keywordHighlightNavEnabled:
      typeof input.keywordHighlightNavEnabled === 'boolean'
        ? input.keywordHighlightNavEnabled
        : DEFAULT_EXT_ENHANCEMENTS.keywordHighlightNavEnabled,
    keywordHighlights: rules,
    floorQuickBlockEnabled:
      typeof input.floorQuickBlockEnabled === 'boolean'
        ? input.floorQuickBlockEnabled
        : DEFAULT_EXT_ENHANCEMENTS.floorQuickBlockEnabled,
    dmPinEnabled:
      typeof input.dmPinEnabled === 'boolean'
        ? input.dmPinEnabled
        : DEFAULT_EXT_ENHANCEMENTS.dmPinEnabled,
    dmSearchEnabled:
      typeof input.dmSearchEnabled === 'boolean'
        ? input.dmSearchEnabled
        : DEFAULT_EXT_ENHANCEMENTS.dmSearchEnabled,
    pinnedDmUsers: pinned,
    userNotesEnabled:
      typeof input.userNotesEnabled === 'boolean'
        ? input.userNotesEnabled
        : DEFAULT_EXT_ENHANCEMENTS.userNotesEnabled,
    userNotes: notes,
    quickReplyEnabled:
      typeof input.quickReplyEnabled === 'boolean'
        ? input.quickReplyEnabled
        : DEFAULT_EXT_ENHANCEMENTS.quickReplyEnabled,
    quickReplySnippets: snippets,
    keywordRadarEnabled: Boolean(input.keywordRadarEnabled),
    keywordRadarMinutes,
    keywordWatchlist: watchlist,
  };
}

/* ── Storage Helpers ──────────────────────────────────────────────────────── */

export async function loadExtEnhancements(): Promise<ExtEnhancements> {
  const res = await chrome.storage.local.get(EXT_ENHANCEMENTS_KEY);
  return normalizeExtEnhancements(res[EXT_ENHANCEMENTS_KEY]);
}

export async function saveExtEnhancements(
  patch: Partial<ExtEnhancements>
): Promise<ExtEnhancements> {
  const current = await loadExtEnhancements();
  const next = normalizeExtEnhancements({ ...current, ...patch });
  await chrome.storage.local.set({ [EXT_ENHANCEMENTS_KEY]: next });
  return next;
}

export async function resetExtEnhancements(): Promise<ExtEnhancements> {
  const fresh: ExtEnhancements = {
    ...DEFAULT_EXT_ENHANCEMENTS,
    keywordHighlights: [],
    pinnedDmUsers: [],
    userNotes: [],
    quickReplySnippets: [...DEFAULT_QUICK_REPLY_SNIPPETS],
    keywordWatchlist: [],
  };
  await chrome.storage.local.set({ [EXT_ENHANCEMENTS_KEY]: fresh });
  return fresh;
}

/* ── Pure Helpers: Registration Days ──────────────────────────────────────── */

const MS_PER_DAY = 86_400_000;

export function computeJoinDays(
  createdAt: string | number | Date | undefined | null,
  nowMs: number = Date.now()
): number | null {
  if (createdAt === undefined || createdAt === null || createdAt === '') return null;
  let ts: number;
  if (createdAt instanceof Date) {
    ts = createdAt.getTime();
  } else if (typeof createdAt === 'number') {
    ts = createdAt < 1e12 ? createdAt * 1000 : createdAt;
  } else {
    const trimmed = createdAt.trim();
    if (!trimmed) return null;
    ts = Date.parse(trimmed);
    // Support YYYY-MM-DD HH:mm:ss without T separator
    if (!Number.isFinite(ts) && /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(trimmed)) {
      ts = Date.parse(trimmed.replace(/\s+/, 'T'));
    }
  }
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const diff = nowMs - ts;
  if (diff < 0) return 1;
  return Math.max(1, Math.floor(diff / MS_PER_DAY) + 1);
}

export function formatJoinDate(createdAt: string | number | Date | undefined | null): string | null {
  if (createdAt === undefined || createdAt === null || createdAt === '') return null;
  const ts =
    createdAt instanceof Date
      ? createdAt.getTime()
      : typeof createdAt === 'number'
        ? createdAt < 1e12
          ? createdAt * 1000
          : createdAt
        : Date.parse(String(createdAt).trim());
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export type LevelColorTier = 'lv-0' | 'lv-2' | 'lv-4' | 'lv-6' | 'lv-7' | 'lv-10';
export type DaysColorTier = 'd-0' | 'd-1' | 'd-2' | 'd-3' | 'd-4' | 'd-5' | 'd-6';

/** Maps user level (official Lv0..6 & extended Lv7+) to a semantic badge color tier. */
export function resolveLevelTier(level: number | undefined | null): LevelColorTier {
  const lv = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : 0;
  if (lv >= 10) return 'lv-10';
  if (lv >= 7) return 'lv-7';
  if (lv >= 6) return 'lv-6';
  if (lv >= 4) return 'lv-4';
  if (lv >= 2) return 'lv-2';
  return 'lv-0';
}

/**
 * Maps registration days in strict 200-day buckets:
 *   d-0: 0–199, d-1: 200–399, d-2: 400–599, d-3: 600–799,
 *   d-4: 800–999, d-5: 1000–1199, d-6: 1200+
 */
export function resolveDaysTier(days: number | undefined | null): DaysColorTier {
  const d = typeof days === 'number' && Number.isFinite(days) && days > 0 ? Math.floor(days) : 0;
  const bucket = Math.min(6, Math.floor(d / 200));
  return `d-${bucket}` as DaysColorTier;
}

/* ── Pure Helpers: Keyword Highlighting ───────────────────────────────────── */

export interface CompiledHighlightRule {
  id: string;
  target: HighlightTarget;
  color: HighlightColorId;
  regex: RegExp;
}

export interface HighlightTextMatch {
  start: number;
  end: number;
  color: HighlightColorId;
  ruleId: string;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function validateHighlightPattern(pattern: string, isRegex: boolean): string {
  const trimmed = pattern.trim();
  if (!trimmed) return '';
  if (!isRegex) return '';
  try {
    new RegExp(trimmed, 'gi');
    return '';
  } catch (err) {
    return `正则语法错误：${err instanceof Error ? err.message : '无效表达式'}`;
  }
}

export function compileHighlightRules(
  rules: readonly KeywordHighlightRule[],
  scope?: 'title' | 'content'
): CompiledHighlightRule[] {
  const compiled: CompiledHighlightRule[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (scope && rule.target !== 'both' && rule.target !== scope) continue;
    const trimmed = rule.pattern.trim();
    if (!trimmed) continue;
    const flags = rule.caseSensitive ? 'g' : 'gi';
    try {
      const source = rule.isRegex ? trimmed : escapeRegExp(trimmed);
      const regex = new RegExp(source, flags);
      compiled.push({
        id: rule.id,
        target: rule.target,
        color: rule.color,
        regex,
      });
    } catch {
      // Skip malformed regex rules safely
    }
  }
  return compiled;
}

/**
 * Finds all non-empty matches in `text` across compiled rules with zero-length
 * regex loop protection and a per-node match cap.
 */
export function findHighlightMatches(
  text: string,
  rules: readonly CompiledHighlightRule[],
  maxMatches = 64
): HighlightTextMatch[] {
  if (!text || rules.length === 0) return [];
  const matches: HighlightTextMatch[] = [];

  for (const rule of rules) {
    rule.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = rule.regex.exec(text)) !== null) {
      guard += 1;
      if (guard > 200 || matches.length >= maxMatches) break;
      const matched = m[0];
      if (matched.length === 0) {
        // Prevent infinite loop on zero-width regex like `^` or `a*`
        rule.regex.lastIndex += 1;
        if (rule.regex.lastIndex > text.length) break;
        continue;
      }
      matches.push({
        start: m.index,
        end: m.index + matched.length,
        color: rule.color,
        ruleId: rule.id,
      });
    }
    if (matches.length >= maxMatches) break;
  }

  return matches;
}

/* ── Pure Helpers: Pinned DM Users ────────────────────────────────────────── */

export interface DmPeerIdentity {
  uid?: number;
  name: string;
}

export function findPinnedDmIndex(
  pinnedList: readonly PinnedDmUser[],
  peer: DmPeerIdentity
): number {
  const normName = peer.name.trim().toLowerCase();
  const hasUid = typeof peer.uid === 'number' && Number.isFinite(peer.uid) && peer.uid > 0;

  for (let i = 0; i < pinnedList.length; i++) {
    const entry = pinnedList[i];
    if (hasUid && entry.uid && entry.uid === peer.uid) {
      return i;
    }
    if (normName && entry.name.trim().toLowerCase() === normName) {
      return i;
    }
  }
  return -1;
}

export function togglePinnedDmUser(
  pinnedList: readonly PinnedDmUser[],
  peer: DmPeerIdentity
): { next: PinnedDmUser[]; pinned: boolean } {
  const idx = findPinnedDmIndex(pinnedList, peer);
  if (idx >= 0) {
    return {
      next: pinnedList.filter((_, i) => i !== idx),
      pinned: false,
    };
  }
  const cleanName = peer.name.trim();
  const validUid =
    typeof peer.uid === 'number' && Number.isFinite(peer.uid) && peer.uid > 0
      ? Math.floor(peer.uid)
      : undefined;
  if (!cleanName && !validUid) {
    return { next: [...pinnedList], pinned: false };
  }
  const item: PinnedDmUser = {
    ...(validUid ? { uid: validUid } : {}),
    name: cleanName || `UID ${validUid}`,
    pinnedAt: Date.now(),
  };
  return {
    next: [item, ...pinnedList],
    pinned: true,
  };
}

export function movePinnedDmUser(
  pinnedList: readonly PinnedDmUser[],
  index: number,
  direction: -1 | 1
): PinnedDmUser[] {
  const target = index + direction;
  if (index < 0 || index >= pinnedList.length || target < 0 || target >= pinnedList.length) {
    return [...pinnedList];
  }
  const copy = [...pinnedList];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

/* ── Pure Helpers: Local Blocked Users ────────────────────────────────────── */

export function isBlockedUserName(list: readonly string[], name: string): boolean {
  const norm = name.trim().toLowerCase();
  if (!norm) return false;
  return list.some((u) => u.trim().toLowerCase() === norm);
}

export function addBlockedUserName(list: readonly string[], name: string): string[] {
  const clean = name.trim();
  if (!clean) return [...list];
  if (isBlockedUserName(list, clean)) return [...list];
  return [...list, clean];
}

export function removeBlockedUserName(list: readonly string[], name: string): string[] {
  const norm = name.trim().toLowerCase();
  if (!norm) return [...list];
  return list.filter((u) => u.trim().toLowerCase() !== norm);
}

/* ── Pure Helpers: User Notes & Trade Reputation Tags ─────────────────────── */

export function findUserNoteIndex(
  notes: readonly UserNoteEntry[],
  peer: DmPeerIdentity
): number {
  const normName = peer.name.trim().toLowerCase();
  const hasUid = typeof peer.uid === 'number' && Number.isFinite(peer.uid) && peer.uid > 0;
  for (let i = 0; i < notes.length; i++) {
    const entry = notes[i];
    if (hasUid && entry.uid && entry.uid === peer.uid) return i;
    if (normName && entry.name.trim().toLowerCase() === normName) return i;
  }
  return -1;
}

export function findUserNote(
  notes: readonly UserNoteEntry[],
  peer: DmPeerIdentity
): UserNoteEntry | null {
  const idx = findUserNoteIndex(notes, peer);
  return idx >= 0 ? notes[idx] : null;
}

export function upsertUserNote(
  notes: readonly UserNoteEntry[],
  input: { uid?: number; name: string; note: string; tone?: UserNoteTone }
): UserNoteEntry[] {
  const cleanNote = input.note.trim().slice(0, 60);
  const cleanName = input.name.trim();
  const validUid =
    typeof input.uid === 'number' && Number.isFinite(input.uid) && input.uid > 0
      ? Math.floor(input.uid)
      : undefined;

  if (!cleanName && !validUid) return [...notes];
  const idx = findUserNoteIndex(notes, { uid: validUid, name: cleanName });

  // Empty note deletes existing entry
  if (!cleanNote) {
    return idx >= 0 ? notes.filter((_, i) => i !== idx) : [...notes];
  }

  const nextEntry: UserNoteEntry = {
    ...(validUid ?? (idx >= 0 ? notes[idx].uid : undefined)
      ? { uid: validUid ?? (idx >= 0 ? notes[idx].uid : undefined) }
      : {}),
    name: cleanName || (idx >= 0 ? notes[idx].name : `UID ${validUid}`),
    note: cleanNote,
    tone: input.tone ?? (idx >= 0 ? notes[idx].tone : 'neutral'),
    updatedAt: Date.now(),
  };

  if (idx >= 0) {
    const copy = [...notes];
    copy[idx] = nextEntry;
    return copy;
  }
  return [nextEntry, ...notes];
}

export function removeUserNote(
  notes: readonly UserNoteEntry[],
  peer: DmPeerIdentity
): UserNoteEntry[] {
  const idx = findUserNoteIndex(notes, peer);
  if (idx < 0) return [...notes];
  return notes.filter((_, i) => i !== idx);
}

