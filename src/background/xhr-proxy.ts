/* ==========================================================================
   Allowlist-Guarded Cross-Origin XHR Proxy (Background Service Worker)

   Handles `GM_xmlhttpRequest` calls from upstream `shared/services/nodeimage.ts`:
     - Validates sender identity & NodeSeek tab origin
     - Strictly enforces target hostname allowlist (derived from upstream
       `DEFAULT_CONNECT` + theme `userscript.connect`)
     - Reconstructs binary `FormData` + `File` entries cleanly
     - Executes `fetch(..., { credentials: 'include' })` so NodeImage auto
       API-key discovery and clipboard image upload achieve 100% parity
   ========================================================================== */

import { UPSTREAM_CONNECT_HOSTS, UPSTREAM_ORIGINS } from '../shared/generated-catalog';
import type {
  ProxyXhrRequestMessage,
  ProxyXhrResponse,
  SerializedFormEntry,
} from '../shared/protocol';

const ALLOWED_HOSTS = new Set(UPSTREAM_CONNECT_HOSTS.map((h) => h.toLowerCase()));

function isAllowedSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  const tabUrl = sender.tab?.url || sender.url || '';
  return UPSTREAM_ORIGINS.some((origin) => tabUrl.startsWith(origin));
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

    const res = await fetch(url, {
      method,
      headers,
      body: fetchBody,
      credentials: 'include',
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
