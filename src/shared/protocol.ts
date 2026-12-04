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

export interface NodeImageFetchKeyRequestMessage {
  type: 'NS_EXT_NODEIMAGE_FETCH_KEY';
}

export interface NodeImageFetchKeyResponse {
  ok: boolean;
  status: number;
  apiKey?: string;
  message: string;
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
    /** Optional tab ID of the originator (when triggered in-page) to avoid echoing back. */
    sourceTabId?: number;
  };
}

export interface ReloadActiveTabRequestMessage {
  type: 'NS_EXT_RELOAD_ACTIVE_TAB';
  payload?: {
    forceReload?: boolean;
  };
}

export interface ReloadAllTabsRequestMessage {
  type: 'NS_EXT_RELOAD_ALL_TABS';
  payload?: {
    forceReload?: boolean;
  };
}

export interface ReloadAllTabsResponse {
  ok: boolean;
  reloadedCount: number;
  skippedDirtyCount: number;
  totalTabs: number;
}

export type TabConnectionStatus =
  | 'connected'
  | 'paused'
  | 'excluded'
  | 'non-nodeseek'
  | 'unmounted';

export interface GetTabStatusRequestMessage {
  type: 'NS_EXT_GET_TAB_STATUS';
}

export interface GetTabStatusResponse {
  status: TabConnectionStatus;
  activeTabUrl?: string;
  mountedThemeId?: string;
  openNodeSeekTabs: number;
}

export interface OpenOrFocusNodeSeekRequestMessage {
  type: 'NS_EXT_OPEN_OR_FOCUS_NODESEEK';
}

export interface SyncRuntimeStateRequestMessage {
  type: 'NS_EXT_SYNC_RUNTIME_STATE';
}

export interface CloudSyncPushRequestMessage {
  type: 'NS_EXT_CLOUD_SYNC_PUSH';
}

export interface CloudSyncPullRequestMessage {
  type: 'NS_EXT_CLOUD_SYNC_PULL';
  payload?: {
    mode?: 'merge' | 'overwrite';
  };
}

export interface CloudSyncActionResponse {
  ok: boolean;
  message: string;
  updatedAt?: number;
  bytesUsed?: number;
}

export interface WebDavActionRequestMessage {
  type: 'NS_EXT_WEBDAV_ACTION';
  payload: {
    action: 'test' | 'upload' | 'download' | 'sync';
    mode?: 'merge' | 'overwrite';
  };
}

export interface WebDavActionResponse {
  ok: boolean;
  message: string;
  importedKeys?: number;
}

export interface RadarPollNowRequestMessage {
  type: 'NS_EXT_RADAR_POLL_NOW';
}

export interface RadarPollNowResponse {
  ok: boolean;
  checkedCount: number;
  newHitCount: number;
  message: string;
}

export interface FetchExchangeRatesRequestMessage {
  type: 'NS_EXT_FETCH_EXCHANGE_RATES';
}

export interface RestorePureNativeRequestMessage {
  type: 'NS_EXT_RESTORE_PURE_NATIVE';
}

export interface FetchExchangeRatesResponse {
  ok: boolean;
  rates?: Record<string, number>;
  fetchedAt?: number;
  message: string;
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

export interface ShowToastTabMessage {
  type: 'NS_EXT_SHOW_TOAST';
  payload: {
    text: string;
  };
}

export interface PingTabMessage {
  type: 'NS_EXT_PING';
}

export interface PingTabResponse {
  ok: true;
  themeId: string;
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
  | NodeImageFetchKeyRequestMessage
  | SwitchThemeRequestMessage
  | ToggleMasterSwitchRequestMessage
  | SetColorModeRequestMessage
  | ReloadActiveTabRequestMessage
  | ReloadAllTabsRequestMessage
  | GetTabStatusRequestMessage
  | OpenOrFocusNodeSeekRequestMessage
  | SyncRuntimeStateRequestMessage
  | CloudSyncPushRequestMessage
  | CloudSyncPullRequestMessage
  | WebDavActionRequestMessage
  | RadarPollNowRequestMessage
  | FetchExchangeRatesRequestMessage
  | RestorePureNativeRequestMessage;

export type ExtTabMessage =
  | CheckDirtyComposerMessage
  | ApplyColorModeMessage
  | ShowToastTabMessage
  | PingTabMessage;
