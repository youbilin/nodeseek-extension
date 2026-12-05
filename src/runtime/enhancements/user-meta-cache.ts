/* ==========================================================================
   Shared User Level & Registration Metadata Cache (Rate-Limit-Safe + Shared)

   Shares `window.__NS_EXT_USER_META_MAP__` and `window.__NS_USER_INFO_INFLIGHT__`
   with upstream `user-badges.ts` so both level (`rank`, `coin`) and registration
   days (`days`, `dateStr`) are fetched at most once per UID with polite pacing
   (concurrency=2, 320ms interval, 12h cache, 429/403/503 circuit breaker).
   ========================================================================== */

import { computeJoinDays, formatJoinDate } from '../../shared/ext-enhancements';

export interface CachedJoinMeta {
  name?: string;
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

const JOIN_CACHE_TTL_MS = 12 * 3_600_000;
const MAX_JOIN_CACHE = 1200;
const MAX_CONCURRENT_FETCH = 2;
const MIN_INTERVAL_MS = 320;
const LS_CACHE_KEY = 'ns_ext_user_meta_cache_v1';
export const USER_META_SEEDED_EVENT = 'ns-ext:user-meta-seeded';

const inflightPromises = new Map<number, Promise<CachedJoinMeta | null>>();
const failedCooldownUntil = new Map<number, number>();
let activeFetches = 0;
let rateLimitStreak = 0;
let globalBackoffUntil = 0;
const waitQueue: Array<() => void> = [];
let lsLoaded = false;
let lsPersistTimer: number | null = null;

function getSharedInflightSet(): Set<number> {
  const w = window as Window & { __NS_USER_INFO_INFLIGHT__?: Set<number> };
  if (!w.__NS_USER_INFO_INFLIGHT__) {
    w.__NS_USER_INFO_INFLIGHT__ = new Set();
  }
  return w.__NS_USER_INFO_INFLIGHT__;
}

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
  }, 1000);
}

function effectiveMaxConcurrency(): number {
  return rateLimitStreak > 0 ? 1 : MAX_CONCURRENT_FETCH;
}

function acquireSlot(): Promise<void> {
  if (activeFetches < effectiveMaxConcurrency()) {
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
  window.setTimeout(() => {
    activeFetches = Math.max(0, activeFetches - 1);
    if (activeFetches < effectiveMaxConcurrency()) {
      const next = waitQueue.shift();
      if (next) next();
    }
  }, rateLimitStreak > 0 ? 750 : MIN_INTERVAL_MS);
}

export function setJoinMetaCache(uid: number, meta: CachedJoinMeta): void {
  const map = getGlobalMetaMap();
  if (map.has(uid)) {
    const prev = map.get(uid)!;
    map.delete(uid);
    map.set(uid, {
      ...prev,
      uid,
      name: meta.name ?? prev.name,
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
      name: meta.name,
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
    name: hit.name,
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

  const now = Date.now();
  if (now < globalBackoffUntil) return null;
  const cd = failedCooldownUntil.get(uid);
  if (cd && cd > now) return null;

  const existing = inflightPromises.get(uid);
  if (existing) return existing;

  const sharedInflight = getSharedInflightSet();
  if (sharedInflight.has(uid)) {
    // Already being fetched by upstream user-badges.ts; wait for USER_META_SEEDED_EVENT instead of double-fetching
    return null;
  }

  const promise = (async (): Promise<CachedJoinMeta | null> => {
    await acquireSlot();
    if (Date.now() < globalBackoffUntil || sharedInflight.has(uid)) {
      releaseSlot();
      return peekJoinMeta(uid);
    }
    sharedInflight.add(uid);
    try {
      const res = await fetch(`/api/account/getInfo/${uid}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 429 || res.status === 503 || res.status === 403) {
        rateLimitStreak = Math.min(4, rateLimitStreak + 1);
        const backoff = rateLimitStreak === 1 ? 15_000 : rateLimitStreak === 2 ? 30_000 : 60_000;
        globalBackoffUntil = Math.max(globalBackoffUntil, Date.now() + backoff);
        failedCooldownUntil.set(uid, Date.now() + 60_000);
        return null;
      }
      if (!res.ok) {
        failedCooldownUntil.set(uid, Date.now() + 120_000);
        return null;
      }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) {
        globalBackoffUntil = Math.max(globalBackoffUntil, Date.now() + 30_000);
        failedCooldownUntil.set(uid, Date.now() + 60_000);
        return null;
      }
      const json = (await res.json()) as {
        detail?: { member_name?: string; created_at?: string; created_at_str?: string; rank?: number; coin?: number };
        data?: { member_name?: string; created_at?: string; created_at_str?: string; rank?: number; coin?: number };
        member_name?: string;
        created_at?: string;
        created_at_str?: string;
        rank?: number;
        coin?: number;
      };
      const profile = json.detail || json.data || json;
      const rawDate = profile.created_at || profile.created_at_str;
      const days = computeJoinDays(rawDate);
      if (!days) {
        failedCooldownUntil.set(uid, Date.now() + 600_000);
        return null;
      }
      rateLimitStreak = 0;
      failedCooldownUntil.delete(uid);
      const meta: CachedJoinMeta = {
        name: typeof profile.member_name === 'string' && profile.member_name.trim() ? profile.member_name.trim() : undefined,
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
      failedCooldownUntil.set(uid, Date.now() + 45_000);
      return null;
    } finally {
      sharedInflight.delete(uid);
      releaseSlot();
      inflightPromises.delete(uid);
    }
  })();

  inflightPromises.set(uid, promise);
  return promise;
}
