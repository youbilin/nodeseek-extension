/* ==========================================================================
   Native NodeSeek Editor Suite: Stickers + NodeImage Upload + Quick Replies

   Injects a clean, native-harmonized toolbar right above CodeMirror 5/6 or
   plain `<textarea>` editors when running in Native NodeSeek mode:
     1. Full Sticker Picker popover (AC娘 / 洋葱头 / 小黄鸡 / 噜噜18 local 0ms /
        Side Panel Custom Stickers) — clicking a sticker inserts Markdown and
        auto-closes the picker.
     2. NodeImage Upload button + Ctrl+V paste-screenshot auto-upload via
        extension background `NS_EXT_XHR` / `NS_EXT_NODEIMAGE_FETCH_KEY`.
     3. Quick-reply snippet chips (compatible with CodeMirror + textarea).
   ========================================================================== */

import {
  STICKER_GROUPS,
  stickerMarkdown,
  stickerPreviewUrl,
  THEME_OFFICIAL_STICKER_GROUPS,
  themeStickerMarkdown,
  themeStickerPreviewUrl,
} from '@ns-shared/services/sticker-catalog';
import type { QuickReplySnippet } from '../../shared/ext-enhancements';
import type {
  NodeImageFetchKeyResponse,
  ProxyXhrResponse,
  SerializedFormEntry,
} from '../../shared/protocol';
import { showExtToast } from './toast';

export interface NativeEditorPrefs {
  nodeImageApiKey: string;
  nodeImageAutoFetchKey: boolean;
  nodeImageFormat: 'markdown' | 'direct';
  enabledThemeStickerGroups: string[];
  quickReplyEnabled: boolean;
  quickReplySnippets: QuickReplySnippet[];
}

interface CustomStickerRecord {
  id: string;
  name: string;
  url: string;
}

const SHARED_CUSTOM_STICKERS_KEY = 'ns_ext_shared_custom_stickers_v1';
const TOOLBAR_CLASS = 'ns-ext-native-ed-bar';
const PICKER_CLASS = 'ns-ext-native-spk-pop';
const EDITOR_TAG_ATTR = 'data-ns-ext-ed-id';

let edSeq = 1;
let customStickersCache: CustomStickerRecord[] = [];
let customStickersLoaded = false;
const boundPasteEditors = new WeakSet<HTMLElement>();

function ensureLocalStickerBase(): void {
  try {
    const w = window as Window & { __NS_STICKER_ASSET_BASE__?: string };
    if (!w.__NS_STICKER_ASSET_BASE__) {
      w.__NS_STICKER_ASSET_BASE__ = chrome.runtime.getURL('').replace(/\/+$/, '');
    }
  } catch {
    // ignore
  }
}

function loadCustomStickersAsync(): void {
  if (customStickersLoaded) return;
  customStickersLoaded = true;
  try {
    chrome.storage.local.get(SHARED_CUSTOM_STICKERS_KEY, (res) => {
      const arr = res?.[SHARED_CUSTOM_STICKERS_KEY];
      if (Array.isArray(arr)) {
        customStickersCache = arr.filter(
          (x): x is CustomStickerRecord =>
            Boolean(x && typeof x === 'object' && typeof x.url === 'string' && x.url)
        );
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[SHARED_CUSTOM_STICKERS_KEY]) return;
      const arr = changes[SHARED_CUSTOM_STICKERS_KEY].newValue;
      customStickersCache = Array.isArray(arr)
        ? arr.filter(
            (x): x is CustomStickerRecord =>
              Boolean(x && typeof x === 'object' && typeof x.url === 'string' && x.url)
          )
        : [];
    });
  } catch {
    // ignore
  }
}

/**
 * Inserts text into either a native `<textarea>` or CodeMirror 5/6 editor from
 * MV3 ISOLATED world cleanly without touching MAIN world globals.
 */
