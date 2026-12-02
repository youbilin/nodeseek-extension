/* ==========================================================================
   Enhancement 5: Local User Notes & Trade Reputation Badges

   UX Improvements:
     - Places both the note badge AND the "Add Note" pencil button at the END
       of the author metadata row (after username, OP tag, Lv, join days,
       roles, and timestamp) so it never interrupts reading username + badges.
     - Full coverage across all 4 themes (including Claude Code ThreadCanvas,
       InspectorPane Side Peek, and FeedStage) plus Native NodeSeek.
   ========================================================================== */

import {
  findUserNote,
  USER_NOTE_TONE_LIST,
  type DmPeerIdentity,
  type UserNoteEntry,
  type UserNoteTone,
} from '../../shared/ext-enhancements';

const NOTE_TAG_CLASS = 'ns-ext-user-note-tag';
const NOTE_ADD_CLASS = 'ns-ext-user-note-add';
const NOTE_MODAL_CLASS = 'ns-ext-note-modal-backdrop';

const QUICK_PRESETS: ReadonlyArray<{ text: string; tone: UserNoteTone }> = [
  { text: '靠谱出鸡', tone: 'good' },
  { text: '历史交易', tone: 'good' },
  { text: '技术大佬', tone: 'info' },
  { text: '谨慎交易', tone: 'warn' },
  { text: '警惕风险', tone: 'danger' },
];

