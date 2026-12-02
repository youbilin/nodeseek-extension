/* ==========================================================================
   Enhancement 2: Keyword Highlighting + Floating Navigator & "Highlights Only" Filter

   Zero-DOM-mutation highlighting across all 4 upstream themes + Native NodeSeek:
     - Uses native `CSS.highlights` + `Highlight` + `Range` (Chrome 105+) so
       we NEVER split TextNodes or insert `<mark>` elements into Preact VDOM.
     - Marks matching post list rows with `data-ns-ext-hl-row="<color>"`.
     - Provides a sleek floating navigator dock when matches exist:
         * "仅看高亮" toggle to filter feed rows to only highlighted posts
           (CSS-only via `data-ns-ext-hl-hidden="1"`, zero Preact conflict)
         * Prev / Next jump buttons across highlighted feed rows OR in-post
           matched text ranges with pulse focus animation.
   ========================================================================== */

import {
  compileHighlightRules,
  findHighlightMatches,
  HIGHLIGHT_COLOR_IDS,
  type CompiledHighlightRule,
  type HighlightColorId,
  type KeywordHighlightRule,
} from '../../shared/ext-enhancements';

const TITLE_SELECTORS = [
  // apple-ui
  '.ns-post-title',
  '.ns-announce-link',
  '.ns-post-header-title',
  '.ns-sheet-header-title',
  // modern-board
  '.wb-row-title',
  // tg
  '.tg-chat-title',
  '.tg-op-title',
  // claude-code
  '.ns-claude-code-row-title',
  '.ns-claude-code-thread-title',
  '.ns-claude-code-rotate-text',
  // native NodeSeek
  '.post-list-item .post-title a',
  '.nsk-post h1',
].join(',');

const ROW_SELECTOR = [
  '.ns-post-row',
  '.wb-thread-row',
  'article.tg-chat-row',
  '.ns-claude-code-feed-row',
  '.post-list-item',
].join(',');

const CONTENT_SELECTORS = '.ns-prose, .post-content';
const SKIP_ANCESTOR_SELECTOR =
  'pre, code, kbd, script, style, textarea, input, button.ns-ext-block-btn, .ns-ext-blocked-floor-bar, .ns-ext-hl-dock, .ns-ext-note-modal-backdrop';
const MAX_RANGES_PER_SCAN = 800;
const DOCK_CLASS = 'ns-ext-hl-dock';
const PULSE_CLASS = 'ns-ext-hl-pulse';

let onlyHighlightsActive = false;
let currentJumpIdx = -1;
let latestJumpTargets: Array<{ kind: 'row'; el: HTMLElement } | { kind: 'range'; range: Range }> = [];
let pulseTimer: number | null = null;
let lastPulseEl: HTMLElement | null = null;

interface ElementRangeCacheEntry {
  rulesSig: string;
  textSig: string;
  firstHitColor: HighlightColorId | null;
  items: Array<{ color: HighlightColorId; range: Range }>;
}

/** Per-element WeakMap cache to skip redundant TreeWalker + RegExp scans on unchanged floors. */
const elementRangeCache = new WeakMap<Element, ElementRangeCacheEntry>();

function computeElementTextSig(el: Element): string {
  const txt = el.textContent || '';
  const len = txt.length;
  if (len <= 48) return `${len}:${txt}`;
  return `${len}:${txt.slice(0, 24)}|${txt.slice(-24)}`;
}

function areCachedRangesValid(items: ReadonlyArray<{ range: Range }>): boolean {
  for (let i = 0; i < items.length; i++) {
    if (!items[i].range.startContainer.isConnected) return false;
  }
  return true;
}

interface CssHighlightRegistryLike {
  set(name: string, highlight: unknown): void;
  delete(name: string): boolean;
}

function getCssHighlights(): CssHighlightRegistryLike | null {
  const cssObj = (globalThis as { CSS?: { highlights?: CssHighlightRegistryLike } }).CSS;
  const HighlightCtor = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (!cssObj?.highlights || typeof HighlightCtor !== 'function') return null;
  return cssObj.highlights;
}

function createHighlight(ranges: Range[]): unknown {
  const HighlightCtor = (globalThis as unknown as { Highlight: new (...r: Range[]) => unknown }).Highlight;
  return new HighlightCtor(...ranges);
}

