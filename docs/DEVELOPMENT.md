# NodeSeek Theme Suite 开发与发布指南

> 本文档面向本扩展的开发者与维护者，覆盖本地双仓联调、Side Panel 偏好中心二次开发、上游主题自动同步、真机 QA 回归清单以及 Chrome Web Store 打包发布流程。
> 如需了解底层机制，请先阅读 **[系统架构设计文档（ARCHITECTURE.md）](ARCHITECTURE.md)**。

---

## 1. 开发环境准备

### 前置条件

- **Node.js >= 20**（推荐 22 LTS 或更高）
- **npm >= 10**
- Chromium 系浏览器（Chrome 116+ / Edge / Brave / Arc，需支持 `chrome.sidePanel`）

### 推荐双仓目录布局

```text
<your-workspace>/
├── nodeseek-ui/          # 上游油猴主题仓库（git clone https://github.com/youbilin/nodeseek-theme.git nodeseek-ui）
└── nodeseek-extension/   # 本扩展仓库
```

如果上游仓库路径不同，运行命令前设置环境变量即可：

```powershell
# Windows PowerShell
$env:NODESEEK_UI_DIR = "D:\path\to\nodeseek-ui"
npm run verify
```

```bash
# macOS / Linux
NODESEEK_UI_DIR=/path/to/nodeseek-ui npm run verify
```

---

## 2. 日常开发与真机联调工作流

### 2.1 初始化与首次构建

```bash
cd nodeseek-extension
npm install
npm run upstream:list   # 确认成功扫描到上游主题列表
npm run verify          # 执行类型检查与全量构建
```

构建成功后，`dist/` 应包含：

- `dist/manifest.json`
- `dist/background.js`
- `dist/sidepanel/index.html` 与 `dist/assets/*`
- `dist/themes/<theme-id>.js`（每个上游主题各一个含内联保序 CSS 的独立 IIFE）
- `dist/icons/*.png` 与 `dist/assets/stickers/**`

### 2.2 加载进 Chrome 并启动双仓监听

1. 打开 `chrome://extensions`，开启 **开发者模式**，点击 **加载已解压的扩展程序** 选择 `nodeseek-extension/dist/`。
2. 终端运行监听模式：

```bash
npm run dev
```

`scripts/dev-watch.mjs` 会同时监听 `nodeseek-extension/src/**`、`../nodeseek-ui/shared/**` 与 `../nodeseek-ui/themes/**`，任意保存自动增量重编 `dist/`。

### 2.3 Chrome 调试技巧

- **调试 Side Panel 面板**：打开右侧 **NodeSeek Theme Studio** 侧边栏，在面板空白处右键 -> **检查（Inspect）**。
- **查看 Service Worker 日志**：在 `chrome://extensions` 点击 **检查视图：Service Worker**，检查动态脚本注册、`xhr-proxy` 与 `alarms` 日志。
- **调试内容脚本**：在 NodeSeek 页面按 `F12` -> `Sources` -> `Content scripts` -> `NodeSeek Theme Suite` -> `themes/<id>.js`。
- **仅重编单个主题（加速调试）**：

```bash
node scripts/build-ext.mjs --theme=apple-ui
```

---

## 3. 上游同步规范（零修改维护指南）

本扩展被设计为**零耦合追随上游 `nodeseek-ui`**：

| 上游发生的变更 | 扩展侧是否需要改代码 | 操作步骤 |
| :--- | :---: | :--- |
| 修复现有主题 Bug 或更新视觉样式 | 否 | 上游 `git pull` -> 扩展运行 `npm run build` |
| 通过 `npm run theme:create` 新增主题 | 否 | 自动发现并展示在 Side Panel 画廊，继承全部「共同设置」；若需专属配置项，在 `ThemeDetailPanel.tsx` 补充表单即可 |
| `shared/router/paths.ts` 新增登录/排除路由 | 否 | 构建期自动更新 `UPSTREAM_EXCLUDED_PATHS` 与动态脚本 `excludeMatches` |
| `theme.json` 新增 `userscript.connect` 域名 | 否 | 构建期自动追加至 `manifest.json` 的 `host_permissions` 与 `xhr-proxy.ts` 白名单 |
| `assets/stickers/` 新增官方表情组 | 否 | 构建期自动拷贝至 `dist/assets/stickers/`，Side Panel 表情开关同步自动识别 |
| 上游引入了新的 `GM_*` API | **是** | 在 `src/runtime/` 补充对应垫片并在 `prelude.ts` 注册 |

> **硬性红线**：任何情况下都不应为了兼容扩展而反向修改 `../nodeseek-ui` 内的文件。

---

## 4. 扩展功能二次开发约定

### 4.1 新增「共同设置」字段

