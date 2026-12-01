# NodeSeek Theme Suite — Chrome Extension (MV3)

> **面向 [NodeSeek](https://www.nodeseek.com/) 的全合一 Chrome Manifest V3 浏览器扩展与侧边栏主题工作台**
> 零侵入复用 [`nodeseek-ui`](../nodeseek-ui) 全部主题源码 · Chrome Side Panel 统一偏好中心 · `document_start` 首帧零闪现 · 原生图床跨域上传 · 本地表情包加速

---

## 核心特性

- **开箱即用，免装油猴**：一次安装即集成上游全套官方主题（当前包含 `apple-ui`、`modern-board`、`tg`、`claude-code`），彻底消除多脚本并存冲突。
- **Chrome Side Panel 统一偏好工作台**：点击工具栏图标直接拉出右侧 **NodeSeek Theme Studio**，边浏览社区边切换主题与调节偏好：
  - **主题画廊 + 单主题下钻定制**：点击主题卡片即刻切换；点击卡片右侧 **「⚙」** 按钮可提前或随时配置该主题独有特性（Apple UI 顶栏导航与抽屉、Modern Board 导轨与分栏宽度、TG 涂鸦壁纸与气泡对齐、Claude Code Logo 工坊与排版字号）。
  - **共同设置集中管理**：过滤词/正则、本地屏蔽用户、去广告、自动签到、NodeImage 图床、阅读体验与官方表情包配一次全主题通用，且与页面内原有设置弹窗实时双向同步。
- **上游零侵入自动追随**：构建期只读扫描 `../nodeseek-ui/themes/*/theme.json` 与 `shared/router/paths.ts`。上游新增主题、更新版本或追加排除路径后，扩展无需修改业务代码，重新构建即自动同步。
- **O(1) 单主题动态挂载与 Zero-FOUC**：借助 MV3 `chrome.scripting.registerContentScripts`（`persistAcrossSessions: true`），任意时刻仅向 NodeSeek 页面注册并注入当前选中的唯一主题，即使 Service Worker 休眠依然保持 `document_start` 首帧零闪现。
- **全量 0ms 热同步 + 防丢稿安全切换**：外观深浅色、全部共同偏好与主题专属布局项均支持 0ms 无刷新实时热同步（侧边栏自身同步切换深浅色）；主题切换与批量刷新自动检测并跳过正在输入的编辑框，防止丢稿。
- **100% 还原 NodeImage 图床与本地表情包**：通过 `declarativeNetRequestWithHostAccess` 剥离扩展 Origin 头并配合后台白名单代理，支持粘贴截图秒传与侧边栏一键获取/验证 API Key；官方表情包打包至扩展本地，面板预览 0ms 加载。

---

## 目录要求与快速开始

本仓库默认与上游 `nodeseek-ui` 以兄弟目录形式放置（不修改上游任何文件）：

```text
workspace/
├── nodeseek-ui/         # 上游主题源码仓库（只读，无需修改）
└── nodeseek-extension/  # 本仓库（Chrome MV3 扩展）
```

> 如上游仓库不在 `../nodeseek-ui`，可通过环境变量 `NODESEEK_UI_DIR=/path/to/nodeseek-ui` 指定。

### 安装与构建

环境要求：**Node.js >= 20**、**npm >= 10**。

```bash
cd nodeseek-extension
npm install

# 1. 查看自动发现的上游主题与路由契约
npm run upstream:list

# 2. 类型检查 + 全量构建到 dist/
npm run verify

# 3. 本地开发监听（同时监听本仓库 src 与上游 shared/themes）
npm run dev

# 4. 生成可上传 Chrome Web Store / GitHub Release 的 zip 包
npm run pack
```

### 加载到 Chrome / Edge 调试

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启右上角 **开发者模式（Developer mode）**。
3. 点击 **加载已解压的扩展程序（Load unpacked）**，选择本仓库的 `dist/` 目录。
4. 打开 [https://www.nodeseek.com/](https://www.nodeseek.com/)，点击浏览器工具栏扩展图标即可在右侧展开 **NodeSeek Theme Studio** 侧边栏。

---

## 工程命令一览

| 命令 | 作用 |
| :--- | :--- |
| `npm run upstream:list` | 以只读表格展示自动发现的上游主题、域名、排除路径与图床白名单 |
| `npm run upstream:json` | 以 JSON 格式输出上游发现结果（供脚本/CI 使用） |
| `npm run dev` | 同时监听扩展 `src/` 与上游 `shared/`、`themes/`，变更后自动增量重编 `dist/` |
| `npm run typecheck` | 重新生成目录元数据并执行严格 TypeScript 类型检查（`tsc --noEmit`） |
| `npm run build` | 构建扩展壳层（Side Panel / SW）与全部上游主题独立 IIFE 包，生成 `dist/manifest.json` |
| `npm run verify` | CI 同款完整校验：`typecheck` + `build` |
| `npm run pack` | 构建并将 `dist/` 打包至 `release/nodeseek-extension-v<version>.zip` |

---

## 仓库结构

```text
nodeseek-extension/
├── .github/workflows/ci.yml        # 双仓检出 CI（自动拉取 nodeseek-ui 校验与打包）
├── docs/
│   ├── ARCHITECTURE.md             # MV3 架构、Side Panel 偏好二分模型、双层存储与安全契约
│   └── DEVELOPMENT.md              # 日常开发联调、上游同步、回归验证与上架指南
├── public/icons/                   # 16 / 32 / 48 / 128 扩展图标
├── scripts/
│   ├── discover-upstream.mjs       # 只读上游扫描器（零硬编码发现主题与路由契约）
│   ├── build-ext.mjs               # 多产物编排构建器（Side Panel / SW + 逐主题 IIFE + CSS 保序）
│   ├── dev-watch.mjs               # 双仓联动文件监听构建脚本
│   └── pack-zip.mjs                # 生产包归档脚本
└── src/
    ├── shared/
    │   ├── ext-settings.ts         # 扩展级状态 Schema（总开关 / 激活主题 / 跨主题资产同步 / 角标）
    │   ├── preferences-store.ts    # 共同偏好与各主题专属偏好的清晰二分存储层
    │   ├── generated-catalog.ts    # 构建期生成的上游主题注册表（gitignore）
    │   └── protocol.ts             # Content / SW / Side Panel 强类型消息协议
    ├── runtime/                    # 零侵入注入到各主题入口前的扩展适配层
    │   ├── prelude.ts              # document_start 同步引导（GM 垫片 / localStorage 桥 / 表情基址）
    │   ├── gm-storage-shim.ts      # 双层存储垫片（localStorage 同步快路径 + chrome.storage 权威源）
    │   ├── local-storage-bridge.ts # tg / modern-board 原生 localStorage 键双向镜像桥接
    │   ├── gm-xhr-shim.ts          # GM_xmlhttpRequest 二进制 FormData 序列化垫片
    │   ├── gm-menu-shim.ts         # GM_registerMenuCommand 收集垫片
    │   └── useThemeMode-bridge.ts  # 无刷新深浅色联动 Hook 桥接器
    ├── background/                 # MV3 Background Service Worker
    │   ├── index.ts                # 生命周期、Side Panel 行为绑定、快捷键与消息分发中枢
    │   ├── script-manager.ts       # registerContentScripts 单主题原子挂载 + 安全刷新
    │   ├── xhr-proxy.ts            # 白名单校验 + NodeImage 二进制 FormData 还原代理
    │   └── badge-poller.ts         # 可选 chrome.alarms 低频未读通知角标
    └── sidepanel/                  # Chrome Side Panel 统一工作台（Preact）
        ├── SidePanelApp.tsx        # 顶部 3 分区路由、双向同步监听、底部吸底应用条
        └── components/             # ThemesTab / ThemeDetailPanel / SharedPrefsTab / ExtensionTab
```

---

## 文档导航

- **[系统架构设计文档（docs/ARCHITECTURE.md）](docs/ARCHITECTURE.md)** — 详解零侵入上游编译机制、Side Panel 偏好二分存储、`localStorage` 双向桥接、`registerContentScripts` 零闪现原理、`ISOLATED` World 安全模型与权限最小化策略。
- **[开发与发布指南（docs/DEVELOPMENT.md）](docs/DEVELOPMENT.md)** — 涵盖环境配置、双仓热联调、上游新增主题同步流程、真机 QA 回归清单、GitHub Actions CI 与 Chrome Web Store 提审指南。

---

## 协议

基于 [MIT License](LICENSE) 开源。