function applyOnlyHighlightsRowFilter(matchedRows: Map<HTMLElement, HighlightColorId>): void {
  const allRows = document.querySelectorAll<HTMLElement>(ROW_SELECTOR);
  if (!onlyHighlightsActive || matchedRows.size === 0) {
    allRows.forEach((row) => {
      if (row.hasAttribute('data-ns-ext-hl-hidden')) {
        row.removeAttribute('data-ns-ext-hl-hidden');
      }
    });
    return;
  }
  allRows.forEach((row) => {
    if (matchedRows.has(row)) {
      row.removeAttribute('data-ns-ext-hl-hidden');
    } else if (row.getAttribute('data-ns-ext-hl-hidden') !== '1') {
      row.setAttribute('data-ns-ext-hl-hidden', '1');
    }
  });
}

function isPostReaderOpen(): boolean {
  if (document.querySelector('.ns-sheet-layer.is-open .ns-prose')) return true;
  if (document.querySelector('.ns-claude-code-thread-shell .ns-prose')) return true;
  if (document.querySelector('.tg-chat-scroll .ns-prose')) return true;
  if (document.querySelector('.nsk-post .post-content')) return true;
  return false;
}

function pulseElement(el: HTMLElement | null): void {
  if (!el) return;
  if (pulseTimer !== null) {
    window.clearTimeout(pulseTimer);
    pulseTimer = null;
  }
  if (lastPulseEl) {
    lastPulseEl.classList.remove(PULSE_CLASS);
  }
  el.classList.add(PULSE_CLASS);
  lastPulseEl = el;
  pulseTimer = window.setTimeout(() => {
    el.classList.remove(PULSE_CLASS);
    if (lastPulseEl === el) lastPulseEl = null;
    pulseTimer = null;
  }, 1300);
}

function jumpToMatch(delta: -1 | 1, dockCountEl?: HTMLElement | null): void {
  const total = latestJumpTargets.length;
  if (total === 0) return;

  if (currentJumpIdx < 0 || currentJumpIdx >= total) {
    currentJumpIdx = delta > 0 ? 0 : total - 1;
  } else {
    currentJumpIdx = (currentJumpIdx + delta + total) % total;
  }

  const target = latestJumpTargets[currentJumpIdx];
  if (target.kind === 'row') {
    if (target.el.isConnected) {
      target.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pulseElement(target.el);
    }
  } else {
    const container = target.range.startContainer;
    const hostEl =
      container instanceof HTMLElement ? container : container.parentElement;
    if (hostEl && hostEl.isConnected) {
      hostEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pulseElement(hostEl);
    }
  }

  if (dockCountEl) {
    const modeLabel = target.kind === 'row' ? '帖' : '处';
    dockCountEl.textContent = `✨ ${currentJumpIdx + 1}/${total} ${modeLabel}`;
  }
}

function removeNavigatorDock(): void {
  document.querySelectorAll(`.${DOCK_CLASS}`).forEach((el) => el.remove());
}

