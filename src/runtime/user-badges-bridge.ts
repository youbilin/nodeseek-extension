/* ==========================================================================
   High-Concurrency User Badges + Registration Days Bridge

   Replaces upstream `shared/services/user-badges.ts` at extension build time
   (Zero-Diff Upstream):
     1. Raises background fetch concurrency from 3 -> 8 (with adaptive 429
        backoff) so feed & floor badges hydrate much faster.
     2. Captures `created_at` / `created_at_str` from the EXACT same
        `/api/account/getInfo/<uid>` response (zero extra API calls!) and
        publishes `{ days, dateStr, rank, coin }` to `window.__NS_EXT_USER_META_MAP__`
        so enhancements render `Lv X | N天` together next to avatars in 0ms.
   ========================================================================== */

import type { NsSpaceProfile, NsUser, NsUserBadgeInfo } from '@ns-shared/types/nodeseek';
import { getStorageNamespace } from '@ns-shared/services/storage';
import { computeJoinDays, formatJoinDate } from '../shared/ext-enhancements';

export interface SharedUserMetaEntry {
  uid: number;
  name?: string;
  rank?: number;
  coin?: number;
  days?: number;
  dateStr?: string | null;
  fetchedAt: number;
}

interface ExtendedBadgeInfo extends NsUserBadgeInfo {
  createdAt?: string;
  joinDays?: number;
  joinDateStr?: string | null;
}

const CACHE_TTL_MS = 6 * 3_600_000;
const MAX_CACHED_USERS = 1400;
const BASE_CONCURRENCY = 8;
const BASE_INTERVAL_MS = 28;
const SHARED_META_EVENT = 'ns-ext:user-meta-seeded';

function storageKey(): string {
  return `${getStorageNamespace()}_user_badges_v1`;
}

function getSharedMetaMap(): Map<number, SharedUserMetaEntry> {
  const w = window as Window & { __NS_EXT_USER_META_MAP__?: Map<number, SharedUserMetaEntry> };
  if (!w.__NS_EXT_USER_META_MAP__) {
    w.__NS_EXT_USER_META_MAP__ = new Map();
  }
  return w.__NS_EXT_USER_META_MAP__;
}

let metaBroadcastTimer: number | null = null;
function notifySharedMetaUpdated(): void {
  if (metaBroadcastTimer !== null) return;
  metaBroadcastTimer = window.setTimeout(() => {
    metaBroadcastTimer = null;
    try {
      window.dispatchEvent(new CustomEvent(SHARED_META_EVENT));
    } catch {
      // ignore
    }
  }, 60);
}

function syncToSharedMeta(info: ExtendedBadgeInfo): void {
  const days = info.joinDays ?? computeJoinDays(info.createdAt);
  const dateStr = info.joinDateStr ?? formatJoinDate(info.createdAt);
  const map = getSharedMetaMap();
  const prev = map.get(info.uid);
  map.set(info.uid, {
    uid: info.uid,
    name: info.name ?? prev?.name,
    rank: info.rank,
    coin: info.coin ?? prev?.coin,
    days: days ?? prev?.days,
    dateStr: dateStr ?? prev?.dateStr ?? null,
    fetchedAt: info.fetchedAt,
  });
  notifySharedMetaUpdated();
}

const badgeMap = new Map<number, ExtendedBadgeInfo>();
const uidListeners = new Map<number, Set<() => void>>();
const dirtyUids = new Set<number>();
const inFlight = new Set<number>();
const pendingUrgent: number[] = [];
const pendingHigh: number[] = [];
const pendingNormal: number[] = [];
const queuedSet = new Set<number>();
const retryCount = new Map<number, number>();
const cooldownUntil = new Map<number, number>();

let storeLoaded = false;
let saveTimer: number | null = null;
let notifyTimer: number | null = null;
let retryPumpTimer: number | null = null;
let activeWorkers = 0;
let globalBackoffUntil = 0;
let visibilityResumeBound = false;

function ensureVisibilityResumeListener(): void {
  if (visibilityResumeBound || typeof document === 'undefined') return;
  visibilityResumeBound = true;
  document.addEventListener('visibilitychange', () => {
    if (
      !document.hidden &&
      (pendingUrgent.length > 0 || pendingHigh.length > 0 || pendingNormal.length > 0)
    ) {
      pumpQueue();
    }
  });
}

