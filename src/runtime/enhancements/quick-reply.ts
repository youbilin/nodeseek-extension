/* ==========================================================================
   Enhancement 7: One-Click Quick Reply Snippets Bar + `/shortcut` Slash Expander

   Attaches a compact snippet bar right above visible reply & DM textareas
   across all 4 upstream themes and native NodeSeek, AND supports keyboard
   slash expansion (type `/fm ` or `/bd` + Tab to expand inline).
   ========================================================================== */

import type { QuickReplySnippet } from '../../shared/ext-enhancements';

const BAR_CLASS = 'ns-ext-qr-bar';
const ATTACHED_ATTR = 'data-ns-ext-qr-id';
let nextTaSeq = 1;
let latestSnippets: readonly QuickReplySnippet[] = [];
let slashEnabled = false;
const boundSlashTextareas = new WeakSet<HTMLTextAreaElement>();

function setTextareaValueControlled(
  ta: HTMLTextAreaElement,
  nextVal: string,
  cursorPos: number
): void {
  const protoDesc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  if (protoDesc?.set) {
    protoDesc.set.call(ta, nextVal);
  } else {
    ta.value = nextVal;
  }

  ta.dispatchEvent(new Event('input', { bubbles: true }));
  ta.dispatchEvent(new Event('change', { bubbles: true }));

  try {
    ta.focus();
    ta.setSelectionRange(cursorPos, cursorPos);
  } catch {
    // ignore focus errors
  }
}

function insertIntoTextarea(ta: HTMLTextAreaElement, snippetText: string): void {
  const start = typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
  const end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
  const before = ta.value.slice(0, start);
  const after = ta.value.slice(end);
  const spacer = before.length > 0 && !before.endsWith('\n') && !before.endsWith(' ') ? ' ' : '';
  const nextVal = `${before}${spacer}${snippetText}${after}`;
  setTextareaValueControlled(ta, nextVal, before.length + spacer.length + snippetText.length);
}

/**
 * Expands trailing `/<shortcut>` token right before the caret when followed by
 * space or Tab (e.g. typing `/fm ` expands into "来当分母，祝楼主好运！").
 */
function tryExpandSlashCommand(ta: HTMLTextAreaElement, triggeredBySpace: boolean): boolean {
  if (!slashEnabled || latestSnippets.length === 0) return false;
  const pos = typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
  if (pos !== ta.selectionEnd) return false;

  const before = ta.value.slice(0, pos);
  const re = triggeredBySpace
    ? /(?:^|[\s\n])\/([a-zA-Z0-9_-]{1,12}) $/
    : /(?:^|[\s\n])\/([a-zA-Z0-9_-]{1,12})$/;
  const m = re.exec(before);
  if (!m) return false;

  const code = m[1].toLowerCase();
  const hit = latestSnippets.find((s) => s.shortcut && s.shortcut.toLowerCase() === code);
  if (!hit) return false;

  const tokenLen = m[1].length + 1 + (triggeredBySpace ? 1 : 0); // "/" + code + optional trailing space
  const replaceStart = pos - tokenLen;
  const nextVal = ta.value.slice(0, replaceStart) + hit.content + ta.value.slice(pos);
  setTextareaValueControlled(ta, nextVal, replaceStart + hit.content.length);
  return true;
}

function ensureSlashListener(ta: HTMLTextAreaElement): void {
  if (boundSlashTextareas.has(ta)) return;
  boundSlashTextareas.add(ta);

  ta.addEventListener('input', () => {
    tryExpandSlashCommand(ta, true);
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (tryExpandSlashCommand(ta, false)) {
        e.preventDefault();
      }
    }
  });
}

function isEligibleReplyTextarea(ta: HTMLTextAreaElement): boolean {
  if (ta.disabled || ta.readOnly) return false;
  if (ta.offsetParent === null) return false;
  if (ta.closest('.ns-ext-note-modal-backdrop')) return false;
  const rect = ta.getBoundingClientRect();
  return rect.width >= 160 && rect.height >= 28;
}

export function clearQuickReplyBars(): void {
  slashEnabled = false;
  latestSnippets = [];
  document.querySelectorAll(`.${BAR_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll<HTMLElement>(`[${ATTACHED_ATTR}]`).forEach((el) => {
    el.removeAttribute(ATTACHED_ATTR);
  });
}

export function applyQuickReplyBars(
  enabled: boolean,
  snippets: readonly QuickReplySnippet[]
): void {
  if (!enabled || snippets.length === 0) {
    clearQuickReplyBars();
    return;
  }

  slashEnabled = true;
  latestSnippets = snippets;

  const sig = snippets.map((s) => `${s.id}:${s.label}:${s.shortcut || ''}:${s.content}`).join('|');
  const activeIds = new Set<string>();

  document.querySelectorAll<HTMLTextAreaElement>('textarea').forEach((ta) => {
    if (!isEligibleReplyTextarea(ta)) return;
    const parent = ta.parentElement;
    if (!parent) return;

    ensureSlashListener(ta);

    let qrId = ta.getAttribute(ATTACHED_ATTR);
    if (!qrId) {
      qrId = `ta_${nextTaSeq++}`;
      ta.setAttribute(ATTACHED_ATTR, qrId);
    }
    activeIds.add(qrId);

    const existing = parent.querySelector<HTMLDivElement>(
      `:scope > .${BAR_CLASS}[data-ns-ext-qr-for="${qrId}"]`
    );
    if (existing && existing.dataset.nsExtQrSig === sig) {
      return;
    }
    existing?.remove();

    const bar = document.createElement('div');
    bar.className = BAR_CLASS;
    bar.dataset.nsExtQrFor = qrId;
    bar.dataset.nsExtQrSig = sig;

    const tag = document.createElement('span');
    tag.className = 'ns-ext-qr-label';
    tag.textContent = '快捷:';
    bar.appendChild(tag);

    for (const s of snippets.slice(0, 10)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ns-ext-qr-chip';
      chip.textContent = s.shortcut ? `${s.label} /${s.shortcut}` : s.label;
      chip.title = s.shortcut
        ? `${s.content}（也可输入 /${s.shortcut} 加空格或 Tab 展开）`
        : s.content;
      chip.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      chip.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        insertIntoTextarea(ta, s.content);
      });
      bar.appendChild(chip);
    }

    ta.insertAdjacentElement('beforebegin', bar);
  });

  document.querySelectorAll<HTMLElement>(`.${BAR_CLASS}`).forEach((bar) => {
    const targetId = bar.dataset.nsExtQrFor || '';
    if (!activeIds.has(targetId)) {
      bar.remove();
    }
  });
}