function syncNavigatorDock(options: {
  navEnabled: boolean;
  matchedRowCount: number;
  inPostRangeCount: number;
  inPostOpen: boolean;
  onFilterChanged: () => void;
}): void {
  if (!options.navEnabled || !document.body) {
    removeNavigatorDock();
    return;
  }

  const totalTargets = latestJumpTargets.length;
  if (totalTargets === 0 && !onlyHighlightsActive) {
    removeNavigatorDock();
    return;
  }

  let dock = document.querySelector<HTMLDivElement>(`.${DOCK_CLASS}`);
  if (!dock) {
    dock = document.createElement('div');
    dock.className = DOCK_CLASS;

    const countSpan = document.createElement('span');
    countSpan.className = 'ns-ext-hl-dock-count';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ns-ext-hl-dock-btn';
    prevBtn.title = '上一处高亮命中';
    prevBtn.textContent = '↑';
    prevBtn.addEventListener('click', () => {
      jumpToMatch(-1, dock?.querySelector('.ns-ext-hl-dock-count'));
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ns-ext-hl-dock-btn';
    nextBtn.title = '下一处高亮命中';
    nextBtn.textContent = '↓';
    nextBtn.addEventListener('click', () => {
      jumpToMatch(1, dock?.querySelector('.ns-ext-hl-dock-count'));
    });

    const filterBtn = document.createElement('button');
    filterBtn.type = 'button';
    filterBtn.className = 'ns-ext-hl-dock-filter';
    filterBtn.title = '在帖子列表中仅显示命中高亮关键词的帖子';
    filterBtn.addEventListener('click', () => {
      onlyHighlightsActive = !onlyHighlightsActive;
      currentJumpIdx = -1;
      options.onFilterChanged();
    });

    dock.appendChild(countSpan);
    dock.appendChild(prevBtn);
    dock.appendChild(nextBtn);
    dock.appendChild(filterBtn);
    document.body.appendChild(dock);
  }

  const countSpan = dock.querySelector<HTMLElement>('.ns-ext-hl-dock-count');
  const filterBtn = dock.querySelector<HTMLButtonElement>('.ns-ext-hl-dock-filter');
  const navBtns = dock.querySelectorAll<HTMLButtonElement>('.ns-ext-hl-dock-btn');

  if (countSpan) {
    if (options.inPostOpen && options.inPostRangeCount > 0) {
      countSpan.textContent = `✨ 帖内 ${options.inPostRangeCount} 处`;
    } else {
      countSpan.textContent = `✨ 高亮 ${options.matchedRowCount} 帖`;
    }
  }

  navBtns.forEach((b) => {
    b.disabled = totalTargets === 0;
  });

  if (filterBtn) {
    const showFilter = options.matchedRowCount > 0 || onlyHighlightsActive;
    filterBtn.style.display = showFilter ? '' : 'none';
    filterBtn.classList.toggle('is-active', onlyHighlightsActive);
    filterBtn.textContent = onlyHighlightsActive ? '显示全部' : '仅看高亮';
  }
}

export function clearKeywordHighlights(): void {
  onlyHighlightsActive = false;
  currentJumpIdx = -1;
  latestJumpTargets = [];
  const registry = getCssHighlights();
  if (registry) {
    for (const color of HIGHLIGHT_COLOR_IDS) {
      registry.delete(`ns-ext-hl-${color}`);
    }
  }
  document.querySelectorAll<HTMLElement>('[data-ns-ext-hl-row]').forEach((row) => {
    row.removeAttribute('data-ns-ext-hl-row');
  });
  document.querySelectorAll<HTMLElement>('[data-ns-ext-hl-hidden]').forEach((row) => {
    row.removeAttribute('data-ns-ext-hl-hidden');
  });
  removeNavigatorDock();
}

function collectRangesInElement(
  el: Element,
  rules: readonly CompiledHighlightRule[],
  rulesSig: string,
  buckets: Record<HighlightColorId, Range[]>,
  totalCounter: { count: number },
  skipCodeBlocks: boolean,
  outRanges?: Range[]
): HighlightColorId | null {
  if (totalCounter.count >= MAX_RANGES_PER_SCAN) return null;

  const textSig = computeElementTextSig(el);
  const cached = elementRangeCache.get(el);
  if (
    cached &&
    cached.rulesSig === rulesSig &&
    cached.textSig === textSig &&
    areCachedRangesValid(cached.items)
  ) {
    for (const item of cached.items) {
      if (totalCounter.count >= MAX_RANGES_PER_SCAN) break;
      buckets[item.color].push(item.range);
      outRanges?.push(item.range);
      totalCounter.count += 1;
    }
    return cached.firstHitColor;
  }

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (skipCodeBlocks && parent.closest(SKIP_ANCESTOR_SELECTOR)) {
        return NodeFilter.FILTER_REJECT;
      }
      if (parent.closest('[data-ns-ext-blocked-floor="1"]')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let firstHitColor: HighlightColorId | null = null;
  const cachedItems: Array<{ color: HighlightColorId; range: Range }> = [];
  let textNode: Text | null;

  while ((textNode = walker.nextNode() as Text | null) !== null) {
    if (totalCounter.count >= MAX_RANGES_PER_SCAN) break;
    const text = textNode.nodeValue || '';
    const matches = findHighlightMatches(text, rules, 32);
    if (matches.length === 0) continue;

    for (const m of matches) {
      if (totalCounter.count >= MAX_RANGES_PER_SCAN) break;
      if (m.end > text.length) continue;
      if (!firstHitColor) firstHitColor = m.color;
      try {
        const range = document.createRange();
        range.setStart(textNode, m.start);
        range.setEnd(textNode, m.end);
        buckets[m.color].push(range);
        outRanges?.push(range);
        cachedItems.push({ color: m.color, range });
        totalCounter.count += 1;
      } catch {
        // Ignore detached node edge cases
      }
    }
  }

  elementRangeCache.set(el, {
    rulesSig,
    textSig,
    firstHitColor,
    items: cachedItems,
  });

  return firstHitColor;
}

export function applyKeywordHighlights(
  enabled: boolean,
  rules: readonly KeywordHighlightRule[],
  navEnabled = true,
  onFilterChanged?: () => void
): void {
  if (!enabled || rules.length === 0) {
    clearKeywordHighlights();
    return;
  }

  const titleRules = compileHighlightRules(rules, 'title');
  const contentRules = compileHighlightRules(rules, 'content');
  if (titleRules.length === 0 && contentRules.length === 0) {
    clearKeywordHighlights();
    return;
  }

  const titleSig = titleRules.map((r) => `${r.id}:${r.color}:${r.regex.source}:${r.regex.flags}`).join('|');
  const contentSig = contentRules.map((r) => `${r.id}:${r.color}:${r.regex.source}:${r.regex.flags}`).join('|');

  const buckets: Record<HighlightColorId, Range[]> = {
    amber: [],
    sky: [],
    rose: [],
    emerald: [],
    violet: [],
  };
  const totalCounter = { count: 0 };
  const matchedRows = new Map<HTMLElement, HighlightColorId>();
  const inPostRanges: Range[] = [];

  // 1. Scan post titles (feed rows + post header)
  if (titleRules.length > 0) {
    const titleEls = document.querySelectorAll(TITLE_SELECTORS);
    for (const titleEl of titleEls) {
      const hitColor = collectRangesInElement(
        titleEl,
        titleRules,
        titleSig,
        buckets,
        totalCounter,
        false
      );
      if (hitColor) {
        const row = titleEl.closest<HTMLElement>(ROW_SELECTOR);
        if (row && !matchedRows.has(row)) {
          matchedRows.set(row, hitColor);
        }
      }
    }
  }

  // 2. Scan post & reply prose content
  if (contentRules.length > 0) {
    const contentEls = document.querySelectorAll(CONTENT_SELECTORS);
    for (const contentEl of contentEls) {
      if (totalCounter.count >= MAX_RANGES_PER_SCAN) break;
      collectRangesInElement(
        contentEl,
        contentRules,
        contentSig,
        buckets,
        totalCounter,
        true,
        inPostRanges
      );
    }
  }

  // 3. Apply CSS.highlights (zero DOM mutation)
  const registry = getCssHighlights();
  if (registry) {
    for (const color of HIGHLIGHT_COLOR_IDS) {
      const ranges = buckets[color];
      const hlName = `ns-ext-hl-${color}`;
      if (ranges.length > 0) {
        registry.set(hlName, createHighlight(ranges));
      } else {
        registry.delete(hlName);
      }
    }
  }

  // 4. Sync row-level subtle left accent markers & "Highlights Only" filter
  document.querySelectorAll<HTMLElement>('[data-ns-ext-hl-row]').forEach((row) => {
    const nextColor = matchedRows.get(row);
    if (!nextColor) {
      row.removeAttribute('data-ns-ext-hl-row');
    } else if (row.getAttribute('data-ns-ext-hl-row') !== nextColor) {
      row.setAttribute('data-ns-ext-hl-row', nextColor);
    }
  });
  for (const [row, color] of matchedRows.entries()) {
    if (row.getAttribute('data-ns-ext-hl-row') !== color) {
      row.setAttribute('data-ns-ext-hl-row', color);
    }
  }

  applyOnlyHighlightsRowFilter(matchedRows);

  // 5. Update jump targets & floating navigator dock
  const inPostOpen = isPostReaderOpen();
  if (inPostOpen && inPostRanges.length > 0) {
    latestJumpTargets = inPostRanges.map((range) => ({ kind: 'range', range }));
  } else {
    latestJumpTargets = Array.from(matchedRows.keys()).map((el) => ({ kind: 'row', el }));
  }

  syncNavigatorDock({
    navEnabled,
    matchedRowCount: matchedRows.size,
    inPostRangeCount: inPostRanges.length,
    inPostOpen,
    onFilterChanged: () => {
      applyOnlyHighlightsRowFilter(matchedRows);
      onFilterChanged?.();
    },
  });
}
