# NodeSeek Theme Suite 系统架构设计（Chrome MV3）

> 本文档定义 `nodeseek-extension` 的工程边界、Side Panel 统一偏好模型、运行时桥接契约与安全模型，确保在不修改上游 [`nodeseek-ui`](../../nodeseek-ui) 一行代码的前提下，实现原生 Chrome Manifest V3 扩展体验。

---

## 1. 核心架构原则

1. **上游零侵入（Zero-Diff Upstream）**：所有扩展适配代码完全隔离在 `nodeseek-extension` 仓库内。上游 `nodeseek-ui` 保持独立可发布的油猴 Monorepo 形态，`git status` 始终干净。
2. **Side Panel 唯一主控台 + 双向同步**：点击浏览器图标通过 `chrome.sidePanel` 直接在页面右侧展开 **NodeSeek Theme Studio**，同时保留页面内原生 `SettingsModal` 可用并与扩展存储实时双向对齐。
3. **偏好归属清晰二分**：共同偏好（过滤词、拉黑、图床、签到、去广告、阅读习惯、表情包等）在「共同设置」配一次全主题通用；各主题独有特性在对应主题卡片下钻单独配置。
4. **O(1) 单主题挂载与首帧零闪现（Zero-FOUC）**：任意时刻仅注册并加载用户选中的**唯一主题**，保证 `document_start` 首帧绘制前同步铺设主题底色护盾。
5. **默认安全与最小权限**：业务代码运行在 `ISOLATED` World，后台跨域代理强制执行发送方与域名白名单校验；登录、注册、找回密码及 Cloudflare Turnstile 路径在浏览器内核层直接排除。

---

## 2. 系统架构全景

```mermaid
flowchart TB
  subgraph Upstream["上游仓库 ../nodeseek-ui (只读)"]
    T["themes/*/theme.json + src/"]
    S["shared/ (prepaint / storage / api / hooks / router / categories)"]
    A["assets/stickers/"]
  end

  subgraph Build["扩展构建管线 (scripts/)"]
    D["discover-upstream.mjs"]
    B1["Shell Build (Vite ES Module: Side Panel + SW)"]
    B2["Theme Builder (Vite IIFE per Theme)"]
  end

  subgraph Runtime["Chrome Manifest V3 Runtime"]
    SP["Chrome Side Panel (主题画廊 + 专属下钻 / 共同设置 / 扩展与备份)"]
    SW["Background Service Worker"]
    Tab["NodeSeek Tab (ISOLATED World @ document_start)"]
  end

  T --> D
  S --> B1
  S --> B2
  A --> B1
  D --> B1
  D --> B2
  B1 -->|"manifest.json + background.js + sidepanel"| Runtime
  B2 -->|"dist/themes/<id>.js (含 prelude + 内联 CSS)"| Runtime

  SP <-->|"chrome.storage.local 双向同步 + runtime 消息"| SW
  SW -->|"chrome.scripting.registerContentScripts"| Tab
  Tab <-->|"NS_EXT_XHR (FormData 二进制代理)"| SW
```

---

## 3. 构建期架构：零侵入编译上游源码

### 3.1 只读上游发现（`scripts/discover-upstream.mjs`）

构建启动时，脚本自动定位 `../nodeseek-ui`（可通过 `NODESEEK_UI_DIR` 覆盖），解析：

- `themes/<id>/theme.json`：收集全部主题的 `id`、`displayName`、`version`、`description`、`runtime.colors`、`classPrefix`、`storagePrefix`、`entry` 及额外 `userscript.connect`。
- `shared/router/paths.ts`：静态提取 `DEFAULT_ORIGINS` 与 `EXCLUDED_PATHS`。
- `assets/stickers/`：定位官方动态表情包目录。

随后生成强类型文件 `src/shared/generated-catalog.ts` 供 Side Panel 与 Background 使用。

### 3.2 逐主题独立 IIFE 打包（`scripts/build-ext.mjs`）

Chrome MV3 经典内容脚本不允许顶层 ES `import` 语句，构建器为每个上游主题创建独立虚拟入口：

```ts
import '<extRoot>/src/runtime/prelude.ts';
import '<upstreamRoot>/themes/<id>/src/main.tsx';
```

并通过三项关键编译配置保证 100% 兼容：

