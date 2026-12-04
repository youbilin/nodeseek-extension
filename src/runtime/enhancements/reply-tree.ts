/* ==========================================================================
   Native NodeSeek Cross-Page Reply Tree Enhancement (Scheme A + Conservative)

   Reuses upstream `@ns-shared/utils/reply-tree` directly so native mode and
   all 4 themes share identical conservative reply parsing & tree indexing:
     1. Zero extra network requests by default — builds local tree from the
        current `/post-<id>-<page>` DOM.
     2. CSS-order Tree View toggle (`时间线 | 回复树`) on `.comments` without
        moving or destroying native NodeSeek DOM nodes.
     3. Scheme A lazy cross-page parent loader: when a reply references an
        unloaded parent `#N` on page P, clicking loads ONLY `/post-<id>-<P>`
        (LRU capped at 12 pages, rate-limit safe) and shows an inline preview.
   ========================================================================== */

import {
  buildReplyTree,
  collectBranchDescendants,
  extractCommentSnippet,
  flattenReplyTree,
  type ReplyTreeIndex,
  type ReplyTreeInputComment,
  type ReplyViewMode,
} from '@ns-shared/utils/reply-tree';

const HIDE_TREE_ROOT_ATTR = 'data-ns-ext-hide-reply-tree';
const BAR_CLASS = 'ns-ext-rt-bar';
const PARENT_WRAP_CLASS = 'ns-ext-rt-parent-wrap';
const BRANCH_WRAP_CLASS = 'ns-ext-rt-branch-wrap';
const TREE_LIST_ATTR = 'data-ns-ext-rt-list';
const TREE_DEPTH_ATTR = 'data-ns-ext-rt-depth';
const PULSE_CLASS = 'ns-ext-hl-pulse';

interface NativeFloorInfo {
  el: HTMLElement;
  floorIndex: number;
  commentId: number;
  posterName: string;
  html: string;
  snippet: string;
}

interface RemoteFloorSnippet {
  floorIndex: number;
  posterName: string;
  timeText: string;
  snippet: string;
}

const MAX_CACHED_REMOTE_PAGES = 12;
const remotePageCache = new Map<string, Map<number, RemoteFloorSnippet>>();
let remoteRateLimitUntil = 0;

let activeViewMode: ReplyViewMode = 'timeline';
let lastRouteKey = '';
let lastFloorSig = '';
let cachedTree: ReplyTreeIndex | null = null;
let cachedFloors = new Map<number, NativeFloorInfo>();

function parsePostRoute(): { postId: number; page: number } | null {
  const m = /^\/post-(\d+)-(\d+)/.exec(location.pathname);
  if (!m) return null;
  const postId = parseInt(m[1], 10);
  const page = parseInt(m[2], 10);
  if (!Number.isFinite(postId) || postId <= 0) return null;
  return { postId, page: Number.isFinite(page) && page > 0 ? page : 1 };
}

function getCommentsPerPage(): number {
  try {
    const cfg = (window as Window & { __config__?: { commmentPerPage?: number } }).__config__;
    const n = Number(cfg?.commmentPerPage);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  } catch {
    // ignore
  }
  return 10;
}

function extractNativeFloors(): { container: HTMLElement | null; floors: NativeFloorInfo[] } {
  const items = Array.from(document.querySelectorAll<HTMLElement>('.comments > .content-item, ul.comments > li.content-item'));
  if (items.length === 0) return { container: null, floors: [] };
  const container = items[0].parentElement;
  const floors: NativeFloorInfo[] = [];

  for (const el of items) {
    const floorIndex = parseInt(el.getAttribute('id') || '0', 10);
    if (!Number.isFinite(floorIndex) || floorIndex <= 0) continue;
    const cid = parseInt(el.getAttribute('data-comment-id') || String(floorIndex), 10) || floorIndex;
    const posterName = (
      el.querySelector('.author-info a.author-name, .author-name')?.textContent || ''
    ).trim();
    const article = el.querySelector<HTMLElement>('article.post-content');
    const html = article?.innerHTML || '';
    floors.push({
      el,
      floorIndex,
      commentId: cid,
      posterName: posterName || `用户#${floorIndex}`,
      html,
      snippet: extractCommentSnippet(undefined, html, 96),
    });
  }

  return { container, floors };
}

