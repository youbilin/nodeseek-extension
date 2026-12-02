/* ==========================================================================
   Pure NodeSeek RSS / Feed Parser & Advanced Keyword Watchlist Matcher

   Supports category filtering (trade / lottery / daily / tech / info / etc.)
   and exclusion keywords (e.g. "已出|已收") to eliminate noisy alerts.
   ========================================================================== */

import type { KeywordWatchRule } from './ext-enhancements';

export interface RadarFeedPost {
  postId: number;
  title: string;
  url: string;
  category?: string;
  author?: string;
  pubDate?: string;
}

export interface RadarHitRecord {
  postId: number;
  title: string;
  url: string;
  category?: string;
  matchedRule: string;
  foundAt: number;
}

export const RADAR_HITS_KEY = 'ns_ext_radar_hits_v1';
export const RADAR_SEEN_IDS_KEY = 'ns_ext_radar_seen_v1';

export const RADAR_CATEGORY_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'all', label: '全站版块' },
  { id: 'trade', label: '交易' },
  { id: 'lottery', label: '抽奖' },
  { id: 'daily', label: '日常' },
  { id: 'tech', label: '技术' },
  { id: 'info', label: '情报' },
  { id: 'review', label: '测评' },
  { id: 'carpool', label: '拼车' },
];

const CATEGORY_ALIAS_MAP: Record<string, string> = {
  交易: 'trade',
  抽奖: 'lottery',
  日常: 'daily',
  技术: 'tech',
  情报: 'info',
  测评: 'review',
  拼车: 'carpool',
  推广: 'promotion',
};

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = re.exec(block);
  return m ? decodeXmlEntities(m[1]) : '';
}

function normalizeCategoryKey(raw: string): string | undefined {
  const clean = raw.trim();
  if (!clean) return undefined;
  return CATEGORY_ALIAS_MAP[clean] || clean.toLowerCase();
}

/**
 * Parses NodeSeek's official RSS XML (`https://www.nodeseek.com/rss.xml`)
 * without requiring DOMParser (Service Worker safe).
 */
export function parseNodeSeekRssXml(xml: string): RadarFeedPost[] {
  const posts: RadarFeedPost[] = [];
  const seen = new Set<number>();
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m: RegExpExecArray | null;

  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1];
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link') || extractTag(block, 'guid');
    const idMatch = /\/post-(\d+)-\d+/.exec(link);
    if (!idMatch || !title) continue;
    const postId = parseInt(idMatch[1], 10);
    if (!Number.isFinite(postId) || postId <= 0 || seen.has(postId)) continue;
    seen.add(postId);

    const url = link.startsWith('http')
      ? link
      : `https://www.nodeseek.com/post-${postId}-1`;

    const rawCat = extractTag(block, 'category');

    posts.push({
      postId,
      title,
      url,
      category: normalizeCategoryKey(rawCat),
      author: extractTag(block, 'dc:creator') || extractTag(block, 'author') || undefined,
      pubDate: extractTag(block, 'pubDate') || undefined,
    });
  }

  return posts;
}

function matchesExclude(title: string, excludePattern: string): boolean {
  const trimmed = excludePattern.trim();
  if (!trimmed) return false;
  // Support pipe-separated tokens like "已出|已收|收" or regex
  try {
    return new RegExp(trimmed, 'i').test(title);
  } catch {
    const lower = title.toLowerCase();
    return trimmed
      .split('|')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .some((tok) => lower.includes(tok));
  }
}

/**
 * Matches a post (or title string) against active watchlist rules with optional
 * category filter and exclude pattern; returns first matched pattern.
 */
export function matchWatchlistRules(
  postOrTitle: string | { title: string; category?: string },
  rules: readonly KeywordWatchRule[]
): string | null {
  const title = (typeof postOrTitle === 'string' ? postOrTitle : postOrTitle.title || '').trim();
  const postCategory =
    typeof postOrTitle === 'string' ? undefined : postOrTitle.category?.toLowerCase();
  if (!title) return null;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const pat = rule.pattern.trim();
    if (!pat) continue;

    // Category filter check
    const ruleCat = (rule.category || 'all').toLowerCase();
    if (ruleCat !== 'all' && postCategory && postCategory !== ruleCat) {
      continue;
    }

    // Positive pattern check
    let hit = false;
    if (rule.isRegex) {
      try {
        hit = new RegExp(pat, 'i').test(title);
      } catch {
        hit = false;
      }
    } else {
      hit = title.toLowerCase().includes(pat.toLowerCase());
    }
    if (!hit) continue;

    // Exclude pattern check
    if (rule.excludePattern && matchesExclude(title, rule.excludePattern)) {
      continue;
    }

    return pat;
  }
  return null;
}