1. **Preact 单实例去重**：将 `preact`、`preact/hooks`、`preact/jsx-runtime`、`preact/compat` 显式指向 `nodeseek-extension/node_modules/preact`。即使上游未执行 `npm install`（例如双仓 CI 环境），也可零报错构建且杜绝双 Preact Hooks 冲突。
2. **样式级联保序（`inlineThemeCssPlugin`，`enforce: 'post'`）**：在 Vite CSS 插件生成 `.css` 资产后将其内联为与上游 `build/theme-vite.ts` 完全一致的 `<style data-ns-theme-css="1">` 注入器，在 `<head>` 解析后自动提升至末尾，确保样式权重与油猴版 100% 一致。
3. **无侵入 Hook 桥接（`redirectUseThemeModePlugin`）**：通过 Vite `resolveId` 钩子将上游 `shared/hooks/useThemeMode.ts` 重定向至 `src/runtime/useThemeMode-bridge.ts`，赋予所有主题 0ms 无刷新响应 Side Panel 深浅色切换的能力。

---

## 4. 偏好二分模型与双通道存储同步

### 4.1 共同偏好 vs 主题专属偏好（`src/shared/preferences-store.ts`）

| 归属层 | 存储键 | 包含项 |
| :--- | :--- | :--- |
| **共同设置** | `ns_ext_shared_profile_v1` | 外观模式、去广告、隐藏推广/已出/已读、关键词过滤、本地拉黑、自动签到、NodeImage 图床、Lv7+ 扩展等级、Markdown 导出、折叠长代码、显示签名、低内存模式、测评报告缩放、未读轮询间隔、官方表情包开关 |
| **`apple-ui` 专属** | `ns_apple_settings_v1` | `primaryNavKeys`、`showTopBarLevel`、`postSheetExpanded`、`autoSplitReportTabs`、`reportDockWidth` |
| **`modern-board` 专属** | `ns_board_settings_v1` + `ns_ext_ls_mirror_v1` | 导轨折叠（`ns_board_rail_collapsed_v2`）、讨论流宽度（`ns_board_stream_w_v2`）、主导航与测评 ReportDock |
| **`tg` 专属** | `ns_ext_ls_mirror_v1` | 涂鸦壁纸（`ns_tg_wallpaper_v1`）、气泡右对齐（`ns_tg_align_me_v1`）、列表宽度（`ns_tg_list_w_v1`） |
| **`claude-code` 专属** | `ns_claude_code_prefs_v1` | Logo 工坊（6 模式/自定义图/文字/色值/标题/徽标）、衬线体、紧凑列表、字号、Artifact 默认收起、侧栏与副屏宽度 |
| **跨主题用户资产** | `ns_ext_shared_*`（可开关） | 已读记录（`*_read_map_v1`）、阅读历史（`*_history_v1`）、草稿（`*_drafts_v1`）、今日签到（`*_checkin_date_v1`） |

### 4.2 双层 `GM_*` 垫片（`src/runtime/gm-storage-shim.ts`）

- **同步快路径**：`document_start` 启动瞬间从页面 `localStorage` 镜像（`__ns_ext_gm__:*`）读取并缓存至内存 `Map`，保障 `prepaint.ts` 同步调用 `loadSettings()` 零阻塞、零 FOUC。
- **权威同步层**：读写同时落盘 `chrome.storage.local` 并监听 `chrome.storage.onChanged`。当用户在页面内 `SettingsModal` 修改共同项时，自动回写 `ns_ext_shared_profile_v1` 并即时刷新 Side Panel 状态。

### 4.3 `localStorage` 双向镜像桥（`src/runtime/local-storage-bridge.ts`）

上游 `modern-board` 与 `tg` 直接通过 `window.localStorage` 读写上述 5 个布局与壁纸键。为实现零侵入双向同步：

1. 在 `prelude.ts` 的 `document_start` 阶段（早于上游 `App.tsx` 挂载）将 `chrome.storage.local[ns_ext_ls_mirror_v1]` 同步回写至页面 `localStorage`。
2. 仅在扩展专属的 `ISOLATED` World 内轻量包装 `Storage.prototype.setItem`，只对白名单内的 5 个键拦截回写到 `chrome.storage.local`（完全不影响页面 `MAIN` World），实现页内拖拽/切换壁纸与 Side Panel 的双向一致。

---

## 5. 运行时控制流与安全边界

### 5.1 动态单主题注入与分层生效（`src/background/script-manager.ts`）

