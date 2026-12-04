/* ==========================================================================
   Smart Backup Merge Engine (Merge vs Overwrite)

   Merges imported or cloud-synced NodeSeek extension configs with local state
   without losing locally added keyword highlights, filters, blocked users,
   user notes, pinned DM contacts, or radar watch rules.
   ========================================================================== */

import type { CustomStickerItem } from '@ns-shared/types/nodeseek';
import { normalizeCustomStickerList } from '@ns-shared/services/stickers';
import {
  addBlockedUserName,
  EXT_ENHANCEMENTS_KEY,
  findPinnedDmIndex,
  findUserNoteIndex,
  normalizeExtEnhancements,
  type ExtEnhancements,
  type KeywordHighlightRule,
  type KeywordWatchRule,
  type PinnedDmUser,
  type UserNoteEntry,
} from './ext-enhancements';
import { EXT_SETTINGS_KEY, normalizeExtSettings } from './ext-settings';
import {
  normalizeSharedProfile,
  SHARED_CUSTOM_STICKERS_KEY,
  SHARED_PROFILE_KEY,
  type SharedProfile,
} from './preferences-store';

export type BackupImportMode = 'merge' | 'overwrite';

/**
 * Merges custom stickers across devices (e.g. Desktop Chrome + Mobile Safari)
 * deduplicating by URL and SHA-256 while preserving local lossless vault flags.
 */
export function mergeCustomStickers(
  localRaw: unknown,
  incomingRaw: unknown
): CustomStickerItem[] {
  const local = normalizeCustomStickerList(localRaw);
  const incoming = normalizeCustomStickerList(incomingRaw);
  const byUrl = new Map<string, CustomStickerItem>();
  const bySha = new Map<string, CustomStickerItem>();
  const ordered: CustomStickerItem[] = [];

  for (const item of local) {
    byUrl.set(item.url, item);
    if (item.sha256) bySha.set(item.sha256, item);
    ordered.push(item);
  }

  const additions: CustomStickerItem[] = [];
  for (const inc of incoming) {
    const hit = byUrl.get(inc.url) || (inc.sha256 ? bySha.get(inc.sha256) : undefined);
    if (hit) {
      // Preserve local vault flag while enriching missing sha256/group
      if (!hit.sha256 && inc.sha256) hit.sha256 = inc.sha256;
      continue;
    }
    byUrl.set(inc.url, inc);
    if (inc.sha256) bySha.set(inc.sha256, inc);
    additions.push(inc);
  }

  return normalizeCustomStickerList([...additions, ...ordered]);
}

export function mergeSharedProfiles(
  local: SharedProfile,
  incoming: SharedProfile
): SharedProfile {
  const mergedFilters = [...local.keywordFilters];
  const seenFilterSig = new Set(
    mergedFilters.map((r) => `${r.pattern.toLowerCase()}|${r.target}|${Boolean(r.isRegex)}`)
  );
  for (const r of incoming.keywordFilters) {
    const sig = `${r.pattern.toLowerCase()}|${r.target}|${Boolean(r.isRegex)}`;
    if (!seenFilterSig.has(sig)) {
      seenFilterSig.add(sig);
      mergedFilters.push(r);
    }
  }

  let mergedBlocked = [...local.blockedUsersLocal];
  for (const u of incoming.blockedUsersLocal) {
    mergedBlocked = addBlockedUserName(mergedBlocked, u);
  }

  const mergedStickerGroups = Array.from(
    new Set([...local.enabledThemeStickerGroups, ...incoming.enabledThemeStickerGroups])
  );

  return normalizeSharedProfile({
    ...local,
    ...incoming,
    // Keep existing API key if incoming is empty
    nodeImageApiKey: incoming.nodeImageApiKey || local.nodeImageApiKey,
    keywordFilters: mergedFilters,
    blockedUsersLocal: mergedBlocked,
    enabledThemeStickerGroups: mergedStickerGroups,
  });
}