function setBadgeEntry(uid: number, info: ExtendedBadgeInfo): void {
  if (badgeMap.has(uid)) {
    badgeMap.delete(uid);
  } else if (badgeMap.size >= MAX_CACHED_USERS) {
    const oldest = badgeMap.keys().next().value;
    if (oldest !== undefined) badgeMap.delete(oldest);
  }
  badgeMap.set(uid, info);
  syncToSharedMeta(info);
}

function loadStoreOnce(): void {
  if (storeLoaded) return;
  storeLoaded = true;
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, ExtendedBadgeInfo>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v.uid !== 'number') continue;
      if (now - (v.fetchedAt || 0) <= CACHE_TTL_MS * 2) {
        const entry: ExtendedBadgeInfo = {
          uid: v.uid,
          name: v.name,
          rank: Number(v.rank || 0),
          coin: typeof v.coin === 'number' ? v.coin : undefined,
          roles: Array.isArray(v.roles) ? v.roles : [],
          fetchedAt: v.fetchedAt || now,
          createdAt: typeof v.createdAt === 'string' ? v.createdAt : undefined,
          joinDays:
            typeof v.joinDays === 'number' && v.joinDays > 0
              ? v.joinDays
              : computeJoinDays(v.createdAt) ?? undefined,
          joinDateStr:
            typeof v.joinDateStr === 'string'
              ? v.joinDateStr
              : formatJoinDate(v.createdAt) ?? undefined,
        };
        badgeMap.set(Number(k), entry);
        syncToSharedMeta(entry);
      }
    }
  } catch {
    // ignore corrupted storage
  }
}

function schedulePersist(): void {
  if (saveTimer !== null) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    try {
      const entries = Array.from(badgeMap.values())
        .sort((a, b) => b.fetchedAt - a.fetchedAt)
        .slice(0, MAX_CACHED_USERS);
      const obj: Record<string, ExtendedBadgeInfo> = {};
      for (const item of entries) {
        obj[String(item.uid)] = item;
      }
      localStorage.setItem(storageKey(), JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }, 800);
}

function emitUpdate(uid?: number): void {
  if (uid && uid > 0) dirtyUids.add(uid);
  if (notifyTimer !== null) return;
  notifyTimer = window.setTimeout(() => {
    notifyTimer = null;
    const flushed = Array.from(dirtyUids);
    dirtyUids.clear();
    for (const u of flushed) {
      const set = uidListeners.get(u);
      if (!set) continue;
      set.forEach((cb) => {
        try {
          cb();
        } catch {
          // ignore
        }
      });
    }
  }, 45);
}

export function subscribeUserBadgeByUid(uid: number, cb: () => void): () => void {
  loadStoreOnce();
  let set = uidListeners.get(uid);
  if (!set) {
    set = new Set();
    uidListeners.set(uid, set);
  }
  set.add(cb);
  return () => {
    const cur = uidListeners.get(uid);
    if (!cur) return;
    cur.delete(cb);
    if (cur.size === 0) uidListeners.delete(uid);
  };
}

export function getCachedUserBadge(uid: number | undefined | null): NsUserBadgeInfo | null {
  if (!uid || uid <= 0) return null;
  loadStoreOnce();
  return badgeMap.get(uid) || null;
}

export function seedUserBadge(info: {
  uid: number;
  name?: string;
  rank?: number;
  coin?: number;
  roles?: Array<{ name: string; display_text: string }>;
  createdAt?: string;
}): void {
  if (!info.uid || info.uid <= 0) return;
  loadStoreOnce();
  const prev = badgeMap.get(info.uid);
  const createdAt = info.createdAt ?? prev?.createdAt;
  const joinDays = computeJoinDays(createdAt) ?? prev?.joinDays;
  const joinDateStr = formatJoinDate(createdAt) ?? prev?.joinDateStr ?? null;
  const next: ExtendedBadgeInfo = {
    uid: info.uid,
    name: info.name ?? prev?.name,
    rank: typeof info.rank === 'number' ? info.rank : prev?.rank ?? 0,
    coin: typeof info.coin === 'number' ? info.coin : prev?.coin,
    roles: Array.isArray(info.roles)
      ? info.roles.map((r) => ({ name: r.name, display_text: r.display_text }))
      : prev?.roles ?? [],
    fetchedAt: Date.now(),
    createdAt,
    joinDays,
    joinDateStr,
  };
  setBadgeEntry(info.uid, next);
  schedulePersist();
  emitUpdate(info.uid);
}

