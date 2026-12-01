# Privacy Policy / 隐私权政策 — NodeSeek Theme Suite

_Last updated: 2026-12-02_

## English

**NodeSeek Theme Suite** ("the Extension") is an open-source Chrome Manifest V3 browser extension designed exclusively to enhance the user interface and reading experience on [nodeseek.com](https://www.nodeseek.com/). We respect your privacy and adhere to strict data-minimization principles.

### 1. Data Collection
- **We do NOT collect, store, sell, or transmit any personal data, browsing history, credentials, or analytics to any developer-controlled or third-party server.**
- The Extension contains **no** telemetry, **no** tracking scripts, **no** third-party analytics, and **no** remote code execution.

### 2. Local Storage Only
All user preferences and assets are stored **strictly locally** inside your browser (`chrome.storage.local`, page `localStorage`, and extension-origin `IndexedDB`):
- Active theme selection, light/dark mode, and per-theme layout settings
- Local keyword filter rules and local blocked-user lists
- Reading history, read-post markers, reply drafts, and daily check-in status
- Optional NodeImage API key (if configured by the user) and local lossless custom sticker backups

You can export or clear your local settings at any time inside the Extension's Side Panel (**Extension & Backup / 扩展与备份**).

### 3. Network Requests & Host Permissions
The Extension communicates **only** with official services required for user-initiated features:
- `https://www.nodeseek.com` & `https://nodeseek.com`: Used to render the selected theme UI, synchronize reading/posting actions, and (only if explicitly enabled by the user) poll official unread notification counts. Authentication pages (`/signIn.html`, `/register.html`, etc.) are explicitly excluded from script injection.
- `https://api.nodeimage.com` & `https://*.nodeimage.com`: NodeSeek's official companion image host, contacted **only** when the user manually uploads/pastes an image or clicks to verify/fetch their NodeImage API key.

### 4. Contact & Source Code
The Extension is open source under the MIT License. If you have any privacy questions, please open an issue at:
- https://github.com/youbilin/nodeseek-extension/issues

---

## 简体中文

**NodeSeek Theme Suite**（以下简称「本扩展」）是一款专为 [nodeseek.com](https://www.nodeseek.com/) 打造的开源 Chrome Manifest V3 浏览器扩展。我们高度重视您的隐私，坚持「全本地运行、零数据收集」原则。

### 1. 不收集任何个人数据
- 本扩展**不会**向开发者服务器或任何第三方收集、上传、出售您的个人身份信息、浏览记录、账号凭据或使用统计。
- 本扩展不包含任何统计埋点、广告追踪脚本或远程动态执行代码。

### 2. 全部数据仅本地存储
您的所有偏好与个人数据均**仅保存在本地浏览器**（`chrome.storage.local`、页面 `localStorage` 与扩展独立 `IndexedDB`）中：
- 激活主题、深浅色外观与各主题专属布局配置
- 本地关键词/正则过滤规则与本地屏蔽用户名单
- 已读记录、阅读历史、回复草稿与每日签到状态
- 可选的 NodeImage 图床 API Key 与本地自定义表情原图备份库

您可随时在侧边栏「扩展与备份」中导出、恢复或重置本地数据。

### 3. 网络请求与域名权限边界
本扩展仅在必要时访问以下官方域名：
- `nodeseek.com` / `www.nodeseek.com`：用于渲染所选主题界面、响应用户在社区内的正常浏览/互动操作，以及在用户**主动开启**「后台未读角标」后低频查询官方未读消息数。登录、注册及安全验证页面已强制排除、零注入。
- `nodeimage.com` / `api.nodeimage.com`：NodeSeek 官方配套图床，**仅在用户主动粘贴/上传图片、或点击一键获取/验证 API Key 时**发起请求。

### 4. 开源与联系方式
本扩展基于 MIT 协议开源，如有任何隐私相关疑问，请通过 GitHub Issues 联系我们：
- https://github.com/youbilin/nodeseek-extension/issues
