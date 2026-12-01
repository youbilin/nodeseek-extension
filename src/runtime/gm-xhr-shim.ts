/* ==========================================================================
   `GM_xmlhttpRequest` Shim with Binary `FormData` Serialization

   Bridges cross-origin requests (specifically `shared/services/nodeimage.ts`
   API key auto-fetch and clipboard image uploads) from the ISOLATED content
   script to the MV3 Background Service Worker (`background/xhr-proxy.ts`).
   ========================================================================== */

import type {
  ProxyXhrRequestMessage,
  ProxyXhrResponse,
  SerializedFormEntry,
} from '../shared/protocol';

interface GmRequestDetails {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  data?: FormData | string;
  timeout?: number;
  onload?: (res: { status: number; responseText: string }) => void;
  onerror?: (err: unknown) => void;
  ontimeout?: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024;

async function serializeFormData(fd: FormData): Promise<SerializedFormEntry[]> {
  const entries: SerializedFormEntry[] = [];
  for (const [name, value] of fd.entries()) {
    if (typeof value === 'string') {
      entries.push({ kind: 'text', name, value });
    } else {
      if (value.size > MAX_SINGLE_FILE_BYTES) {
        throw new Error('图片体积超过 20MB 限制，请压缩后再上传');
      }
      const buf = await value.arrayBuffer();
      entries.push({
        kind: 'file',
        name,
        filename: value instanceof File && value.name ? value.name : 'upload.bin',
        mimeType: value.type || 'application/octet-stream',
        base64: arrayBufferToBase64(buf),
      });
    }
  }
  return entries;
}

export function installGmXhrShim(): void {
  const g = globalThis as Record<string, unknown>;

  g.GM_xmlhttpRequest = (details: GmRequestDetails): void => {
    void (async () => {
      try {
        let body: ProxyXhrRequestMessage['payload']['body'];
        if (details.data instanceof FormData) {
          body = {
            kind: 'form-data',
            entries: await serializeFormData(details.data),
          };
        } else if (typeof details.data === 'string') {
          body = { kind: 'text', value: details.data };
        }

        const message: ProxyXhrRequestMessage = {
          type: 'NS_EXT_XHR',
          payload: {
            method: details.method,
            url: details.url,
            headers: details.headers,
            timeout: details.timeout,
            body,
          },
        };

        const response = (await chrome.runtime.sendMessage(message)) as
          | ProxyXhrResponse
          | undefined;

        if (!response) {
          details.onerror?.(new Error('扩展后台代理无响应'));
          return;
        }
        if (!response.ok) {
          if (response.error === 'TIMEOUT' && details.ontimeout) {
            details.ontimeout();
          } else {
            details.onerror?.(new Error(response.error || '跨域请求失败'));
          }
          return;
        }
        details.onload?.({
          status: response.status,
          responseText: response.responseText,
        });
      } catch (err) {
        details.onerror?.(err);
      }
    })();
  };
}
