/* ==========================================================================
   Typed Message Protocol: Content Script <-> Service Worker <-> Side Panel
   ========================================================================== */

export type ExtColorMode = 'auto' | 'light' | 'dark';

export interface SerializedFormFieldText {
  kind: 'text';
  name: string;
  value: string;
}

export interface SerializedFormFieldFile {
  kind: 'file';
  name: string;
  filename: string;
  mimeType: string;
  /** Base64-encoded binary content (safe across Chrome MV3 JSON messaging). */
  base64: string;
}

export type SerializedFormEntry = SerializedFormFieldText | SerializedFormFieldFile;

export interface ProxyXhrRequestMessage {
  type: 'NS_EXT_XHR';
  payload: {
    method: 'GET' | 'POST';
    url: string;
    headers?: Record<string, string>;
    timeout?: number;
    body?:
      | { kind: 'text'; value: string }
      | { kind: 'form-data'; entries: SerializedFormEntry[] };
  };
}

export interface ProxyXhrResponse {
  ok: boolean;
  status: number;
  responseText: string;
  error?: string;
}

export interface SwitchThemeRequestMessage {
  type: 'NS_EXT_SWITCH_THEME';
  payload: {
    themeId: string;
    /** When true, skips dirty-composer confirmation and reloads the active tab. */
    forceReload?: boolean;
  };
}

export interface ToggleMasterSwitchRequestMessage {
  type: 'NS_EXT_TOGGLE_ENABLED';
  payload: {
    enabled: boolean;
    forceReload?: boolean;
  };
}

export interface SetColorModeRequestMessage {
  type: 'NS_EXT_SET_COLOR_MODE';
  payload: {
    mode: ExtColorMode;
  };
}

export interface ReloadActiveTabRequestMessage {
  type: 'NS_EXT_RELOAD_ACTIVE_TAB';
  payload?: {
    forceReload?: boolean;
  };
}

export interface CheckDirtyComposerMessage {
  type: 'NS_EXT_CHECK_DIRTY_COMPOSER';
}

export interface CheckDirtyComposerResponse {
  dirty: boolean;
  reason?: string;
}

export interface ApplyColorModeMessage {
  type: 'NS_EXT_APPLY_COLOR_MODE';
  payload: {
    mode: ExtColorMode;
  };
}

export interface SwitchActionResponse {
  ok: boolean;
  reloadedTabId?: number;
  /** True when the active NodeSeek tab has an active unsaved input and awaits user confirmation. */
  blockedByDirtyComposer?: boolean;
  error?: string;
}

export type ExtRuntimeMessage =
  | ProxyXhrRequestMessage
  | SwitchThemeRequestMessage
  | ToggleMasterSwitchRequestMessage
  | SetColorModeRequestMessage
  | ReloadActiveTabRequestMessage;

export type ExtTabMessage = CheckDirtyComposerMessage | ApplyColorModeMessage;
