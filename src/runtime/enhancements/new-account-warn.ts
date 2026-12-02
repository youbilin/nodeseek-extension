/* ==========================================================================
   Enhancement 6: New Account / Low-Age Trade Safety Warning Badge

   Reuses the shared `user-meta-cache.ts` registration days cache.
   When a user's account age is below `thresholdDays` (default 30 days),
   attaches a gentle warning badge (`⚠ 新号 · 12天`) in:
     - User profile views (`SpaceSheet` & `claude-code` Side Peek)
     - Opened post OP author line & DM conversation header
     - Reply floors whose author UID is already cached (zero extra burst load)
   ========================================================================== */

import { fetchJoinMeta, peekJoinMeta } from './user-meta-cache';

const WARN_BADGE_CLASS = 'ns-ext-new-acc-warn';

function parseUidFromStr(str: string | null | undefined): number | null {
  if (!str) return null;
  const m = /\/(?:space|avatar)\/(\d+)/.exec(str);
  if (!m) return null;
  const uid = parseInt(m[1], 10);
  return Number.isFinite(uid) && uid > 0 ? uid : null;
}

interface WarnTarget {
  anchorEl: HTMLElement;
  uid: number;
  allowFetch: boolean;
}

function collectWarnTargets(): WarnTarget[] {
  const targets: WarnTarget[] = [];
  const seen = new Set<HTMLElement>();

  const push = (anchorEl: HTMLElement | null, uid: number | null, allowFetch: boolean) => {
    if (!anchorEl || !uid || seen.has(anchorEl)) return;
    seen.add(anchorEl);
    targets.push({ anchorEl, uid, allowFetch });
  };

  // 1. SpaceSheet (apple-ui / modern-board / tg)
  document.querySelectorAll<HTMLElement>('section[aria-label="用户主页"]').forEach((sheet) => {
    const uid = parseUidFromStr(
      sheet.querySelector<HTMLAnchorElement>('a[href^="/space/"]')?.getAttribute('href')
    );
    const nameSpan = sheet.querySelector<HTMLElement>('.ns-sheet-scroll .ns-space-avatar + div > span');
    push(nameSpan, uid, true);
  });

  // 2. Active post OP author (all themes) & DM thread header
  document.querySelectorAll<HTMLElement>('.ns-dm-thread .ns-author-line strong').forEach((el) => {
    const src = el.closest('.ns-author-line')?.querySelector<HTMLImageElement>('img')?.getAttribute('src');
    push(el, parseUidFromStr(src), true);
  });

  document.querySelectorAll<HTMLElement>('.tg-hdr-title').forEach((el) => {
    const sub = el.parentElement?.querySelector('.tg-hdr-sub')?.textContent || '';
    const m = /UID\s*(\d+)/i.exec(sub);
    push(el, m ? parseInt(m[1], 10) : null, true);
  });

  // 3. Post floors (use cached metadata + fetch OP floor only to respect rate limits)
  document.querySelectorAll<HTMLElement>('.ns-comment-item[data-floor]').forEach((floor) => {
    const nameEl = floor.querySelector<HTMLElement>('.ns-author-name');
    const src = floor.querySelector<HTMLImageElement>('img.ns-avatar')?.getAttribute('src');
    const isOp = floor.getAttribute('data-floor') === '0';
    push(nameEl, parseUidFromStr(src), isOp);
  });

  document.querySelectorAll<HTMLElement>('.ns-claude-code-thread-meta .ns-claude-code-author-trigger').forEach((btn) => {
    const src = btn.querySelector<HTMLImageElement>('img')?.getAttribute('src');
    push(btn, parseUidFromStr(src), true);
  });

  document.querySelectorAll<HTMLElement>('.tg-op-author-bar .tg-peer-name').forEach((el) => {
    const src = el.closest('.tg-op-author-bar')?.querySelector<HTMLImageElement>('img')?.getAttribute('src');
    push(el, parseUidFromStr(src), true);
  });

  return targets;
}

export function clearNewAccountWarnings(): void {
  document.querySelectorAll(`.${WARN_BADGE_CLASS}`).forEach((el) => el.remove());
}

export function applyNewAccountWarnings(
  enabled: boolean,
  thresholdDays: number,
  onAsyncData: () => void
): void {
  if (!enabled) {
    clearNewAccountWarnings();
    return;
  }

  const targets = collectWarnTargets();
  for (const { anchorEl, uid, allowFetch } of targets) {
    const cached = peekJoinMeta(uid);
    const parent = anchorEl.parentElement;
    if (!parent) continue;

    if (!cached) {
      if (allowFetch) {
        void fetchJoinMeta(uid).then((meta) => {
          if (meta && meta.days < thresholdDays) onAsyncData();
        });
      }
      continue;
    }

    const existing = parent.querySelector<HTMLElement>(
      `:scope > .${WARN_BADGE_CLASS}[data-ns-ext-warn-uid="${uid}"]`
    );

    if (cached.days >= thresholdDays) {
      existing?.remove();
      continue;
    }

    const label = `⚠ 新号 ${cached.days}天`;
    const tooltip = cached.dateStr
      ? `交易提醒：该账号注册于 ${cached.dateStr}（仅 ${cached.days} 天，低于 ${thresholdDays} 天预警线），交易请核验信誉`
      : `交易提醒：该账号注册仅 ${cached.days} 天（低于 ${thresholdDays} 天预警线），交易请谨慎`;

    if (existing) {
      if (existing.textContent !== label) existing.textContent = label;
      if (existing.title !== tooltip) existing.title = tooltip;
      continue;
    }

    const badge = document.createElement('span');
    badge.className = WARN_BADGE_CLASS;
    badge.dataset.nsExtWarnUid = String(uid);
    badge.textContent = label;
    badge.title = tooltip;
    anchorEl.insertAdjacentElement('afterend', badge);
  }
}