function insertTextIntoNativeEditor(editorHost: HTMLElement, text: string): void {
  // Case 1: Native textarea directly
  if (editorHost instanceof HTMLTextAreaElement) {
    const start = editorHost.selectionStart ?? editorHost.value.length;
    const end = editorHost.selectionEnd ?? editorHost.value.length;
    const next = editorHost.value.slice(0, start) + text + editorHost.value.slice(end);
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(editorHost, next);
    else editorHost.value = next;
    editorHost.dispatchEvent(new Event('input', { bubbles: true }));
    editorHost.dispatchEvent(new Event('change', { bubbles: true }));
    try {
      editorHost.focus();
      const pos = start + text.length;
      editorHost.setSelectionRange(pos, pos);
    } catch {
      // ignore
    }
    return;
  }

  // Case 2: CodeMirror 5 (`.CodeMirror textarea`) or CodeMirror 6 (`.cm-content`)
  const inputTarget =
    editorHost.querySelector<HTMLElement>('.cm-content[contenteditable="true"]') ||
    editorHost.querySelector<HTMLTextAreaElement>('.CodeMirror textarea') ||
    editorHost.querySelector<HTMLTextAreaElement>('textarea');

  if (inputTarget) {
    inputTarget.focus();
    try {
      if (document.execCommand('insertText', false, text)) {
        return;
      }
    } catch {
      // fall through to paste event
    }
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const evt = new ClipboardEvent('paste', {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      });
      inputTarget.dispatchEvent(evt);
      return;
    } catch {
      // fall through to clipboard fallback
    }
  }

  // Final fallback: copy to clipboard with clear toast
  void navigator.clipboard?.writeText(text).then(() => {
    showExtToast({ text: '已复制到剪贴板，按 Ctrl+V 即可粘贴' });
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

async function resolveNodeImageApiKey(prefs: NativeEditorPrefs): Promise<string> {
  const existing = prefs.nodeImageApiKey.trim();
  if (existing) return existing;
  if (!prefs.nodeImageAutoFetchKey) return '';
  const res = (await chrome.runtime.sendMessage({
    type: 'NS_EXT_NODEIMAGE_FETCH_KEY',
  })) as NodeImageFetchKeyResponse | undefined;
  return res?.ok && res.apiKey ? res.apiKey : '';
}

async function uploadImageToNodeImage(
  file: File,
  prefs: NativeEditorPrefs
): Promise<string> {
  const apiKey = await resolveNodeImageApiKey(prefs);
  if (!apiKey) {
    throw new Error('未检测到 NodeImage API Key，请先登录 nodeimage.com 或在扩展侧边栏填入 Key');
  }
  const base64 = await fileToBase64(file);
  const entries: SerializedFormEntry[] = [
    {
      kind: 'file',
      name: 'image',
      filename: file.name || `paste-${Date.now()}.png`,
      mimeType: file.type || 'image/png',
      base64,
    },
  ];
  const resp = (await chrome.runtime.sendMessage({
    type: 'NS_EXT_XHR',
    payload: {
      method: 'POST',
      url: 'https://api.nodeimage.com/api/upload',
      headers: { 'X-API-Key': apiKey, Accept: 'application/json' },
      body: { kind: 'form-data', entries },
      timeout: 30_000,
    },
  })) as ProxyXhrResponse | undefined;

  if (!resp?.ok) {
    throw new Error(resp?.error || `上传失败 (HTTP ${resp?.status ?? 0})`);
  }
  const json = JSON.parse(resp.responseText || '{}') as {
    success?: boolean;
    links?: { direct?: string; markdown?: string };
    url?: string;
    message?: string;
  };
  const direct = json.links?.direct || json.url || '';
  const markdown = json.links?.markdown || (direct ? `![image](${direct})` : '');
  if (!direct && !markdown) {
    throw new Error(json.message || '图床未返回图片地址');
  }
  return prefs.nodeImageFormat === 'direct' ? direct || markdown : markdown || direct;
}

function closeAllNativePickers(): void {
  document.querySelectorAll(`.${PICKER_CLASS}`).forEach((el) => el.remove());
}

function openNativeStickerPopover(
  anchorBtn: HTMLElement,
  editorHost: HTMLElement,
  prefs: NativeEditorPrefs
): void {
  const existing = document.querySelector<HTMLElement>(`.${PICKER_CLASS}`);
  if (existing) {
    existing.remove();
    return;
  }

  ensureLocalStickerBase();

  const pop = document.createElement('div');
  pop.className = PICKER_CLASS;

  const tabsBar = document.createElement('div');
  tabsBar.className = 'ns-ext-native-spk-tabs';
  const grid = document.createElement('div');
  grid.className = 'ns-ext-native-spk-grid';

  interface TabDef {
    key: string;
    label: string;
    render: () => void;
  }

  const enabledThemePacks = THEME_OFFICIAL_STICKER_GROUPS.filter(
    (g) => prefs.enabledThemeStickerGroups.length === 0 || prefs.enabledThemeStickerGroups.includes(g.id)
  );

  const tabs: TabDef[] = [];

  // 1. Theme built-in packs (e.g. lulu18 local 0ms)
  for (const pack of enabledThemePacks) {
    tabs.push({
      key: `theme:${pack.id}`,
      label: pack.name,
      render: () => {
        grid.innerHTML = '';
        grid.classList.add('is-large');
        for (const file of pack.files) {
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'ns-ext-native-spk-cell';
          const img = document.createElement('img');
          img.src = themeStickerPreviewUrl(pack, file);
          img.alt = file;
          img.loading = 'lazy';
          cell.appendChild(img);
          cell.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            insertTextIntoNativeEditor(editorHost, ` ${themeStickerMarkdown(pack, file)} `);
            closeAllNativePickers();
          });
          grid.appendChild(cell);
        }
      },
    });
  }

  // 2. Custom stickers synced from Side Panel
  tabs.push({
    key: 'custom',
    label: `自定义 (${customStickersCache.length})`,
    render: () => {
      grid.innerHTML = '';
      grid.classList.add('is-large');
      if (customStickersCache.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ns-ext-native-spk-empty';
        empty.textContent = '暂无自定义表情，可在右侧扩展侧边栏「表情包」中添加。';
        grid.appendChild(empty);
        return;
      }
      for (const item of customStickersCache) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'ns-ext-native-spk-cell';
        cell.title = item.name;
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.name;
        img.loading = 'lazy';
        cell.appendChild(img);
        cell.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          insertTextIntoNativeEditor(editorHost, ` ![sticker:${item.name}](${item.url}) `);
          closeAllNativePickers();
        });
        grid.appendChild(cell);
      }
    },
  });

  // 3. Official NodeSeek stickers (AC娘 / 洋葱头 / 小黄鸡)
  for (const grp of STICKER_GROUPS.filter((g) => !g.is_video)) {
    tabs.push({
      key: `off:${grp.group}`,
      label: grp.cn_text,
      render: () => {
        grid.innerHTML = '';
        grid.classList.remove('is-large');
        for (const file of grp.files.slice(0, 60)) {
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'ns-ext-native-spk-cell';
          const md = stickerMarkdown(grp.group, file);
          cell.title = md;
          const img = document.createElement('img');
          img.src = stickerPreviewUrl(grp.group, file, false);
          img.alt = md;
          img.loading = 'lazy';
          cell.appendChild(img);
          cell.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            insertTextIntoNativeEditor(editorHost, ` ${md} `);
            closeAllNativePickers();
          });
          grid.appendChild(cell);
        }
      },
    });
  }

  let activeKey = tabs[0]?.key || 'custom';
  const tabBtns: HTMLButtonElement[] = [];

  const selectTab = (key: string) => {
    activeKey = key;
    for (const b of tabBtns) b.classList.toggle('is-active', b.dataset.key === activeKey);
    tabs.find((t) => t.key === activeKey)?.render();
  };

  for (const t of tabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ns-ext-native-spk-tab';
    b.dataset.key = t.key;
    b.textContent = t.label;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectTab(t.key);
    });
    tabBtns.push(b);
    tabsBar.appendChild(b);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ns-ext-native-spk-close';
  closeBtn.textContent = '×';
  closeBtn.title = '关闭表情面板';
  closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeAllNativePickers();
  });
  tabsBar.appendChild(closeBtn);

  pop.appendChild(tabsBar);
  pop.appendChild(grid);
  document.body.appendChild(pop);

  // Position cleanly near the trigger button
  const rect = anchorBtn.getBoundingClientRect();
  const popW = Math.min(390, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 12));
  const openAbove = rect.top > 310;
  pop.style.width = `${popW}px`;
  pop.style.left = `${left}px`;
  if (openAbove) {
    pop.style.bottom = `${window.innerHeight - rect.top + 8}px`;
  } else {
    pop.style.top = `${rect.bottom + 8}px`;
  }

  selectTab(activeKey);

  const onOutside = (e: MouseEvent) => {
    const target = e.target as Node | null;
    if (target && (pop.contains(target) || anchorBtn.contains(target))) return;
    closeAllNativePickers();
    document.removeEventListener('mousedown', onOutside, true);
  };
  window.setTimeout(() => document.addEventListener('mousedown', onOutside, true), 0);
}

