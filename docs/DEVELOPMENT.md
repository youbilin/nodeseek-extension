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
| `assets/stickers/` 新增或更新内置表情包 | 否 | 在上游运行 `npm run sticker:create` / `sticker:sync` 后，扩展运行 `npm run verify` 自动拷贝至 `dist/assets/stickers/`，Side Panel「表情包」页与 4 套主题自动识别 |
| 上游引入了新的 `GM_*` API | **是** | 在 `src/runtime/` 补充对应垫片并在 `prelude.ts` 注册 |

### 3.1 新增与更新内置表情包完整步骤

内置表情包统一采用 **目录即清单（`assets/stickers/<pack-id>/pack.json`）** 规范，维护只需在 `../nodeseek-ui` 执行 CLI 脚手架，油猴版与 Chrome 扩展版会自动保持同步：

```bash
cd ../nodeseek-ui

# 1. 查看当前所有内置表情包（张数、总体积、托管状态）
npm run sticker:list

# 2. 从本地文件夹一键新增内置表情包（自动拷图、可选顺序编号、生成 pack.json 并刷新清单）
npm run sticker:create -- capoo "猫猫虫咖波" --from="D:/Downloads/capoo" --rename-seq

# 3. 往已有内置包增删或替换图片后，重新扫描并更新清单
npm run sticker:sync

# 4. （可选）为某个内置包一键上传 NodeImage 加速直链写入 pack.json（原图仍永久保存在仓库，默认兜底 GitHub Raw + jsDelivr）
npm run sticker:upload -- capoo --api-key="你的NodeImageKey"
# 或在创建时直接追加 --upload-nodeimage
```

完成后回到扩展仓库重新构建/打包即可生效：

```bash
cd ../nodeseek-extension
npm run verify   # 更新 dist/（自动同步 assets/stickers/**）
npm run pack     # 如需生成最新 release/nodeseek-extension-v*.zip
```

> **目录规范说明**：
> - `pack-id` 仅允许 2~32 位小写字母、数字、连字符或下划线（如 `lulu18`、`capoo`）。
> - 支持格式：`png` / `jpg` / `jpeg` / `gif` / `webp` / `avif`，单张建议不超过 5MB。
> - `pack.json` 中若配置了 `hostedUrls` 映射，发帖将优先输出高速 NodeImage 直链；未配置时自动回退至 GitHub Raw + jsDelivr 镜像，扩展侧边栏与页内选择器始终走本地 `dist/assets/stickers/` 实现 0ms 预览。
> - 侧边栏「表情包」中导出的自定义表情离线 ZIP（含 `pack.json` + `images/`）与内置包格式兼容，解压后可直接转存为内置表情包。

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

- [ ] **Side Panel 唤起与四分区流转**：点击工具栏图标直接拉出右侧侧边栏；切换「主题 / 表情包 / 共同设置 / 扩展与备份」与各主题「⚙ 专属设置」下钻顺滑无报错，顶部状态条准确反映当前标签页状态。
- [ ] **首帧 Zero-FOUC 验证**：在深色模式下硬刷新 `https://www.nodeseek.com/` 与 `/post-*`，无原版白屏闪烁。
- [ ] **全主题互斥切换与防丢稿保护**：依次切换 4 套主题与原版 NodeSeek；在回复框有文字时切换，确认弹出防丢稿确认横幅而非直接刷新。
- [ ] **全量 0ms 双向热同步验证**：Side Panel 与任意 NodeSeek 标签页切换深浅色（含侧边栏自身界面）、修改过滤词、TG 壁纸、Claude Logo、上传自定义表情，均 0ms 无刷新实时生效且互不覆盖。
- [ ] **NodeImage 图床上传与诊断**：在侧边栏「共同设置」点击「一键自动获取 / 验证 Key」成功，在编辑器粘贴截图或侧边栏拖入本地表情包直传 NodeImage 无 500 报错。
- [ ] **表情包本地加速与离线 ZIP 备份**：内置表情包走 `chrome-extension://` 0ms 加载；自定义表情支持死链体检、打包导出离线 ZIP（含 `pack.json` + `images/` 原图）及三模式导入恢复。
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
