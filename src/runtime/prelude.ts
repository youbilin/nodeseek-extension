/* ==========================================================================
   Extension Content-Script Prelude (Injected before Upstream Theme Entry)

   Runs synchronously at `document_start` in Chrome's ISOLATED world:
     1. Installs `GM_getValue` / `GM_setValue` / `GM_deleteValue` dual-layer shim
     2. Installs `localStorage` bridge for `tg` & `modern-board` theme keys
     3. Installs `GM_xmlhttpRequest` binary-safe proxy shim
     4. Installs `GM_registerMenuCommand` collector shim
     5. Sets `window.__NS_STICKER_ASSET_BASE__` to local extension URL for 0ms stickers
     6. Registers message handlers for dirty-composer guard & live color-mode sync
   ========================================================================== */

import type {
  CheckDirtyComposerResponse,
  ExtTabMessage,
  PingTabResponse,
} from '../shared/protocol';
import { installGmMenuShim } from './gm-menu-shim';
import { applyLiveColorModeToMirror, installGmStorageShim } from './gm-storage-shim';
import { installGmXhrShim } from './gm-xhr-shim';
import { installLocalStorageBridge } from './local-storage-bridge';
import { EXT_COLOR_MODE_EVENT } from './useThemeMode-bridge';

function installLocalStickerBase(): void {
  try {
    const baseUrl = chrome.runtime.getURL('').replace(/\/+$/, '');
    (window as Window & { __NS_STICKER_ASSET_BASE__?: string }).__NS_STICKER_ASSET_BASE__ =
      baseUrl;
  } catch {
    // ignore outside extension context
  }
}

/**
 * Detects whether the user is currently typing non-empty content in a reply
 * composer, new-post editor, or DM input so theme/preference reloads never
 * clobber active composition without confirmation.
 */
function detectDirtyComposer(): CheckDirtyComposerResponse {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement && active.value.trim().length > 0) {
    return { dirty: true, reason: '当前正在输入框中编辑内容' };
  }
  if (
    active instanceof HTMLElement &&
    active.isContentEditable &&
    (active.textContent || '').trim().length > 0
  ) {
    return { dirty: true, reason: '当前正在富文本区域编辑内容' };
  }

  const textareas = document.querySelectorAll('textarea');
  for (const ta of textareas) {
    if (ta.offsetParent !== null && ta.value.trim().length > 0) {
      return { dirty: true, reason: '页面存在未提交的回复或发帖内容' };
    }
  }
  return { dirty: false };
}

function registerTabMessageBridge(): void {
  try {
    chrome.runtime.onMessage.addListener(
      (message: ExtTabMessage, _sender, sendResponse): boolean | void => {
        if (!message || typeof message !== 'object') return;

        if (message.type === 'NS_EXT_CHECK_DIRTY_COMPOSER') {
          sendResponse(detectDirtyComposer());
          return;
        }

        if (message.type === 'NS_EXT_PING') {
          const resp: PingTabResponse = {
            ok: true,
            themeId: typeof __NS_THEME_ID__ === 'string' ? __NS_THEME_ID__ : 'unknown',
          };
          sendResponse(resp);
          return;
        }

        if (message.type === 'NS_EXT_APPLY_COLOR_MODE') {
          // Update synchronous mirror + notify all 4 themes (both `useThemeMode` and `App.tsx`)
          applyLiveColorModeToMirror(message.payload.mode);
          window.dispatchEvent(
            new CustomEvent(EXT_COLOR_MODE_EVENT, {
              detail: { mode: message.payload.mode },
            })
          );
          sendResponse({ ok: true });
        }
      }
    );
  } catch {
    // ignore outside extension context
  }
}

// Mark page so shared `enhancements.js` knows a full theme bundle is active
(window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__ = true;

// Synchronous initialization before upstream `src/main.tsx` executes
installGmStorageShim();
installLocalStorageBridge();
installGmXhrShim();
installGmMenuShim();
installLocalStickerBase();
registerTabMessageBridge();
