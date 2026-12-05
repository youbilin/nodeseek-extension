/* ==========================================================================
   Allowlist-Guarded Cross-Origin XHR Proxy (Background Service Worker)

   Handles `GM_xmlhttpRequest` calls from upstream `shared/services/nodeimage.ts`
   and Side Panel diagnostic checks:
     - Validates sender identity (NodeSeek tabs or this extension's own UI)
     - Strictly enforces target hostname allowlist (derived from upstream
       `DEFAULT_CONNECT` + theme `userscript.connect`)
     - Reconstructs binary `FormData` + `File` entries cleanly
     - Paired with `dnr-nodeimage.json` (`declarativeNetRequestWithHostAccess`)
       which strips Chrome's automatic `Origin: chrome-extension://<id>` header
       on `api.nodeimage.com` so Express CORS middleware never returns HTTP 500
     - Executes `fetch(..., { credentials: 'include' })` so NodeImage auto
       API-key discovery and clipboard image upload achieve 100% parity
   ========================================================================== */

import { UPSTREAM_CONNECT_HOSTS, UPSTREAM_ORIGINS } from '../shared/generated-catalog';
import type {
  NodeImageFetchKeyResponse,
  ProxyXhrRequestMessage,
  ProxyXhrResponse,
  SerializedFormEntry,
} from '../shared/protocol';

const ALLOWED_HOSTS = new Set(UPSTREAM_CONNECT_HOSTS.map((h) => h.toLowerCase()));
const NODEIMAGE_API_KEY_URL = 'https://api.nodeimage.com/api/user/api-key';

function isAllowedSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  const senderUrl = sender.tab?.url || sender.url || '';
  if (senderUrl.startsWith(`chrome-extension://${chrome.runtime.id}/`)) {
    return true;
  }
  return UPSTREAM_ORIGINS.some((origin) => senderUrl.startsWith(origin));
}

function isAllowedTargetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function reconstructFormData(entries: SerializedFormEntry[]): FormData {
  const fd = new FormData();
  for (const entry of entries) {
    if (entry.kind === 'text') {
      fd.append(entry.name, entry.value);
    } else {
      const bytes = base64ToUint8Array(entry.base64);
      const file = new File([bytes], entry.filename, { type: entry.mimeType });
      fd.append(entry.name, file, entry.filename);
    }
  }
  return fd;
}

export async function handleProxyXhr(
  message: ProxyXhrRequestMessage,
  sender: chrome.runtime.MessageSender
): Promise<ProxyXhrResponse> {
  if (!isAllowedSender(sender)) {
    return { ok: false, status: 0, responseText: '', error: '拒绝未授权来源的代理请求' };
  }

  const { method, url, headers, timeout, body } = message.payload;
  if (!isAllowedTargetUrl(url)) {
    return {
      ok: false,
      status: 0,
      responseText: '',
      error: `目标域名不在允许白名单内: ${url}`,
    };
  }

  const controller = new AbortController();
  const timeoutMs = Math.max(3000, Math.min(60000, timeout ?? 30000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let fetchBody: BodyInit | undefined;
    if (body?.kind === 'form-data') {
      fetchBody = reconstructFormData(body.entries);
    } else if (body?.kind === 'text') {
      fetchBody = body.value;
    }

    const targetHost = new URL(url).hostname.toLowerCase();
    const isNodeImage = targetHost === 'nodeimage.com' || targetHost.endsWith('.nodeimage.com');
    const res = await fetch(url, {
      method,
      headers,
      body: fetchBody,
      credentials: isNodeImage ? 'include' : 'omit',
      signal: controller.signal,
    });
    const responseText = await res.text();
    return { ok: true, status: res.status, responseText };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, status: 0, responseText: '', error: 'TIMEOUT' };
    }
    return {
      ok: false,
      status: 0,
      responseText: '',
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches & validates the user's NodeImage API Key using their browser session
 * cookies on `nodeimage.com`, used by Side Panel one-click key fetch & test.
 */
export async function handleNodeImageFetchKey(
  sender: chrome.runtime.MessageSender
): Promise<NodeImageFetchKeyResponse> {
  if (!isAllowedSender(sender)) {
    return { ok: false, status: 0, message: '拒绝未授权来源的图床请求' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(NODEIMAGE_API_KEY_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
      signal: controller.signal,
    });

    const text = await res.text();

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: res.status,
        message: '未检测到 NodeImage 登录态，请先打开 nodeimage.com 登录后重试',
      };
    }

    if (res.status >= 500) {
      return {
        ok: false,
        status: res.status,
        message: `NodeImage 服务返回 HTTP ${res.status}，请确认已在扩展管理页重新加载扩展`,
      };
    }

    let data: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('invalid');
      }
      data = parsed as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        status: res.status,
        message: `NodeImage 返回非 JSON 响应 (HTTP ${res.status})，请先访问 nodeimage.com 确认登录态`,
      };
    }

    const nested =
      data.data && typeof data.data === 'object' && !Array.isArray(data.data)
        ? (data.data as Record<string, unknown>)
        : undefined;
    const apiKey =
      (typeof data.api_key === 'string' && data.api_key.trim()) ||
      (typeof data.apiKey === 'string' && data.apiKey.trim()) ||
      (typeof nested?.api_key === 'string' && nested.api_key.trim()) ||
      (typeof nested?.apiKey === 'string' && nested.apiKey.trim()) ||
      '';

    if (!apiKey) {
      const serverMsg =
        (typeof data.message === 'string' && data.message) ||
        (typeof data.error === 'string' && data.error) ||
        '未能读取到 API Key，请前往 nodeimage.com 检查账号状态';
      return { ok: false, status: res.status, message: serverMsg };
    }

    return {
      ok: true,
      status: res.status,
      apiKey,
      message: '已成功从 NodeImage 获取并验证 API Key',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, status: 0, message: '连接 api.nodeimage.com 超时，请检查网络环境' };
    }
    return {
      ok: false,
      status: 0,
      message: `请求 NodeImage 失败：${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