export function seedFromCurrentUser(user: NsUser | null | undefined): void {
  if (!user || !user.member_id) return;
  seedUserBadge({
    uid: user.member_id,
    name: user.member_name,
    rank: user.rank,
    coin: user.coin,
    roles: user.roles || [],
    createdAt: user.created_at,
  });
}

export function seedFromSpaceProfile(profile: NsSpaceProfile | null | undefined): void {
  if (!profile || !profile.member_id) return;
  seedUserBadge({
    uid: profile.member_id,
    name: profile.member_name,
    rank: profile.rank,
    coin: profile.coin,
    roles: (profile.roles || []).map((r) => ({ name: r.name, display_text: r.display_text })),
    createdAt: profile.created_at || profile.created_at_str,
  });
}

function isFresh(uid: number): boolean {
  const hit = badgeMap.get(uid);
  if (!hit) return false;
  if (hit.coin === undefined || hit.joinDays === undefined) return false;
  return Date.now() - hit.fetchedAt < CACHE_TTL_MS;
}

function scheduleRetryPump(delayMs: number): void {
  if (retryPumpTimer !== null) return;
  retryPumpTimer = window.setTimeout(() => {
    retryPumpTimer = null;
    pumpQueue();
  }, Math.max(120, delayMs));
}

async function fetchOneUserBadge(uid: number, fromUrgent: boolean): Promise<void> {
  const now = Date.now();
  if (globalBackoffUntil > now) {
    await new Promise((r) => setTimeout(r, globalBackoffUntil - now));
  }
  try {
    const res = await fetch(`/api/account/getInfo/${uid}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 429 || res.status === 503) {
      const tries = (retryCount.get(uid) || 0) + 1;
      retryCount.set(uid, tries);
      const backoffMs = tries === 1 ? 650 : 1400;
      globalBackoffUntil = Math.max(globalBackoffUntil, Date.now() + backoffMs);
      if (tries <= 2) {
        cooldownUntil.set(uid, Date.now() + backoffMs);
        if (!queuedSet.has(uid)) {
          queuedSet.add(uid);
          if (fromUrgent) pendingUrgent.push(uid);
          else pendingHigh.push(uid);
        }
        scheduleRetryPump(backoffMs + 60);
      } else {
        retryCount.delete(uid);
        cooldownUntil.set(uid, Date.now() + 12_000);
      }
      return;
    }
    if (!res.ok) {
      retryCount.delete(uid);
      cooldownUntil.set(uid, Date.now() + 30_000);
      return;
    }
    const json = (await res.json()) as {
      success?: boolean;
      detail?: NsSpaceProfile;
      data?: NsSpaceProfile;
    } & Partial<NsSpaceProfile>;
    const p = json.detail || json.data || (json.member_id ? (json as NsSpaceProfile) : null);
    if (p && p.member_id) {
      retryCount.delete(uid);
      cooldownUntil.delete(uid);
      const rawDate = p.created_at || p.created_at_str;
      const joinDays = computeJoinDays(rawDate) ?? undefined;
      const joinDateStr =
        formatJoinDate(rawDate) || (p.created_at_str ? p.created_at_str.slice(0, 10) : null);
      setBadgeEntry(uid, {
        uid: p.member_id,
        name: p.member_name,
        rank: Number(p.rank || 0),
        coin: typeof p.coin === 'number' ? p.coin : undefined,
        roles: Array.isArray(p.roles)
          ? p.roles.map((r) => ({ name: r.name, display_text: r.display_text }))
          : [],
        fetchedAt: Date.now(),
        createdAt: rawDate,
        joinDays,
        joinDateStr,
      });
      schedulePersist();
      emitUpdate(uid);
    } else {
      retryCount.delete(uid);
      cooldownUntil.set(uid, Date.now() + 30_000);
    }
  } catch {
    retryCount.delete(uid);
    cooldownUntil.set(uid, Date.now() + 15_000);
  }
}

function dequeueNextUid(): { uid: number; urgent: boolean } | null {
  const now = Date.now();
  const tryPull = (arr: number[], urgent: boolean): { uid: number; urgent: boolean } | null => {
    for (let i = 0; i < arr.length; i++) {
      const uid = arr[i];
      if (isFresh(uid) || inFlight.has(uid)) {
        arr.splice(i, 1);
        queuedSet.delete(uid);
        i--;
        continue;
      }
      const cd = cooldownUntil.get(uid) || 0;
      if (cd > now) continue;
      if (cd > 0) cooldownUntil.delete(uid);
      arr.splice(i, 1);
      queuedSet.delete(uid);
      return { uid, urgent };
    }
    return null;
  };
  return tryPull(pendingUrgent, true) || tryPull(pendingHigh, false) || tryPull(pendingNormal, false);
}

function pumpQueue(): void {
  if (typeof document !== 'undefined' && document.hidden) {
    ensureVisibilityResumeListener();
    return;
  }
  while (activeWorkers < BASE_CONCURRENCY) {
    const next = dequeueNextUid();
    if (next === null) break;
    activeWorkers++;
    inFlight.add(next.uid);
    void (async () => {
      try {
        await fetchOneUserBadge(next.uid, next.urgent);
      } finally {
        inFlight.delete(next.uid);
        await new Promise((r) => setTimeout(r, BASE_INTERVAL_MS));
        activeWorkers--;
        pumpQueue();
      }
    })();
  }
}

function removeFromArray(arr: number[], uid: number): void {
  const idx = arr.indexOf(uid);
  if (idx >= 0) arr.splice(idx, 1);
}

export function requestUserBadges(
  uids: Iterable<number>,
  priority: 'urgent' | 'high' | 'normal' = 'normal'
): void {
  loadStoreOnce();
  const now = Date.now();
  let added = false;

  const list = Array.from(uids);
  if (priority === 'urgent') {
    for (let i = list.length - 1; i >= 0; i--) {
      const uid = Number(list[i]);
      if (!uid || uid <= 0 || isFresh(uid) || inFlight.has(uid)) continue;
      const cd = cooldownUntil.get(uid);
      if (cd && cd > now) continue;
      if (queuedSet.has(uid)) {
        removeFromArray(pendingNormal, uid);
        removeFromArray(pendingHigh, uid);
        removeFromArray(pendingUrgent, uid);
      }
      queuedSet.add(uid);
      pendingUrgent.unshift(uid);
      added = true;
    }
  } else if (priority === 'high') {
    for (let i = list.length - 1; i >= 0; i--) {
      const uid = Number(list[i]);
      if (!uid || uid <= 0 || isFresh(uid) || inFlight.has(uid)) continue;
      const cd = cooldownUntil.get(uid);
      if (cd && cd > now) continue;
      if (queuedSet.has(uid)) {
        if (pendingUrgent.includes(uid)) continue;
        removeFromArray(pendingNormal, uid);
        removeFromArray(pendingHigh, uid);
      }
      queuedSet.add(uid);
      pendingHigh.unshift(uid);
      added = true;
    }
  } else {
    for (const raw of list) {
      const uid = Number(raw);
      if (!uid || uid <= 0 || isFresh(uid) || inFlight.has(uid)) continue;
      const cd = cooldownUntil.get(uid);
      if (cd && cd > now) continue;
      if (queuedSet.has(uid)) continue;
      queuedSet.add(uid);
      pendingNormal.push(uid);
      added = true;
    }
  }

  while (pendingUrgent.length > 90) {
    const dropped = pendingUrgent.pop();
    if (dropped !== undefined) {
      queuedSet.delete(dropped);
      retryCount.delete(dropped);
    }
  }
  while (pendingHigh.length > 80) {
    const dropped = pendingHigh.pop();
    if (dropped !== undefined) {
      queuedSet.delete(dropped);
      retryCount.delete(dropped);
    }
  }
  while (pendingNormal.length > 80) {
    const dropped = pendingNormal.pop();
    if (dropped !== undefined) {
      queuedSet.delete(dropped);
      retryCount.delete(dropped);
    }
  }
  if (cooldownUntil.size > 240) {
    for (const [k, exp] of cooldownUntil) {
      if (exp <= now) cooldownUntil.delete(k);
    }
  }

  if (added) pumpQueue();
}

export function getRoleTagClass(roleName: string): string {
  const n = (roleName || '').toLowerCase();
  if (n === 'creater' || n === 'creator') return 'is-creater';
  if (n === 'admin') return 'is-admin';
  if (n === 'dev') return 'is-dev';
  if (n === 'provider' || n === 'ai-service' || n === 'isp-service' || n === 'agency') {
    return 'is-provider';
  }
  if (n === 'partner' || n === 'channel-owner' || n === 'blog-owner') return 'is-partner';
  if (n === 'arrange') return 'is-arrange';
  if (n === 'recycler') return 'is-recycler';
  if (n === 'fraud' || n === 'banned' || n === 'suspend') return 'is-warn';
  return 'is-role-default';
}