export function mergeExtEnhancements(
  local: ExtEnhancements,
  incoming: ExtEnhancements
): ExtEnhancements {
  // 1. Keyword highlights (dedupe by pattern + target + regex)
  const mergedHighlights: KeywordHighlightRule[] = [...local.keywordHighlights];
  const seenHl = new Set(
    mergedHighlights.map((r) => `${r.pattern.toLowerCase()}|${r.target}|${Boolean(r.isRegex)}`)
  );
  for (const r of incoming.keywordHighlights) {
    const sig = `${r.pattern.toLowerCase()}|${r.target}|${Boolean(r.isRegex)}`;
    if (!seenHl.has(sig)) {
      seenHl.add(sig);
      mergedHighlights.push(r);
    }
  }

  // 2. Pinned DM users (dual uid + name dedupe)
  const mergedPinned: PinnedDmUser[] = [...local.pinnedDmUsers];
  for (const p of incoming.pinnedDmUsers) {
    if (findPinnedDmIndex(mergedPinned, p) < 0) {
      mergedPinned.push(p);
    }
  }

  // 3. User notes (newest updatedAt wins on conflict)
  const mergedNotes: UserNoteEntry[] = [...local.userNotes];
  for (const n of incoming.userNotes) {
    const idx = findUserNoteIndex(mergedNotes, n);
    if (idx < 0) {
      mergedNotes.push(n);
    } else if (n.updatedAt > mergedNotes[idx].updatedAt) {
      mergedNotes[idx] = {
        ...n,
        uid: n.uid ?? mergedNotes[idx].uid,
      };
    }
  }

  // 4. Watchlist rules (dedupe by pattern + isRegex)
  const mergedWatch: KeywordWatchRule[] = [...local.keywordWatchlist];
  const seenWatch = new Set(
    mergedWatch.map((w) => `${w.pattern.toLowerCase()}|${Boolean(w.isRegex)}`)
  );
  for (const w of incoming.keywordWatchlist) {
    const sig = `${w.pattern.toLowerCase()}|${Boolean(w.isRegex)}`;
    if (!seenWatch.has(sig)) {
      seenWatch.add(sig);
      mergedWatch.push(w);
    }
  }

  return normalizeExtEnhancements({
    ...local,
    ...incoming,
    keywordHighlights: mergedHighlights,
    pinnedDmUsers: mergedPinned,
    userNotes: mergedNotes,
    keywordWatchlist: mergedWatch,
  });
}

/**
 * Merges or overwrites sanitized backup entries against current local storage snapshot.
 */
export function buildBackupStoragePatch(
  localAll: Record<string, unknown>,
  incomingData: Record<string, unknown>,
  mode: BackupImportMode
): { patch: Record<string, unknown>; acceptedKeys: number } {
  const patch: Record<string, unknown> = {};
  let acceptedKeys = 0;

  for (const [k, v] of Object.entries(incomingData)) {
    if (!k.startsWith('ns_') || k.length > 80 || k === 'ns_ext_webdav_v1') continue;

    if (k === EXT_SETTINGS_KEY) {
      patch[k] = normalizeExtSettings(v);
    } else if (k === SHARED_PROFILE_KEY) {
      const inc = normalizeSharedProfile(v);
      patch[k] =
        mode === 'merge' ? mergeSharedProfiles(normalizeSharedProfile(localAll[k]), inc) : inc;
    } else if (k === EXT_ENHANCEMENTS_KEY) {
      const inc = normalizeExtEnhancements(v);
      patch[k] =
        mode === 'merge' ? mergeExtEnhancements(normalizeExtEnhancements(localAll[k]), inc) : inc;
    } else if (k === SHARED_CUSTOM_STICKERS_KEY || k.endsWith('_custom_stickers_v1')) {
      const baseLocal = patch[SHARED_CUSTOM_STICKERS_KEY] ?? localAll[SHARED_CUSTOM_STICKERS_KEY];
      patch[SHARED_CUSTOM_STICKERS_KEY] =
        mode === 'merge'
          ? mergeCustomStickers(baseLocal, v)
          : normalizeCustomStickerList(v);
    } else {
      patch[k] = v;
    }
    acceptedKeys += 1;
  }

  return { patch, acceptedKeys };
}