async function fetchRemotePageFloors(
  postId: number,
  page: number
): Promise<Map<number, RemoteFloorSnippet> | null> {
  const key = `${postId}:${page}`;
  const hit = remotePageCache.get(key);
  if (hit) {
    // Refresh LRU order
    remotePageCache.delete(key);
    remotePageCache.set(key, hit);
    return hit;
  }
  if (Date.now() < remoteRateLimitUntil) {
    return null;
  }

  try {
    const res = await fetch(`/post-${postId}-${page}`, {
      credentials: 'same-origin',
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    if (res.status === 429 || res.status === 403 || res.status === 503) {
      remoteRateLimitUntil = Date.now() + 20_000;
      return null;
    }
    if (!res.ok) return null;
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const map = new Map<number, RemoteFloorSnippet>();
    doc.querySelectorAll<HTMLElement>('.content-item[id]').forEach((item) => {
      const fl = parseInt(item.getAttribute('id') || '-1', 10);
      if (!Number.isFinite(fl) || fl < 0) return;
      const name = (
        item.querySelector('.author-info a.author-name, .author-name')?.textContent || ''
      ).trim();
      const timeText = (item.querySelector('time')?.textContent || '').trim();
      const bodyHtml = item.querySelector('article.post-content')?.innerHTML || '';
      map.set(fl, {
        floorIndex: fl,
        posterName: name || `用户#${fl}`,
        timeText,
        snippet: extractCommentSnippet(undefined, bodyHtml, 240),
      });
    });

    if (remotePageCache.size >= MAX_CACHED_REMOTE_PAGES) {
      const oldest = remotePageCache.keys().next().value;
      if (oldest !== undefined) remotePageCache.delete(oldest);
    }
    remotePageCache.set(key, map);
    return map;
  } catch {
    return null;
  }
}

function scrollAndPulseFloor(floor: number): void {
  const target = cachedFloors.get(floor)?.el || document.getElementById(String(floor));
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.add(PULSE_CLASS);
  window.setTimeout(() => target.classList.remove(PULSE_CLASS), 1800);
}

function applyNativeTreeLayout(container: HTMLElement, tree: ReplyTreeIndex): void {
  if (activeViewMode !== 'tree') {
    container.removeAttribute(TREE_LIST_ATTR);
    for (const info of cachedFloors.values()) {
      info.el.style.order = '';
      info.el.removeAttribute(TREE_DEPTH_ATTR);
    }
    return;
  }

  container.setAttribute(TREE_LIST_ATTR, '1');
  // In native mode show all loaded items on the current page ordered by reply tree DFS
  const rows = flattenReplyTree(tree, {
    maxVisibleSiblings: 99,
    collapseAtDepth: 99,
  });

  let orderIdx = 1;
  for (const row of rows) {
    if (row.kind !== 'comment') continue;
    const info = cachedFloors.get(row.floorIndex);
    if (!info) continue;
    info.el.style.order = String(orderIdx++);
    if (row.node.visualDepth > 0) {
      info.el.setAttribute(TREE_DEPTH_ATTR, String(row.node.visualDepth));
    } else {
      info.el.removeAttribute(TREE_DEPTH_ATTR);
    }
  }
}

function ensureNativeTreeBar(container: HTMLElement, tree: ReplyTreeIndex): void {
  let bar = document.querySelector<HTMLDivElement>(`.${BAR_CLASS}`);
  if (!bar) {
    bar = document.createElement('div');
    bar.className = BAR_CLASS;
    container.insertAdjacentElement('beforebegin', bar);
  }

  const sig = `${activeViewMode}:${tree.linkedCount}:${tree.crossPageMissingCount}:${cachedFloors.size}`;
  if (bar.dataset.nsExtRtSig === sig) return;
  bar.dataset.nsExtRtSig = sig;
  bar.innerHTML = '';

  const label = document.createElement('span');
  label.className = 'ns-ext-rt-bar-label';
  label.textContent =
    tree.crossPageMissingCount > 0
      ? `本页 ${cachedFloors.size} 层 · ${tree.linkedCount} 条关联回复（含 ${tree.crossPageMissingCount} 条跨页引用）`
      : `本页 ${cachedFloors.size} 层 · ${tree.linkedCount} 条关联回复`;

  const toggle = document.createElement('div');
  toggle.className = 'ns-ext-rt-toggle';

  const mkBtn = (mode: ReplyViewMode, text: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ns-ext-rt-toggle-btn${activeViewMode === mode ? ' is-active' : ''}`;
    b.textContent = text;
    b.addEventListener('click', () => {
      if (activeViewMode === mode) return;
      activeViewMode = mode;
      if (cachedTree) {
        applyNativeTreeLayout(container, cachedTree);
        ensureNativeTreeBar(container, cachedTree);
      }
    });
    return b;
  };

  toggle.appendChild(mkBtn('timeline', '时间线'));
  toggle.appendChild(mkBtn('tree', tree.linkedCount > 0 ? `回复树 (${tree.linkedCount})` : '回复树'));

  bar.appendChild(label);
  bar.appendChild(toggle);
}

function decorateNativeFloors(postId: number, tree: ReplyTreeIndex): void {
  for (const info of cachedFloors.values()) {
    const node = tree.nodes.get(info.floorIndex);
    const article = info.el.querySelector<HTMLElement>('article.post-content');
    if (!node || !article) continue;

    // 1. Parent context bar (local jump/preview OR Scheme A cross-page lazy load)
    let parentWrap = info.el.querySelector<HTMLDivElement>(`.${PARENT_WRAP_CLASS}`);
    if (node.parentFloor !== null && node.parentFloor >= 1) {
      const targetFloor = node.parentFloor;
      const localParent = cachedFloors.get(targetFloor);
      const wantSig = `${targetFloor}:${localParent ? 'local' : `p${node.missingParentPage || 1}`}`;
      if (!parentWrap) {
        parentWrap = document.createElement('div');
        parentWrap.className = PARENT_WRAP_CLASS;
        article.insertAdjacentElement('beforebegin', parentWrap);
      }
      if (parentWrap.dataset.nsExtRtParentSig !== wantSig) {
        parentWrap.dataset.nsExtRtParentSig = wantSig;
        parentWrap.innerHTML = '';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ns-ext-rt-parent-btn${localParent ? '' : ' is-missing'}`;

        if (localParent) {
          btn.textContent = `↳ 回复 #${targetFloor} ${localParent.posterName}：${localParent.snippet}`;
          btn.title = `点击跳转到 #${targetFloor}`;
          btn.addEventListener('click', () => scrollAndPulseFloor(targetFloor));
          parentWrap.appendChild(btn);
        } else {
          const estPage = node.missingParentPage || 1;
          const authorPart = node.parentAuthorHint ? ` @${node.parentAuthorHint}` : '';
          btn.textContent = `↳ 回复 #${targetFloor}${authorPart}（位于第 ${estPage} 页 · 点击加载上下文预览）`;
          const previewBox = document.createElement('div');
          previewBox.className = 'ns-ext-rt-preview-box';
          previewBox.hidden = true;

          btn.addEventListener('click', () => {
            if (!previewBox.hidden) {
              previewBox.hidden = true;
              return;
            }
            if (previewBox.dataset.loaded === '1') {
              previewBox.hidden = false;
              return;
            }
            btn.disabled = true;
            btn.textContent = `正在按需加载第 ${estPage} 页 #${targetFloor}…`;
            void (async () => {
              let found: RemoteFloorSnippet | undefined;
              let resolvedPage = estPage;
              const pageMap = await fetchRemotePageFloors(postId, estPage);
              found = pageMap?.get(targetFloor);
              if (!found && estPage > 1) {
                const prevMap = await fetchRemotePageFloors(postId, estPage - 1);
                if (prevMap?.has(targetFloor)) {
                  found = prevMap.get(targetFloor);
                  resolvedPage = estPage - 1;
                }
              }
              btn.disabled = false;
              if (found) {
                btn.textContent = `↳ 回复 #${targetFloor} ${found.posterName}（第 ${resolvedPage} 页 · 点击收起/展开）`;
                previewBox.innerHTML = '';
                const head = document.createElement('div');
                head.className = 'ns-ext-rt-preview-head';
                const strong = document.createElement('strong');
                strong.textContent = `#${found.floorIndex} · ${found.posterName}${found.timeText ? ` · ${found.timeText}` : ''}`;
                const link = document.createElement('a');
                link.href = `/post-${postId}-${resolvedPage}#${targetFloor}`;
                link.className = 'ns-ext-rt-preview-link';
                link.textContent = `前往第 ${resolvedPage} 页 ↗`;
                head.appendChild(strong);
                head.appendChild(link);
                const body = document.createElement('div');
                body.textContent = found.snippet;
                previewBox.appendChild(head);
                previewBox.appendChild(body);
                previewBox.dataset.loaded = '1';
                previewBox.hidden = false;
              } else {
                btn.textContent = `↳ 回复 #${targetFloor}${authorPart}（未能加载该楼层，点击前往第 ${estPage} 页）`;
                btn.onclick = () => {
                  location.href = `/post-${postId}-${estPage}#${targetFloor}`;
                };
              }
            })();
          });

          parentWrap.appendChild(btn);
          parentWrap.appendChild(previewBox);
        }
      }
    } else {
      parentWrap?.remove();
    }

    // 2. Inline branch reply pill (when other loaded floors on this page reply to this floor)
    let branchWrap = info.el.querySelector<HTMLDivElement>(`.${BRANCH_WRAP_CLASS}`);
    if (node.descendantCount > 0) {
      const bSig = `${node.floorIndex}:${node.descendantCount}`;
      if (!branchWrap) {
        branchWrap = document.createElement('div');
        branchWrap.className = BRANCH_WRAP_CLASS;
        article.insertAdjacentElement('afterend', branchWrap);
      }
      if (branchWrap.dataset.nsExtRtBranchSig !== bSig) {
        branchWrap.dataset.nsExtRtBranchSig = bSig;
        branchWrap.innerHTML = '';
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'ns-ext-rt-branch-pill';
        pill.textContent = `💬 本页 ${node.descendantCount} 条回复 ▾`;

        const listEl = document.createElement('div');
        listEl.className = 'ns-ext-rt-branch-list';
        listEl.hidden = true;

        pill.addEventListener('click', () => {
          const opening = listEl.hidden;
          listEl.hidden = !opening;
          pill.textContent = `💬 本页 ${node.descendantCount} 条回复 ${opening ? '▴' : '▾'}`;
          if (opening && listEl.childElementCount === 0 && cachedTree) {
            const desc = collectBranchDescendants(cachedTree, node.floorIndex, 30);
            for (const item of desc) {
              const childInfo = cachedFloors.get(item.floorIndex);
              if (!childInfo) continue;
              const rowBtn = document.createElement('button');
              rowBtn.type = 'button';
              rowBtn.className = 'ns-ext-rt-branch-item';
              rowBtn.dataset.rtRel = String(item.relativeDepth);
              rowBtn.textContent = `#${childInfo.floorIndex} ${childInfo.posterName}: ${childInfo.snippet}`;
              rowBtn.addEventListener('click', () => scrollAndPulseFloor(childInfo.floorIndex));
              listEl.appendChild(rowBtn);
            }
          }
        });

        branchWrap.appendChild(pill);
        branchWrap.appendChild(listEl);
      }
    } else {
      branchWrap?.remove();
    }
  }
}