- Service Worker 通过 `chrome.scripting.registerContentScripts` 维护唯一槽位 `ns-ext-active-theme`（`runAt: 'document_start'`、`world: 'ISOLATED'`、`persistAcrossSessions: true`、`excludeMatches` 对齐上游 `EXCLUDED_PATHS`）。
- **深浅色模式**：通过 `NS_EXT_APPLY_COLOR_MODE` 广播至所有已打开的 NodeSeek 标签页，0ms 无刷新实时切换。
- **主题切换 / 其他偏好应用**：仅针对**当前聚焦的 NodeSeek 标签页**执行防丢稿检测（`NS_EXT_CHECK_DIRTY_COMPOSER`），无未提交输入时安全刷新生效；后台其他 NodeSeek 标签页保持静默，下次刷新自动应用。

```mermaid
sequenceDiagram
  participant U as 用户 (Side Panel)
  participant SW as Service Worker
  participant Tab as 当前聚焦 NodeSeek 标签页

  U->>SW: NS_EXT_SWITCH_THEME 或 NS_EXT_RELOAD_ACTIVE_TAB
  SW->>SW: 持久化状态 + syncRegisteredThemeScript
  SW->>Tab: NS_EXT_CHECK_DIRTY_COMPOSER
  alt 检测到未提交输入框且未强制刷新
    Tab-->>SW: { dirty: true, reason }
    SW-->>U: { ok: true, blockedByDirtyComposer: true }
    U->>U: 展示确认横幅（仍然刷新 / 稍后手动刷新）
  else 无未提交输入或用户确认刷新
    Tab-->>SW: { dirty: false }
    SW->>Tab: chrome.tabs.reload(activeTab.id)
    SW-->>U: { ok: true, reloadedTabId }
  end
```

### 5.2 `ISOLATED` World、二进制图床代理与表情本地化

- **安全隔离**：主题运行在 `ISOLATED` World，上游全仓仅访问 `window.__config__`，通过 `installEarlyConfigCapture()` 从共享 DOM 捕获 `<script id="temp-script">` 即可完整恢复登录态与帖子数据。
- **NodeImage 代理与 DNR 规则（`gm-xhr-shim.ts` + `xhr-proxy.ts` + `dnr-nodeimage.json`）**：Content 侧将 `FormData` 中的 `File`/`Blob` 转为 Base64 结构化条目发往后台；Service Worker 严格校验 `sender.id`、来源（NodeSeek 标签页或本扩展侧边栏）与目标 `https:` 主机白名单后重建 `FormData` 并携带 `credentials: 'include'` 发起请求。同时通过 `declarativeNetRequestWithHostAccess` 静态规则剥离发往 `api.nodeimage.com` 的 `Origin: chrome-extension://<id>` 请求头，彻底避免服务端 Express CORS 中间件返回 HTTP 500。
- **本地表情包**：构建期将 `../nodeseek-ui/assets/stickers/**` 纳入 `web_accessible_resources`（仅限 `nodeseek.com`），`prelude.ts` 设置 `window.__NS_STICKER_ASSET_BASE__` 实现面板 0ms 本地预览。

---

## 6. Manifest V3 权限最小化矩阵

| 声明项 | 值 | 必要性说明 |
| :--- | :--- | :--- |
| `permissions` | `storage` | 保存扩展状态、共同偏好、各主题专属设置与备份数据 |
| `permissions` | `scripting` | 动态注册与注销唯一激活主题的 `document_start` 脚本 |
| `permissions` | `sidePanel` | 在浏览器侧边栏承载 NodeSeek Theme Studio 统一工作台 |
| `permissions` | `alarms` | 可选未读通知角标低频轮询（最小间隔 3 分钟，默认关闭） |
| `permissions` | `declarativeNetRequestWithHostAccess` | 剥离后台发往 `api.nodeimage.com` 的 `chrome-extension://` Origin 头（基于已有 `host_permissions`，无额外安装警告） |
| `host_permissions` | `https://www.nodeseek.com/*`, `https://nodeseek.com/*` | 在目标社区站点注入主题界面 |
| `host_permissions` | `https://api.nodeimage.com/*`, `https://www.nodeimage.com/*`, `https://nodeimage.com/*` | 对齐油猴 `@connect`，支持图床自动获取 Key 与粘贴传图 |

> **显式拒绝申请的宽泛权限**：不申请 `tabs`、`cookies`、`webRequest`、`history`、`<all_urls>`。
