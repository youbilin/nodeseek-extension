/* ==========================================================================
   Shared Standalone Enhancements Entry (`dist/enhancements.js`)

   Injected as a single shared content script (`ns-ext-enhancements`) across:
     - All 4 theme modes (running alongside the active theme bundle so the 4
       themes never duplicate ~62 kB of enhancement code each)
     - Native NodeSeek mode when `nativeEnhancementsEnabled` is ON
   ========================================================================== */

import type {
  CheckDirtyComposerResponse,
  ExtTabMessage,
  PingTabResponse,
} from '../shared/protocol';
import { installRuntimeEnhancements } from './enhancements';
import { showExtToast } from './enhancements/toast';

function isThemeBundleActive(): boolean {
  return Boolean(
    (window as Window & { __NS_EXT_THEME_ACTIVE__?: boolean }).__NS_EXT_THEME_ACTIVE__
  );
}

function detectDirtyComposer(): CheckDirtyComposerResponse {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement && active.value.trim().length > 0) {
    return { dirty: true, reason: '当前正在输入框中编辑内容' };
  }
  const textareas = document.querySelectorAll('textarea');
  for (const ta of textareas) {
    if (ta.offsetParent !== null && ta.value.trim().length > 0) {
      return { dirty: true, reason: '页面存在未提交的回复或发帖内容' };
    }
  }
  return { dirty: false };
}

try {
  chrome.runtime.onMessage.addListener(
    (message: ExtTabMessage, _sender, sendResponse): boolean | void => {
      if (!message || typeof message !== 'object') return;

      if (message.type === 'NS_EXT_SHOW_TOAST') {
        showExtToast({ text: message.payload.text });
        sendResponse({ ok: true });
        return;
      }

      // Only handle PING & DIRTY_COMPOSER when running in Native NodeSeek mode
      // (when a theme bundle is active, its `prelude.ts` answers those messages)
      if (isThemeBundleActive()) return;

      if (message.type === 'NS_EXT_PING') {
        const resp: PingTabResponse = { ok: true, themeId: 'native' };
        sendResponse(resp);
        return;
      }
      if (message.type === 'NS_EXT_CHECK_DIRTY_COMPOSER') {
        sendResponse(detectDirtyComposer());
      }
    }
  );
} catch {
  // ignore outside extension context
}

installRuntimeEnhancements();