const SVG_NOTE_ICON = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>`;

interface AuthorSlot {
  /** Container whose END (`appendChild`) will hold the note tag or add-note button. */
  containerEl: HTMLElement;
  peer: DmPeerIdentity;
  showAddButton: boolean;
}

function parseUidFromUrl(str: string | null | undefined): number | undefined {
  if (!str) return undefined;
  const m = /\/(?:space|avatar)\/(\d+)/.exec(str);
  if (!m) return undefined;
  const uid = parseInt(m[1], 10);
  return Number.isFinite(uid) && uid > 0 ? uid : undefined;
}

function collectAuthorSlots(): AuthorSlot[] {
  const out: AuthorSlot[] = [];
  const seenContainers = new Set<HTMLElement>();

  const pushSlot = (
    containerEl: HTMLElement | null,
    name: string,
    uid: number | undefined,
    showAddButton: boolean
  ) => {
    const clean = name.trim();
    if (!containerEl || !clean || seenContainers.has(containerEl)) return;
    seenContainers.add(containerEl);
    out.push({ containerEl, peer: { uid, name: clean }, showAddButton });
  };

  // 1. SpaceSheet (apple-ui / modern-board / tg) profile name row -> append at end
  document.querySelectorAll<HTMLElement>('section[aria-label="用户主页"]').forEach((sheet) => {
    const spaceHref = sheet
      .querySelector<HTMLAnchorElement>('a[href^="/space/"]')
      ?.getAttribute('href');
    const uid = parseUidFromUrl(spaceHref);
    const nameRow = sheet.querySelector<HTMLElement>('.ns-sheet-scroll .ns-space-avatar + div');
    const nameSpan = nameRow?.querySelector<HTMLElement>('span');
    if (nameRow && nameSpan) {
      pushSlot(nameRow, nameSpan.textContent || '', uid, true);
    }
  });

  // 2. Claude Code Side Peek InspectorPane profile header -> append at end of name row
  document.querySelectorAll<HTMLElement>('.ns-claude-code-inspector, aside').forEach((aside) => {
    const link = aside.querySelector<HTMLAnchorElement>('a[href^="/space/"]');
    const uid = parseUidFromUrl(link?.getAttribute('href'));
    if (!uid) return;
    const nameStrong = aside.querySelector<HTMLElement>(
      'img.ns-claude-code-avatar.is-lg + div strong'
    );
    const nameRow = nameStrong?.parentElement;
    if (nameRow && nameStrong) {
      pushSlot(nameRow, nameStrong.textContent || '', uid, true);
    }
  });

  // 3. apple-ui / modern-board post reply floors & OP author line -> append at END of author line
  document.querySelectorAll<HTMLElement>('.ns-comment-item .ns-author-line').forEach((line) => {
    const nameEl = line.querySelector<HTMLElement>('.ns-author-name');
    const imgSrc = line.querySelector<HTMLImageElement>('img.ns-avatar')?.getAttribute('src');
    if (nameEl) pushSlot(line, nameEl.textContent || '', parseUidFromUrl(imgSrc), true);
  });

  // OP header in PostSheet (where .ns-author-name sits inside a flex sub-row)
  document.querySelectorAll<HTMLElement>('.ns-author-name').forEach((nameEl) => {
    if (nameEl.closest('.ns-comment-item')) return;
    const row = nameEl.parentElement;
    const line = nameEl.closest('.ns-author-line');
    const imgSrc = line?.querySelector<HTMLImageElement>('img.ns-avatar')?.getAttribute('src');
    if (row) pushSlot(row, nameEl.textContent || '', parseUidFromUrl(imgSrc), true);
  });

  // 4. apple-ui / modern-board feed author wrap -> append at END of author wrap
  document.querySelectorAll<HTMLElement>('.ns-post-author-wrap').forEach((wrap) => {
    const nameEl = wrap.querySelector<HTMLElement>('.ns-post-author');
    const row = wrap.closest<HTMLElement>('[data-author-uid], .ns-post-row');
    const dataUid = Number(row?.dataset.authorUid);
    const imgSrc = row?.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    const uid = Number.isFinite(dataUid) && dataUid > 0 ? dataUid : parseUidFromUrl(imgSrc);
    if (nameEl) pushSlot(wrap, nameEl.textContent || '', uid, false);
  });

  document.querySelectorAll<HTMLElement>('.wb-author-name').forEach((el) => {
    const row = el.closest<HTMLElement>('.wb-thread-row');
    const imgSrc = row?.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    pushSlot(el.parentElement, el.textContent || '', parseUidFromUrl(imgSrc), false);
  });

  // 5. tg reply bubbles & OP author -> append at END of `.tg-bubble-sender` / `.tg-op-author-line`
  document.querySelectorAll<HTMLElement>('.tg-bubble-sender, .tg-op-author-line').forEach((bar) => {
    const nameEl = bar.querySelector<HTMLElement>('.tg-peer-name');
    const row = bar.closest<HTMLElement>('.tg-msg-row, .tg-op-author-bar');
    const imgSrc = row?.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    if (nameEl) pushSlot(bar, nameEl.textContent || '', parseUidFromUrl(imgSrc), true);
  });

  // 6. Claude Code: reply floors (`.ns-claude-code-floor-author`), OP meta (`.ns-claude-code-thread-meta`), and feed rows
  document.querySelectorAll<HTMLElement>('.ns-claude-code-floor-author').forEach((bar) => {
    const trigger = bar.querySelector<HTMLElement>('.ns-claude-code-author-trigger');
    const strong = trigger?.querySelector<HTMLElement>('strong');
    const imgSrc = trigger?.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    if (strong) pushSlot(bar, strong.textContent || '', parseUidFromUrl(imgSrc), true);
  });

  document.querySelectorAll<HTMLElement>('.ns-claude-code-thread-meta').forEach((meta) => {
    const trigger = meta.querySelector<HTMLElement>('.ns-claude-code-author-trigger');
    const strong = trigger?.querySelector<HTMLElement>('strong');
    const imgSrc = trigger?.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    if (strong) pushSlot(meta, strong.textContent || '', parseUidFromUrl(imgSrc), true);
  });

  document.querySelectorAll<HTMLElement>('.ns-claude-code-row-meta').forEach((meta) => {
    const authorBtn = meta.querySelector<HTMLElement>('button, .ns-claude-code-author-trigger');
    const imgSrc = meta.querySelector<HTMLImageElement>('img[src*="/avatar/"]')?.getAttribute('src');
    const name = (authorBtn?.textContent || '').trim();
    if (name) pushSlot(meta, name, parseUidFromUrl(imgSrc), false);
  });

  // 7. Native NodeSeek pages (post floors `.author-info`, feed `.info-author`, profile `.user-head`)
  document
    .querySelectorAll<HTMLElement>(
      '.content-item .author-info, .post-list-item .info-author, .user-head'
    )
    .forEach((box) => {
      const a = box.querySelector<HTMLAnchorElement>(
        'a.author-name[href^="/space/"], a.Username[href^="/space/"], a[href^="/space/"]'
      );
      if (!a) return;
      const name = (a.textContent || '').trim();
      if (!name) return;
      const uid = parseUidFromUrl(a.getAttribute('href'));
      const showAdd = !box.classList.contains('info-author');
      pushSlot(box, name, uid, showAdd);
    });

  return out;
}

function closeActiveNoteModal(): void {
  document.querySelectorAll(`.${NOTE_MODAL_CLASS}`).forEach((el) => el.remove());
}

export function openUserNoteModal(
  peer: DmPeerIdentity,
  existing: UserNoteEntry | null,
  onSave: (entry: { uid?: number; name: string; note: string; tone: UserNoteTone }) => void,
  onDelete: (peer: DmPeerIdentity) => void
): void {
  if (typeof document === 'undefined' || !document.body) return;
  closeActiveNoteModal();

  let selectedTone: UserNoteTone = existing?.tone ?? 'good';

  const backdrop = document.createElement('div');
  backdrop.className = NOTE_MODAL_CLASS;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeActiveNoteModal();
  });

  const dialog = document.createElement('div');
  dialog.className = 'ns-ext-note-modal';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', `编辑 ${peer.name} 的用户备注`);

  const title = document.createElement('div');
  title.className = 'ns-ext-note-modal-title';
  title.textContent = `用户备注 · ${peer.name}${peer.uid ? ` (UID ${peer.uid})` : ''}`;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ns-ext-note-input';
  input.maxLength = 60;
  input.placeholder = '例如：靠谱出鸡、历史交易过、谨慎交易…';
  input.value = existing?.note || '';

  const tonesWrap = document.createElement('div');
  tonesWrap.className = 'ns-ext-note-tones';

  const toneButtons: HTMLButtonElement[] = [];
  const syncToneSelection = () => {
    for (const btn of toneButtons) {
      btn.classList.toggle('is-active', btn.dataset.tone === selectedTone);
    }
  };

  for (const t of USER_NOTE_TONE_LIST) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ns-ext-note-tone-btn is-${t.id}`;
    b.dataset.tone = t.id;
    b.textContent = t.label;
    b.addEventListener('click', () => {
      selectedTone = t.id;
      syncToneSelection();
    });
    toneButtons.push(b);
    tonesWrap.appendChild(b);
  }
  syncToneSelection();

  const presetsWrap = document.createElement('div');
  presetsWrap.className = 'ns-ext-note-presets';
  for (const p of QUICK_PRESETS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ns-ext-note-preset-chip';
    chip.textContent = p.text;
    chip.addEventListener('click', () => {
      input.value = p.text;
      selectedTone = p.tone;
      syncToneSelection();
      input.focus();
    });
    presetsWrap.appendChild(chip);
  }

  const footer = document.createElement('div');
  footer.className = 'ns-ext-note-modal-foot';

  const leftBtns = document.createElement('div');
  if (existing) {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ns-ext-note-btn is-danger';
    delBtn.textContent = '清除备注';
    delBtn.addEventListener('click', () => {
      closeActiveNoteModal();
      onDelete(peer);
    });
    leftBtns.appendChild(delBtn);
  }

  const rightBtns = document.createElement('div');
  rightBtns.className = 'ns-ext-note-modal-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ns-ext-note-btn';
  cancelBtn.textContent = '取消';
  cancelBtn.addEventListener('click', closeActiveNoteModal);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'ns-ext-note-btn is-primary';
  saveBtn.textContent = '保存备注';
  const commit = () => {
    const val = input.value.trim();
    closeActiveNoteModal();
    if (!val) {
      if (existing) onDelete(peer);
      return;
    }
    onSave({ uid: peer.uid, name: peer.name, note: val, tone: selectedTone });
  };
  saveBtn.addEventListener('click', commit);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeActiveNoteModal();
    }
  });

  rightBtns.appendChild(cancelBtn);
  rightBtns.appendChild(saveBtn);
  footer.appendChild(leftBtns);
  footer.appendChild(rightBtns);

  dialog.appendChild(title);
  dialog.appendChild(input);
  dialog.appendChild(tonesWrap);
  dialog.appendChild(presetsWrap);
  dialog.appendChild(footer);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);

  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