function bindPasteImageUpload(editorHost: HTMLElement, getPrefs: () => NativeEditorPrefs): void {
  if (boundPasteEditors.has(editorHost)) return;
  boundPasteEditors.add(editorHost);

  editorHost.addEventListener(
    'paste',
    (e: ClipboardEvent) => {
      const items = e.clipboardData?.items ? Array.from(e.clipboardData.items) : [];
      const images: File[] = [];
      for (const it of items) {
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) images.push(f);
        }
      }
      if (images.length === 0) return;
      e.preventDefault();
      e.stopPropagation();

      void (async () => {
        showExtToast({ text: `正在上传 ${images.length} 张截图至 NodeImage…` });
        for (const file of images) {
          try {
            const snippet = await uploadImageToNodeImage(file, getPrefs());
            insertTextIntoNativeEditor(editorHost, `\n${snippet}\n`);
            showExtToast({ text: '截图已上传并插入编辑器' });
          } catch (err) {
            showExtToast({
              text: err instanceof Error ? err.message : 'NodeImage 上传失败',
            });
          }
        }
      })();
    },
    true
  );
}

function findNativeEditorHosts(): HTMLElement[] {
  const hosts: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  // CodeMirror 5 / CodeMirror 6 / MD editor wrappers
  document
    .querySelectorAll<HTMLElement>('.CodeMirror, .cm-editor, .md-editor .editor-wrapper')
    .forEach((el) => {
      if (el.offsetParent === null) return;
      const top = el.closest<HTMLElement>('.md-editor') || el;
      if (!seen.has(top)) {
        seen.add(top);
        hosts.push(top);
      }
    });

  // Plain visible textareas (DM / quick reply) excluding CodeMirror's hidden textarea & xterm helper
  document.querySelectorAll<HTMLTextAreaElement>('textarea').forEach((ta) => {
    if (ta.disabled || ta.readOnly || ta.offsetParent === null) return;
    if (ta.classList.contains('xterm-helper-textarea')) return;
    if (ta.closest('.CodeMirror, .cm-editor, .md-editor, .ns-ext-note-modal-backdrop')) return;
    const rect = ta.getBoundingClientRect();
    if (rect.width < 160 || rect.height < 28) return;
    if (!seen.has(ta)) {
      seen.add(ta);
      hosts.push(ta);
    }
  });

  return hosts;
}

