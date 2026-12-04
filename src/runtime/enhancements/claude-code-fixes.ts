/* ==========================================================================
   Claude Code Theme Fixes (Zero-Diff Upstream)

   1. Adds a native-styled "引用" (Quote) button to every reply floor and OP
      card in Claude Code (`ThreadCanvas`), inserting standard Markdown block
      quote text into `SessionComposer`'s controlled textarea.
   2. Safely renders HTML signatures inside `.ns-claude-code-sig` (which
      upstream currently renders as raw escaped text `{c.signature}`).
   ========================================================================== */

const QUOTE_BTN_CLASS = 'ns-ext-cc-quote-btn';
const SIG_RENDERED_ATTR = 'data-ns-ext-sig-rendered';

const SVG_QUOTE_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"></path><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"></path></svg>`;

function writeToClaudeComposer(quoteMarkdown: string): boolean {
  const ta = document.querySelector<HTMLTextAreaElement>(
    '.ns-claude-code-composer textarea, .ns-claude-code-thread-shell textarea'
  );
  if (!ta) return false;

  const existing = ta.value || '';
  const nextVal = existing.trim()
    ? `${quoteMarkdown}\n${existing}`
    : quoteMarkdown;

  const protoDesc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  if (protoDesc?.set) {
    protoDesc.set.call(ta, nextVal);
  } else {
    ta.value = nextVal;
  }
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  ta.dispatchEvent(new Event('change', { bubbles: true }));

  try {
    ta.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    ta.focus();
    ta.setSelectionRange(nextVal.length, nextVal.length);
  } catch {
    // ignore focus errors
  }
  return true;
}

function buildMarkdownQuote(author: string, floorLabel: string, proseEl: Element | null): string {
  const rawText = (proseEl?.textContent || '')
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
  const snippet = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);

  const header = floorLabel ? `@${author} #${floorLabel}` : `@${author}`;
  if (!snippet) {
    return `> ${header}\n\n`;
  }
  const ellipsis = rawText.length > 120 ? '…' : '';
  return `> ${header}: ${snippet}${ellipsis}\n\n`;
}

function ensureClaudeQuoteButtons(): void {
  // 1. Reply floors
  document
    .querySelectorAll<HTMLElement>('section.ns-claude-code-floor[data-floor]')
    .forEach((floor) => {
      const actions = floor.querySelector<HTMLElement>('.ns-claude-code-floor-actions');
      if (!actions) return;
      if (actions.querySelector(`.${QUOTE_BTN_CLASS}`)) return;
      // Skip if upstream theme already rendered a native "引用" button
      const hasNativeQuote = Array.from(actions.querySelectorAll('button')).some(
        (b) => (b.textContent || '').trim() === '引用'
      );
      if (hasNativeQuote) return;

      const author = (
        floor.querySelector('.ns-claude-code-floor-author .ns-claude-code-author-trigger strong')
          ?.textContent || ''
      ).trim();
      const floorNum = floor.getAttribute('data-floor') || '';
      if (!author) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ns-claude-code-react-btn ${QUOTE_BTN_CLASS}`;
      btn.title = `引用 #${floorNum} ${author} 的发言`;
      btn.innerHTML = `${SVG_QUOTE_ICON}<span>引用</span>`;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const prose = floor.querySelector('.ns-prose');
        writeToClaudeComposer(buildMarkdownQuote(author, floorNum, prose));
      });

      // Place right next to the "回复" button
      const replyBtn = Array.from(actions.querySelectorAll('button')).find(
        (b) => (b.textContent || '').trim() === '回复'
      );
      if (replyBtn) {
        replyBtn.insertAdjacentElement('beforebegin', btn);
      } else {
        actions.appendChild(btn);
      }
    });

  // 2. OP card action bar (find button labeled "回复楼主")
  document.querySelectorAll<HTMLElement>('.ns-claude-code-thread-body').forEach((body) => {
    const replyOpBtn = Array.from(body.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.textContent || '').trim() === '回复楼主'
    );
    if (!replyOpBtn || !replyOpBtn.parentElement) return;
    if (replyOpBtn.parentElement.querySelector(`.${QUOTE_BTN_CLASS}`)) return;
    const hasNativeOpQuote = Array.from(replyOpBtn.parentElement.querySelectorAll('button')).some(
      (b) => (b.textContent || '').trim() === '引用主帖'
    );
    if (hasNativeOpQuote) return;

    const author = (
      body.querySelector('.ns-claude-code-thread-meta .ns-claude-code-author-trigger strong')
        ?.textContent || ''
    ).trim();
    if (!author) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ns-claude-code-react-btn ${QUOTE_BTN_CLASS}`;
    btn.title = `引用楼主 ${author} 的主帖`;
    btn.innerHTML = `${SVG_QUOTE_ICON}<span>引用主帖</span>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const opProse = body.querySelector('.ns-prose');
      writeToClaudeComposer(buildMarkdownQuote(author, '0', opProse));
    });
    replyOpBtn.insertAdjacentElement('beforebegin', btn);
  });
}

/**
 * Safely sanitizes an HTML signature string via DOMParser, stripping dangerous
 * tags (`script`, `iframe`, `object`, `style`) and inline event handlers.
 */
function sanitizeSignatureHtml(rawHtml: string): string {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, form, style, link, meta').forEach((el) =>
    el.remove()
  );

  doc.body.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if ((name === 'href' || name === 'src') && /^javascript:/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    }
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer nofollow');
    }
    if (el.tagName === 'IMG') {
      el.setAttribute('loading', 'lazy');
      el.setAttribute('decoding', 'async');
    }
  });

  return doc.body.innerHTML;
}

function renderClaudeCodeSignatures(): void {
  document.querySelectorAll<HTMLElement>('.ns-claude-code-sig').forEach((sigEl) => {
    if (sigEl.getAttribute(SIG_RENDERED_ATTR) === '1') return;
    // Only convert when upstream rendered raw HTML markup as plain text (no child elements yet)
    const raw = (sigEl.textContent || '').trim();
    if (!raw) return;
    if (sigEl.children.length === 0 && /<\/?[a-z][\s\S]*>/i.test(raw)) {
      const safeHtml = sanitizeSignatureHtml(raw);
      sigEl.innerHTML = safeHtml;
      sigEl.classList.add('ns-prose', 'is-ext-rich-sig');
      sigEl.setAttribute(SIG_RENDERED_ATTR, '1');
    }
  });
}

export function applyClaudeCodeFixes(): void {
  if (!document.getElementById('ns-claude-code-root')) return;
  ensureClaudeQuoteButtons();
  renderClaudeCodeSignatures();
}