export function clearUserNotesEnhancements(): void {
  document.querySelectorAll(`.${NOTE_TAG_CLASS}, .${NOTE_ADD_CLASS}`).forEach((el) => el.remove());
  closeActiveNoteModal();
}

export function applyUserNotes(options: {
  enabled: boolean;
  notes: readonly UserNoteEntry[];
  onSaveNote: (entry: { uid?: number; name: string; note: string; tone: UserNoteTone }) => void;
  onDeleteNote: (peer: DmPeerIdentity) => void;
}): void {
  if (!options.enabled) {
    clearUserNotesEnhancements();
    return;
  }

  const slots = collectAuthorSlots();
  for (const { containerEl, peer, showAddButton } of slots) {
    const noteEntry = findUserNote(options.notes, peer);
    const existingTag = containerEl.querySelector<HTMLElement>(`:scope > .${NOTE_TAG_CLASS}`);
    const existingAdd = containerEl.querySelector<HTMLElement>(`:scope > .${NOTE_ADD_CLASS}`);

    if (noteEntry) {
      existingAdd?.remove();
      const sig = `${peer.uid ?? ''}:${peer.name}:${noteEntry.tone}:${noteEntry.note}`;
      if (existingTag && existingTag.dataset.nsExtNoteSig === sig) {
        // Keep positioned at the trailing end of the container
        if (containerEl.lastElementChild !== existingTag) {
          containerEl.appendChild(existingTag);
        }
        continue;
      }
      existingTag?.remove();

      const tag = document.createElement('span');
      tag.className = `${NOTE_TAG_CLASS} is-${noteEntry.tone}`;
      tag.setAttribute('role', 'button');
      tag.tabIndex = 0;
      tag.dataset.nsExtNoteSig = sig;
      tag.textContent = noteEntry.note;
      tag.title = `本地备注（点击编辑）：${noteEntry.note}`;
      const openEditor = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        openUserNoteModal(peer, noteEntry, options.onSaveNote, options.onDeleteNote);
      };
      tag.addEventListener('click', openEditor);
      tag.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') openEditor(e);
      });
      containerEl.appendChild(tag);
      continue;
    }

    existingTag?.remove();
    if (!showAddButton) {
      existingAdd?.remove();
      continue;
    }

    const addSig = `${peer.uid ?? ''}:${peer.name}`;
    if (existingAdd && existingAdd.dataset.nsExtNoteAdd === addSig) {
      if (containerEl.lastElementChild !== existingAdd) {
        containerEl.appendChild(existingAdd);
      }
      continue;
    }
    existingAdd?.remove();

    const addBtn = document.createElement('span');
    addBtn.className = NOTE_ADD_CLASS;
    addBtn.setAttribute('role', 'button');
    addBtn.tabIndex = 0;
    addBtn.dataset.nsExtNoteAdd = addSig;
    addBtn.title = `为「${peer.name}」添加本地备注`;
    addBtn.setAttribute('aria-label', addBtn.title);
    addBtn.innerHTML = SVG_NOTE_ICON;
    const openEditor = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      openUserNoteModal(peer, null, options.onSaveNote, options.onDeleteNote);
    };
    addBtn.addEventListener('click', openEditor);
    addBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') openEditor(e);
    });
    containerEl.appendChild(addBtn);
  }
}