let latestPrefsRef: NativeEditorPrefs | null = null;

export function applyNativeEditorSuite(prefs: NativeEditorPrefs): void {
  if ((window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__) return;
  ensureLocalStickerBase();
  loadCustomStickersAsync();
  latestPrefsRef = prefs;

  const hosts = findNativeEditorHosts();
  if (hosts.length === 0) return;

  const snippetSig = prefs.quickReplyEnabled
    ? prefs.quickReplySnippets.map((s) => `${s.id}:${s.label}:${s.content}`).join('|')
    : 'off';

  for (const host of hosts) {
    const parent = host.parentElement;
    if (!parent) continue;

    bindPasteImageUpload(host, () => latestPrefsRef || prefs);

    let edId = host.getAttribute(EDITOR_TAG_ATTR);
    if (!edId) {
      edId = `ned_${edSeq++}`;
      host.setAttribute(EDITOR_TAG_ATTR, edId);
    }

    const existing = parent.querySelector<HTMLDivElement>(
      `:scope > .${TOOLBAR_CLASS}[data-ns-ext-ed-for="${edId}"]`
    );
    if (existing && existing.dataset.nsExtSig === snippetSig) {
      continue;
    }
    existing?.remove();

    const bar = document.createElement('div');
    bar.className = TOOLBAR_CLASS;
    bar.dataset.nsExtEdFor = edId;
    bar.dataset.nsExtSig = snippetSig;

    // 1. Sticker Picker button
    const spkBtn = document.createElement('button');
    spkBtn.type = 'button';
    spkBtn.className = 'ns-ext-native-ed-btn is-primary';
    spkBtn.textContent = '😊 表情包';
    spkBtn.title = '插入官方 / 主题 / 自定义表情（点击自动收起）';
    spkBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openNativeStickerPopover(spkBtn, host, latestPrefsRef || prefs);
    });
    bar.appendChild(spkBtn);

    // 2. NodeImage Upload button
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.multiple = true;
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', () => {
      const files = fileInput.files ? Array.from(fileInput.files) : [];
      fileInput.value = '';
      if (files.length === 0) return;
      void (async () => {
        showExtToast({ text: `正在上传 ${files.length} 张图片至 NodeImage…` });
        for (const f of files) {
          try {
            const md = await uploadImageToNodeImage(f, latestPrefsRef || prefs);
            insertTextIntoNativeEditor(host, `\n${md}\n`);
            showExtToast({ text: '图片上传成功并已插入' });
          } catch (err) {
            showExtToast({ text: err instanceof Error ? err.message : '上传失败' });
          }
        }
      })();
    });

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'ns-ext-native-ed-btn';
    uploadBtn.textContent = '🖼 传图床';
    uploadBtn.title = '选择图片上传至 NodeImage（也支持在编辑器内 Ctrl+V 直接粘贴截图）';
    uploadBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fileInput.click();
    });
    bar.appendChild(fileInput);
    bar.appendChild(uploadBtn);

    // 3. Quick reply snippet chips
    if (prefs.quickReplyEnabled && prefs.quickReplySnippets.length > 0) {
      for (const s of prefs.quickReplySnippets.slice(0, 8)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ns-ext-qr-chip';
        chip.textContent = s.label;
        chip.title = s.content;
        chip.addEventListener('mousedown', (e) => e.preventDefault());
        chip.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          insertTextIntoNativeEditor(host, s.content);
        });
        bar.appendChild(chip);
      }
    }

    host.insertAdjacentElement('beforebegin', bar);
  }
}