1. 若字段属于上游 `ThemeBaseSettings`，将其字段名加入 [`src/shared/preferences-store.ts`](../src/shared/preferences-store.ts) 的 `SHARED_SETTINGS_FIELDS` 与 `DEFAULT_SHARED_PROFILE`。
2. 在 [`src/sidepanel/components/SharedPrefsTab.tsx`](../src/sidepanel/components/SharedPrefsTab.tsx) 补充对应控件。
3. 无需修改 `gm-storage-shim.ts`——它会自动基于 `SHARED_SETTINGS_FIELDS` 与所有主题双向合并。

### 4.2 新增单个主题的「专属设置」

- 若该主题使用上游 `GM_*` / `readNamespacedValue` 存储：直接在 [`src/shared/preferences-store.ts`](../src/shared/preferences-store.ts) 定义类型与读写辅助函数，并在 [`src/sidepanel/components/ThemeDetailPanel.tsx`](../src/sidepanel/components/ThemeDetailPanel.tsx) 为对应 `theme.id` 增加配置区块。
- 若该主题直接读写 `window.localStorage`：将键名加入 `preferences-store.ts` 的 `BRIDGED_LS_KEYS`，`src/runtime/local-storage-bridge.ts` 会自动完成 `document_start` 预灌与页内写入反向同步。

### 4.3 新增消息协议

所有 Content Script、Service Worker 与 Side Panel 之间的消息必须先在 [`src/shared/protocol.ts`](../src/shared/protocol.ts) 定义强类型联合，统一使用 `NS_EXT_*` 前缀。

---

## 5. 发布前 QA 回归清单

### 5.1 自动化检查

- [ ] `npm run verify`（`typecheck` + `build`）零错误通过。
- [ ] 在上游目录执行 `git -C ../nodeseek-ui status`，确认输出 **nothing to commit, working tree clean**。
- [ ] 检查 `dist/manifest.json`，确认版本号与 `package.json` 一致且权限未异常扩张。

### 5.2 真机浏览器验收

- [ ] **Side Panel 唤起与三分区流转**：点击工具栏图标直接拉出右侧侧边栏；切换「主题 / 共同设置 / 扩展与备份」与各主题「⚙ 专属设置」下钻顺滑无报错。
- [ ] **首帧 Zero-FOUC 验证**：在深色模式下硬刷新 `https://www.nodeseek.com/` 与 `/post-*`，无原版白屏闪烁。
- [ ] **全主题互斥切换与防丢稿保护**：依次切换 4 套主题与原版 NodeSeek；在回复框有文字时切换，确认弹出防丢稿确认横幅而非直接刷新。
- [ ] **分层生效验证**：Side Panel 切深浅色 0ms 无刷新实时生效；修改过滤词/TG 壁纸/Claude Logo 后底部出现「应用并刷新当前页」条，点击刷新后准确生效。
- [ ] **双向同步验证**：在 NodeSeek 页面内打开主题原生 `SettingsModal` 修改关键词过滤或 TG 壁纸，确认 Side Panel 实时反映最新状态。
- [ ] **NodeImage 图床上传**：在编辑器粘贴截图，确认 `xhr-proxy.ts` 正确完成 `FormData` 二进制上传与自动获取 API Key。
- [ ] **本地表情包加速**：打开表情面板，确认 `lulu18/*.gif` 走 `chrome-extension://` 本地加载，发帖输出公网链接。
- [ ] **安全排除边界**：访问 `/signIn.html`、`/register.html` 及 Cloudflare Turnstile 页面，确认扩展零注入。

---

## 6. CI 自动化与 Chrome Web Store 发布

### 6.1 GitHub Actions 双仓构建

仓库内置 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)：
- 同时检出 `nodeseek-extension` 与上游 `youbilin/nodeseek-theme`（挂载到同级 `nodeseek-ui` 目录）。
- 仅在 `nodeseek-extension` 安装依赖（Preact 别名去重保证上游无需 `npm install`）。
- 自动执行 `npm run verify` 与 `npm run pack`，上传 `release/nodeseek-extension-v*.zip` Artifact。

### 6.2 打包与 Chrome Web Store 提审要点

1. 更新 `package.json` 的 `version`。
2. 执行 `npm run pack` 生成 `release/nodeseek-extension-v<version>.zip`。
3. 隐私与权限申明要点：
   - **Single Purpose**：为 `nodeseek.com` 提供多套视觉主题切换与统一偏好管理工作台。
   - **`storage`**：仅本地保存偏好、过滤规则与阅读记录，不上传任何开发者服务器。
   - **`scripting`**：按用户选择在 `nodeseek.com` 动态注册唯一主题脚本。
   - **`sidePanel`**：提供侧边栏主题切换与偏好配置界面。
   - **`alarms`**：仅在用户手动开启后低频轮询 NodeSeek 官方未读接口。
   - **`host_permissions`**：严格限定在 `nodeseek.com` 与官方配套图床 `nodeimage.com`，无远程执行代码。
