# NodeSeek Theme Suite — Browser Extension (MV3)

> **面向 [NodeSeek](https://www.nodeseek.com/) 的全合一浏览器扩展（Chrome / Edge / Firefox MV3）**
> 零侵入复用 [`nodeseek-ui`](../nodeseek-ui) 全部主题源码 · 侧边栏统一工作台 · 社区效率增强套件 · 原版轻量增强模式 · 跨设备云同步与 WebDAV 自动备份

---

## 核心特性

### 1. 多主题引擎与零闪现渲染
- **开箱即用，免装油猴**：集成上游全套主题（`apple-ui`、`modern-board`、`tg`、`claude-code`），单主题 O(1) 动态挂载，消除多脚本冲突。
- **Zero-FOUC 首帧零闪现**：借助 MV3 `chrome.scripting.registerContentScripts`（`runAt: 'document_start'`、`persistAcrossSessions: true`），即使 Service Worker 休眠依然保持首帧零白屏闪烁。
- **原版模式轻量增强**：关闭主题主开关回到原版 NodeSeek 时，仍可按需保留独立共享增强包 `enhancements.js`，享受所有效率增强功能而不改变原站排版。
- **全量 0ms 热同步 + 防丢稿保护**：外观深浅色、共同偏好与主题专属布局均 0ms 无刷新双向同步；切换或批量刷新自动检测并跳过正在输入的编辑框。

### 2. NodeSeek 社区与交易区效率增强（全主题 + 原版通用）
- **用户主页加入天数连体显示**：将注册天数紧贴 `Lv` 等级徽章连体呈现（如 `Lv 6 | 428天`），悬停可查精确注册日期。
- **低龄新号交易预警**：复用注册天数缓存，低于设定天数（默认 30 天）在主页、主帖与私信头挂出柔和安全提示。
- **零侵入关键词高亮 & 导航筛选**：基于原生 `CSS.highlights` API 实现 5 色文本/正则高亮（带 `WeakMap` 节点级缓存，不破坏 Preact VDOM），右下角悬浮导航条支持上下跳转与一键「仅看高亮」。
- **楼中帖子快捷屏蔽 & 回复折叠**：每层非本人回复注入「屏蔽」按钮（带撤销 Toast），同步拉黑名单并实时折叠被屏蔽用户楼层（支持临时查看与取消屏蔽）。
- **私信用户置顶 & 内联搜索筛选**：采用 Preact 安全 Flex `order` 置顶排序，支持按用户名/本地备注实时搜索与「全部 / 仅置顶 / 仅未读」切换。
- **用户备注 & 交易信誉标签**：5 种语义色标签（普通/靠谱/关注/谨慎/警惕）与交易预设词条，跨主页、信息流与楼层同步显示。
- **选中文本右键菜单**：限定仅在 `nodeseek.com` 生效，划词右键一键添加高亮词、屏蔽词、拉黑用户或置顶私信联系人。

### 3. 侧边栏实用工具箱 & 资产同步
- **VPS 剩余价值计算器**：支持正向核算与已知售价反算溢价/溢价率、按需刷新今日参考汇率、6 种计费周期与一键复制 Markdown 交易说明。
- **快捷回复短语 & `/` 斜杠展开**：回复框上方一键插入常用短语，或直接键入 `/fm `、`/bd` + `Tab` 键盘流秒速展开。
- **关键词监控雷达（桌面通知）**：可选后台低频监测 NodeSeek 官方 `/rss.xml` 新帖，支持版块过滤与排除词（如 `已出|已收`），命中即弹桌面通知直达帖子。
- **Chrome 云同步 & WebDAV 定时自动备份**：支持 `chrome.storage.sync` 自动同步、按需授权 WebDAV 定时备份与按日快照轮转、智能合并/覆盖双模式恢复以及存储空间诊断清理。
- **NodeImage 图床与本地表情包**：DNR 规则剥离扩展 Origin 头支持截图秒传；官方表情包本地 0ms 加载，自定义表情支持离线 ZIP 备份与死链体检。

---

## 目录要求与快速开始

本仓库默认与只读上游 `nodeseek-ui` 兄弟放置（不修改上游任何文件）：

```text
workspace/
├── nodeseek-ui/         # 上游主题源码仓库（只读，无需修改）
└── nodeseek-extension/  # 本仓库（Chrome / Edge / Firefox MV3 扩展）
```

> 可通过环境变量 `NODESEEK_UI_DIR=/path/to/nodeseek-ui` 指定上游路径。环境要求：**Node.js >= 20**、**npm >= 10**。

```bash
cd nodeseek-extension
npm install

# 1. 类型检查 + 单元/契约测试 + 并行构建 + MV3 静态冒烟校验
npm run verify

# 2. 本地智能增量监听（改 Side Panel/增强脚本约 0.4s，改单主题约 0.8s）
npm run dev

# 3. 一键发版（验证 + 构建 Chrome/Edge & Firefox 双端 + 打包 zip）
npm run release
```

---

## 工程命令一览

| 命令 | 作用 |
| :--- | :--- |
| `npm run upstream:list` | 展示自动发现的上游主题、域名、排除路径与图床白名单 |
| `npm run dev` | 智能增量监听扩展与上游源码，按改动范围最小化重建 |
| `npm run typecheck` | 刷新上游目录并执行严格 TypeScript 类型检查（`tsc --noEmit`） |
| `npm test` | 运行零额外依赖单元测试与上游 4 套主题 DOM 选择器契约守护测试 |
| `npm run build` | 并行构建 Chrome/Edge MV3 产物到 `dist/`（含体积预算检查） |
| `npm run build:shell` | 仅重编 Side Panel、Service Worker 与共享增强包 `enhancements.js` |
| `npm run build:firefox` | 构建 Firefox MV3 产物到 `dist-firefox/`（含 `sidebar_action`） |
| `npm run smoke` | 对 `dist/` 执行 MV3 静态/语法/i18n 冒烟校验（`smoke:firefox` 校验 Firefox） |
| `npm run verify` | 完整校验：`typecheck` + `test` + `build` + `smoke` |
| `npm run pack` | 构建并打包 `release/nodeseek-extension-v<version>.zip`（`pack:firefox` 打包 Firefox） |
| `npm run release` | 一键发版校验并同时打出 Chrome/Edge 与 Firefox 两个商店发布包 |
| `npm run screenshots` | 生成 1280×800 与 440×280 高清商店宣传图到 `release/screenshots/` |

---

## 仓库结构

```text
nodeseek-extension/
├── .github/workflows/
│   ├── ci.yml                      # PR / Push 双仓校验与打包 CI
│   └── release.yml                 # Tag 自动构建并发布 Chrome/Edge + Firefox GitHub Release
├── public/
│   ├── _locales/{zh_CN,en}/        # 商店中英文 i18n 文案
│   └── icons/                      # SVG 品牌标与 16/32/48/128 高清 PNG 图标
├── scripts/
│   ├── discover-upstream.mjs       # 只读上游扫描器
│   ├── build-ext.mjs               # 并行多目标构建器（Chrome/Edge & Firefox + 体积预算）
│   ├── dev-watch.mjs               # 智能增量监听构建器
│   ├── run-tests.mjs               # 零额外依赖 TS 单元测试执行器
│   ├── smoke-ext.mjs               # MV3 静态/语法/i18n 与可选浏览器冒烟测试
│   ├── pack-zip.mjs                # 双端商店 zip 归档脚本
│   ├── release.mjs                 # 一键发版编排脚本
│   └── capture-store-screenshots.mjs # 高清商店宣传图生成脚本
├── tests/                          # 单元测试 & 上游 DOM 选择器契约守护测试
└── src/
    ├── shared/                     # 扩展设置、增强引擎纯函数、剩余价值计算、云同步、合并策略
    ├── runtime/                    # document_start 主题垫片 + 独立共享增强引擎 enhancements/
    ├── background/                 # Service Worker：动态脚本、右键菜单、图床代理、监控雷达、云同步
    └── sidepanel/                  # Preact 侧边栏工作台（主题 / 工具 / 表情包 / 设置 / 扩展）
```

---

## 文档导航

- **[更新日志（CHANGELOG.md）](CHANGELOG.md)**
- **[隐私权政策（PRIVACY.md）](PRIVACY.md)**
- **[系统架构设计（docs/ARCHITECTURE.md）](docs/ARCHITECTURE.md)**
- **[开发与发布指南（docs/DEVELOPMENT.md）](docs/DEVELOPMENT.md)**

---

## 协议

基于 [MIT License](LICENSE) 开源。
