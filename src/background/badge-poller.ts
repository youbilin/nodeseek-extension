/* ==========================================================================
   Optional Unread Notification Badge Poller (`chrome.alarms`)

   Disabled by default. When opted in via Options, polls NodeSeek's
   `/api/notification/unread-count` at a polite interval (>= 3 minutes) and
   renders the total unread count on the extension action badge.
   ========================================================================== */

import type { ExtSettings } from '../shared/ext-settings';

export const UNREAD_BADGE_ALARM = 'ns-ext-unread-badge';
const UNREAD_API_URL = 'https://www.nodeseek.com/api/notification/unread-count';

async function updateBadgeCount(count: number): Promise<void> {
  if (count <= 0) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const text = count > 99 ? '99+' : String(count);
  await chrome.action.setBadgeBackgroundColor({ color: '#2563EB' });
  await chrome.action.setBadgeTextColor?.({ color: '#FFFFFF' }).catch(() => {});
  await chrome.action.setBadgeText({ text });
}

export async function pollUnreadBadgeNow(): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(UNREAD_API_URL, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      await updateBadgeCount(0);
      return;
    }
    const json = (await res.json()) as {
      success?: boolean;
      unreadCount?: { all?: number; message?: number; atMe?: number; reply?: number };
    };
    const total = Number(json?.unreadCount?.all ?? 0);
    await updateBadgeCount(Number.isFinite(total) ? total : 0);
  } catch {
    // Silent failure when offline, timed out, or unauthenticated
  } finally {
    clearTimeout(timer);
  }
}

export async function syncBadgeAlarm(settings: ExtSettings): Promise<void> {
  await chrome.alarms.clear(UNREAD_BADGE_ALARM);
  if (!settings.badgePollingEnabled) {
    await updateBadgeCount(0);
    return;
  }
  chrome.alarms.create(UNREAD_BADGE_ALARM, {
    periodInMinutes: Math.max(3, settings.badgePollMinutes),
  });
  await pollUnreadBadgeNow();
}
