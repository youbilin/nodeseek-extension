/* ==========================================================================
   Background Keyword Radar (`chrome.alarms` + RSS + Desktop Notifications)

   Opt-in only (disabled by default). Polls NodeSeek's lightweight official
   `/rss.xml` feed at >= 3-minute intervals, matches titles against the user's
   `keywordWatchlist`, stores hit history for the Side Panel Tools tab, and
   fires native desktop notifications (clicking opens the matching post).
   ========================================================================== */

import { loadExtEnhancements, type ExtEnhancements } from '../shared/ext-enhancements';
import type { RadarPollNowResponse } from '../shared/protocol';
import {
  matchWatchlistRules,
  parseNodeSeekRssXml,
  RADAR_HITS_KEY,
  RADAR_SEEN_IDS_KEY,
  type RadarHitRecord,
} from '../shared/radar-parser';

export const KEYWORD_RADAR_ALARM = 'ns-ext-keyword-radar';
const MAX_SEEN_IDS = 250;
const MAX_HIT_RECORDS = 50;
const NOTIF_PREFIX = 'ns_radar_post_';

export async function syncKeywordRadarAlarm(enh: ExtEnhancements): Promise<void> {
  await chrome.alarms.clear(KEYWORD_RADAR_ALARM);
  const hasActiveRules = enh.keywordWatchlist.some((r) => r.enabled && r.pattern.trim());
  if (!enh.keywordRadarEnabled || !hasActiveRules) {
    return;
  }
  const periodInMinutes = Math.max(3, Math.min(60, enh.keywordRadarMinutes));
  chrome.alarms.create(KEYWORD_RADAR_ALARM, {
    delayInMinutes: 0.5,
    periodInMinutes,
  });
}

async function fetchLatestRssXml(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch('https://www.nodeseek.com/rss.xml', {
      method: 'GET',
      credentials: 'omit',
      headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function pollKeywordRadarNow(isManual = false): Promise<RadarPollNowResponse> {
  const enh = await loadExtEnhancements();
  const activeRules = enh.keywordWatchlist.filter((r) => r.enabled && r.pattern.trim());
  if (activeRules.length === 0) {
    return {
      ok: false,
      checkedCount: 0,
      newHitCount: 0,
      message: '请先添加至少一条启用的监控关键词',
    };
  }

  let xml: string;
  try {
    xml = await fetchLatestRssXml();
  } catch (err) {
    return {
      ok: false,
      checkedCount: 0,
      newHitCount: 0,
      message: `拉取 NodeSeek RSS 失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const posts = parseNodeSeekRssXml(xml);
  if (posts.length === 0) {
    return {
      ok: true,
      checkedCount: 0,
      newHitCount: 0,
      message: '未解析到最新帖子，请稍后重试',
    };
  }

  const store = await chrome.storage.local.get([RADAR_SEEN_IDS_KEY, RADAR_HITS_KEY]);
  const prevSeenArr: number[] = Array.isArray(store[RADAR_SEEN_IDS_KEY])
    ? (store[RADAR_SEEN_IDS_KEY] as number[])
    : [];
  const prevHits: RadarHitRecord[] = Array.isArray(store[RADAR_HITS_KEY])
    ? (store[RADAR_HITS_KEY] as RadarHitRecord[])
    : [];

  const seenSet = new Set<number>(prevSeenArr);
  const newHits: RadarHitRecord[] = [];
  const now = Date.now();

  for (const post of posts) {
    const matchedRule = matchWatchlistRules(post, activeRules);
    if (!matchedRule) continue;
    if (seenSet.has(post.postId)) continue;
    seenSet.add(post.postId);
    newHits.push({
      postId: post.postId,
      title: post.title,
      url: post.url,
      ...(post.category ? { category: post.category } : {}),
      matchedRule,
      foundAt: now,
    });
  }

  const mergedHits = [...newHits, ...prevHits].slice(0, MAX_HIT_RECORDS);
  const nextSeen = Array.from(seenSet).slice(-MAX_SEEN_IDS);

  await chrome.storage.local.set({
    [RADAR_SEEN_IDS_KEY]: nextSeen,
    [RADAR_HITS_KEY]: mergedHits,
  });

  // Fire up to 3 desktop notifications per poll to avoid notification spam
  if (newHits.length > 0 && chrome.notifications) {
    const iconUrl = chrome.runtime.getURL('icons/icon-128.png');
    for (const hit of newHits.slice(0, 3)) {
      try {
        chrome.notifications.create(`${NOTIF_PREFIX}${hit.postId}`, {
          type: 'basic',
          iconUrl,
          title: `NodeSeek 关键词命中：${hit.matchedRule}`,
          message: hit.title,
          priority: 1,
        });
      } catch {
        // Ignore notification errors if user disabled OS notifications
      }
    }
  }

  const msg =
    newHits.length > 0
      ? `扫描 ${posts.length} 条新帖，发现 ${newHits.length} 条新命中`
      : isManual
        ? `扫描 ${posts.length} 条新帖，暂无新的关键词命中`
        : '';

  return {
    ok: true,
    checkedCount: posts.length,
    newHitCount: newHits.length,
    message: msg,
  };
}

export function handleRadarNotificationClick(notificationId: string): void {
  if (!notificationId.startsWith(NOTIF_PREFIX)) return;
  const postId = parseInt(notificationId.slice(NOTIF_PREFIX.length), 10);
  if (!Number.isFinite(postId) || postId <= 0) return;
  void chrome.tabs.create({ url: `https://www.nodeseek.com/post-${postId}-1` });
  try {
    chrome.notifications.clear(notificationId);
  } catch {
    // ignore
  }
}
