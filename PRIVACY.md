# Privacy Policy / 隐私权政策 — NodeSeek Theme Suite

_Last updated: 2026-12-02_

## English

**NodeSeek Theme Suite** ("the Extension") is an open-source Chrome Manifest V3 browser extension designed exclusively to enhance the user interface and reading experience on [nodeseek.com](https://www.nodeseek.com/). We respect your privacy and adhere to strict data-minimization principles.

### 1. Data Collection
- **We do NOT collect, store, sell, or transmit any personal data, browsing history, credentials, or analytics to any developer-controlled or third-party analytics server.**
- The Extension contains **no** telemetry, **no** tracking scripts, **no** third-party ads/analytics, and **no** remote code execution.

### 2. Local Storage & Optional User-Initiated Sync
By default, all preferences and assets are stored **strictly locally** inside your browser (`chrome.storage.local`, page `localStorage`, and extension-origin `IndexedDB`):
- Active theme selection, light/dark mode, and per-theme layout settings
- Keyword highlight rules, keyword filter rules, local blocked-user lists, user notes/reputation tags, pinned DM contacts, and keyword radar watchlists
- Reading history, read-post markers, reply drafts, and daily check-in status
- Optional NodeImage API key (if configured by the user) and local lossless custom sticker backups

**Optional synchronization features (disabled by default):**
- **Chrome Account Sync (`chrome.storage.sync`)**: Only if explicitly enabled or triggered by the user, lightweight preference profiles are synced via Chrome's built-in browser sync.
- **WebDAV Backup**: Only if the user explicitly configures their own WebDAV server URL and credentials, the Extension requests dynamic host permission (`optional_host_permissions`) solely for that user-specified origin to upload/download JSON backups. WebDAV credentials remain strictly local and are excluded from exported JSON backups.

### 3. Permissions & Network Boundaries
The Extension communicates **only** with services required for user-initiated features:
- `https://www.nodeseek.com` & `https://nodeseek.com`: Renders the selected theme UI or lightweight native enhancements, fetches user registration metadata on demand, and (only if explicitly enabled by the user) polls official unread counts or `/rss.xml` for desktop keyword alerts (`notifications`). Authentication pages (`/signIn.html`, `/register.html`, etc.) are explicitly excluded from script injection.
- `https://api.nodeimage.com` & `https://*.nodeimage.com`: NodeSeek's official companion image host, contacted **only** when the user manually uploads/pastes an image or clicks to verify/fetch their NodeImage API key.
- Read-only public moderation ruling index service (`nsrule.bulo.top`): Contacted **only** on demand when the user explicitly clicks the "管理记录" button or searches moderation logs; sends only the queried public UID/username/keyword with **zero** cookies or credentials (`credentials: 'omit'`).
- `https://open.er-api.com` (opt-in dynamic permission): Contacted **only** if the user manually clicks "Refresh Reference FX Rates" inside the VPS residual value calculator and approves the browser permission prompt. Never contacted automatically.
- `contextMenus`: Scoped strictly to `nodeseek.com` pages (`documentUrlPatterns`) to add right-click selection shortcuts.

### 4. Contact & Source Code
The Extension is open source under the MIT License. If you have any privacy questions, please open an issue at:
- https://github.com/youbilin/nodeseek-extension/issues

---

## 简体中文

**NodeSeek Theme Suite**（以下简称「本扩展」）是一款专为 [nodeseek.com](https://www.nodeseek.com/) 打造的开源 Chrome Manifest V3 浏览器扩展。我们高度重视您的隐私，坚持「默认纯本地运行、零开发者服务器收集」原则。

### 1. 不收集任何个人数据
- 本扩展**不会**向开发者服务器或任何第三方数据分析平台收集、上传、出售您的个人身份信息、浏览记录、账号凭据或使用统计。
- 本扩展不包含任何统计埋点、广告追踪脚本或远程动态执行代码。

### 2. 本地存储与可选的自主同步
默认情况下，您的所有偏好与数据均**仅保存在本地浏览器**（`chrome.storage.local`、页面 `localStorage` 与扩展独立 `IndexedDB`）中：
- 激活主题、深浅色外观与各主题专属布局配置
- 关键词高亮、关键词屏蔽、本地拉黑名单、用户备注标签、私信置顶列表与监控关键词
- 已读记录、阅读历史、回复草稿与每日签到状态
- 可选的 NodeImage 图床 API Key 与本地自定义表情原图备份库

**可选同步与云备份能力（默认关闭，完全由用户主动触发）：**
- **Chrome 账号同步（`chrome.storage.sync`）**：仅当您主动开启或手动点击推送/拉取时，才通过浏览器内置同步机制在您的同账号设备间同步轻量核心偏好。
- **WebDAV 云备份**：仅当您主动填写个人 WebDAV 服务器并点击测试/上传/拉取时，才通过 `optional_host_permissions` 按需申请该单一域名权限；WebDAV 密码仅存本机，并在导出 JSON 备份时自动脱敏剔除。

### 3. 权限与网络请求边界
- `nodeseek.com` / `www.nodeseek.com`：用于渲染所选主题或原版轻量增强功能，以及在您**主动开启**「后台未读角标」或「关键词监控雷达」后低频查询官方未读接口或 `/rss.xml` 并推送桌面通知（`notifications`）。登录、注册及安全验证页面已强制排除、零注入。
- `nodeimage.com` / `api.nodeimage.com`：NodeSeek 官方配套图床，**仅在用户主动粘贴/上传图片、或点击一键获取/验证 API Key 时**发起请求。
- 只读公开管理记录索引服务（`nsrule.bulo.top`）：**仅在用户主动点击「管理记录」按钮或在管理记录页检索时**发起只读查询，仅传递所查询的公开目标 UID/用户名/关键词，**不附带任何 Cookie 或个人凭据**（`credentials: 'omit'`）。
- `open.er-api.com`（按需动态授权）：**仅当用户在剩余价值计算器中手动点击「刷新参考汇率」并同意浏览器授权后**发起一次公开汇率查询并缓存本地，默认零请求。
- `contextMenus`：严格限定仅在 `nodeseek.com` 页面生效，提供划词右键快捷高亮、屏蔽与置顶操作。

### 4. 开源与联系方式
本扩展基于 MIT 协议开源，如有任何隐私相关疑问，请通过 GitHub Issues 联系我们：
- https://github.com/youbilin/nodeseek-extension/issues