export function clearReplyTreeEnhancement(): void {
  document.querySelectorAll(`.${BAR_CLASS}, .${PARENT_WRAP_CLASS}, .${BRANCH_WRAP_CLASS}`).forEach((el) =>
    el.remove()
  );
  document.querySelectorAll<HTMLElement>(`[${TREE_LIST_ATTR}]`).forEach((el) =>
    el.removeAttribute(TREE_LIST_ATTR)
  );
  document.querySelectorAll<HTMLElement>(`[${TREE_DEPTH_ATTR}]`).forEach((el) => {
    el.removeAttribute(TREE_DEPTH_ATTR);
    el.style.order = '';
  });
  for (const info of cachedFloors.values()) {
    info.el.style.order = '';
    info.el.removeAttribute(TREE_DEPTH_ATTR);
  }
  lastFloorSig = '';
  cachedTree = null;
}

export function applyReplyTreeEnhancement(enabled: boolean): void {
  if (!enabled) {
    document.documentElement?.setAttribute(HIDE_TREE_ROOT_ATTR, '1');
    clearReplyTreeEnhancement();
    return;
  }
  document.documentElement?.removeAttribute(HIDE_TREE_ROOT_ATTR);

  // Full theme bundles render their own Preact ReplyTreeUi natively
  if ((window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) return;

  const route = parsePostRoute();
  if (!route) return;

  const routeKey = `${route.postId}:${route.page}`;
  if (routeKey !== lastRouteKey) {
    lastRouteKey = routeKey;
    activeViewMode = 'timeline';
    lastFloorSig = '';
  }

  const { container, floors } = extractNativeFloors();
  if (!container || floors.length === 0) return;

  const floorSig = `${routeKey}:${floors.map((f) => f.floorIndex).join(',')}`;
  if (floorSig !== lastFloorSig) {
    lastFloorSig = floorSig;
    cachedFloors = new Map(floors.map((f) => [f.floorIndex, f]));
    const inputs: ReplyTreeInputComment[] = floors.map((f) => ({
      commentId: f.commentId,
      floorIndex: f.floorIndex,
      posterName: f.posterName,
      html: f.html,
    }));
    cachedTree = buildReplyTree(inputs, {
      postId: route.postId,
      commentsPerPage: getCommentsPerPage(),
    });
  }

  if (!cachedTree) return;
  if (floors.length > 1) {
    ensureNativeTreeBar(container, cachedTree);
  }
  decorateNativeFloors(route.postId, cachedTree);
  applyNativeTreeLayout(container, cachedTree);
}
