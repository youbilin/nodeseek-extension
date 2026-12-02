/* ==========================================================================
   Shared User Level & Registration Metadata Cache (High-Concurrency + Shared)

   Shares `window.__NS_EXT_USER_META_MAP__` with `user-badges-bridge.ts` so
   both level (`rank`, `coin`) and registration days (`days`, `dateStr`) are
   fetched once per UID with high concurrency (6..8) and zero duplicate calls.
   ========================================================================== */

import { computeJoinDays, formatJoinDate } from '../../shared/ext-enhancements';

export interface CachedJoinMeta {
  days: number;
  dateStr: string | null;
  rank?: number;
  coin?: number;
  fetchedAt: number;
}

interface SharedMetaRecord {
  uid: number;
  name?: string;
  rank?: number;
  coin?: number;
  days?: number;
  dateStr?: string | null;
  fetchedAt: number;
}

const JOIN_CACHE_TTL_MS = 6 * 3_600_000;
const MAX_JOIN_CACHE = 1200;
const MAX_CONCURRENT_FETCH = 8;
const LS_CACHE_KEY = 'ns_ext_user_meta_cache_v1';
export const USER_META_SEEDED_EVENT = 'ns-ext:user-meta-seeded';

const inflightUids = new Map<number, Promise<CachedJoinMeta | null>>();
let activeFetches = 0;
const waitQueue: Array<() => void> = [];
let lsLoaded = false;
let lsPersistTimer: number | null = null;

function getGlobalMetaMap(): Map<number, SharedMetaRecord> {
  const w = window as Window & { __NS_EXT_USER_META_MAP__?: Map<number, SharedMetaRecord> };
  if (!w.__NS_EXT_USER_META_MAP__) {
    w.__NS_EXT_USER_META_MAP__ = new Map();
  }
  if (!lsLoaded) {
    lsLoaded = true;
    try {
      const raw = localStorage.getItem(LS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, SharedMetaRecord>;
        const now = Date.now();
        for (const [k, v] of Object.entries(parsed)) {
          if (!v || typeof v.uid !== 'number') continue;
          if (now - (v.fetchedAt || 0) <= JOIN_CACHE_TTL_MS * 2 && !w.__NS_EXT_USER_META_MAP__.has(Number(k))) {
            w.__NS_EXT_USER_META_MAP__.set(Number(k), v);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return w.__NS_EXT_USER_META_MAP__;
}

function schedulePersistLs(): void {
  if (lsPersistTimer !== null) return;
  lsPersistTimer = window.setTimeout(() => {
    lsPersistTimer = null;
    try {
      const map = getGlobalMetaMap();
      const entries = Array.from(map.values())
        .sort((a, b) => (b.fetchedAt || 0) - (a.fetchedAt || 0))
        .slice(0, MAX_JOIN_CACHE);
      const obj: Record<string, SharedMetaRecord> = {};
      for (const item of entries) obj[String(item.uid)] = item;
      localStorage.setItem(LS_CACHE_KEY, JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }, 900);
}

function acquireSlot(): Promise<void> {
  if (activeFetches < MAX_CONCURRENT_FETCH) {
    activeFetches += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeFetches += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeFetches = Math.max(0, activeFetches - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export function setJoinMetaCache(uid: number, meta: CachedJoinMeta): void {
  const map = getGlobalMetaMap();
  if (map.has(uid)) {
    const prev = map.get(uid)!;
    map.delete(uid);
    map.set(uid, {
      ...prev,
      uid,
      days: meta.days,
      dateStr: meta.dateStr ?? prev.dateStr ?? null,
      rank: meta.rank ?? prev.rank,
      coin: meta.coin ?? prev.coin,
      fetchedAt: meta.fetchedAt,
    });
  } else {
    if (map.size >= MAX_JOIN_CACHE) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(uid, {
      uid,
      days: meta.days,
      dateStr: meta.dateStr,
      rank: meta.rank,
      coin: meta.coin,
      fetchedAt: meta.fetchedAt,
    });
  }
  schedulePersistLs();
}

export function peekJoinMeta(uid: number): CachedJoinMeta | null {
  if (!uid || uid <= 0) return null;
  const hit = getGlobalMetaMap().get(uid);
  if (!hit || typeof hit.days !== 'number' || hit.days <= 0) return null;
  if (Date.now() - hit.fetchedAt > JOIN_CACHE_TTL_MS) {
    return null;
  }
  return {
    days: hit.days,
    dateStr: hit.dateStr ?? null,
    rank: hit.rank,
    coin: hit.coin,
    fetchedAt: hit.fetchedAt,
  };
}

export async function fetchJoinMeta(uid: number): Promise<CachedJoinMeta | null> {
  if (!uid || uid <= 0) return null;
  const cached = peekJoinMeta(uid);
  if (cached) return cached;
  const existing = inflightUids.get(uid);
  if (existing) return existing;

  const promise = (async (): Promise<CachedJoinMeta | null> => {
    await acquireSlot();
    try {
      const res = await fetch(`/api/account/getInfo/${uid}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        detail?: { created_at?: string; created_at_str?: string; rank?: number; coin?: number };
        data?: { created_at?: string; created_at_str?: string; rank?: number; coin?: number };
        created_at?: string;
        created_at_str?: string;
        rank?: number;
        coin?: number;
      };
      const profile = json.detail || json.data || json;
      const rawDate = profile.created_at || profile.created_at_str;
      const days = computeJoinDays(rawDate);
      if (!days) return null;
      const meta: CachedJoinMeta = {
        days,
        dateStr:
          formatJoinDate(rawDate) ||
          (profile.created_at_str ? profile.created_at_str.slice(0, 10) : null),
        rank: typeof profile.rank === 'number' ? profile.rank : undefined,
        coin: typeof profile.coin === 'number' ? profile.coin : undefined,
        fetchedAt: Date.now(),
      };
      setJoinMetaCache(uid, meta);
      return meta;
    } catch {
      return null;
    } finally {
      releaseSlot();
      inflightUids.delete(uid);
    }
  })();

  inflightUids.set(uid, promise);
  return promise;
}
