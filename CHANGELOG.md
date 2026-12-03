# Changelog

## v0.2.1 (2026-12-03)

- **移除快捷回复短语功能**：精简全 4 套主题与原版增强脚本体积，移除快捷回复栏及侧边栏相关设置项。
- **修复商店归档路径兼容性**：Windows 打包脚本 `pack-zip.mjs` 改用 `.NET ZipArchive` 写入标准 POSIX `/` 路径分隔符，避免 Chrome Web Store / Firefox AMO 解压校验失败。
- **更新文档展示截图**：同步更新 `docs/screenshots/` 展示图集（移除旧版快捷回复界面）。

## v0.2.0 (2026-12-02)

### Highlights
- **用户主页加入天数连体显示**：在全部 4 套主题与原版用户主页中，将注册天数紧贴 `Lv` 等级徽章连体展示，悬停可查精确注册日期。
- **关键词高亮与导航筛选**：基于原生 `CSS.highlights` API 实现零 DOM 侵入的 5 色文本/正则高亮（覆盖帖子标题与楼层正文），配套右下角悬浮导航条支持上下跳转与一键「仅看高亮」。
- **楼中帖子快捷屏蔽 & 回复折叠**：在每层非本人回复操作栏注入「屏蔽」按钮（带撤销 Toast），同步 `blockedUsersLocal` 并实时折叠当前帖中已屏蔽用户的发言（支持临时查看与取消屏蔽）。
- **私信用户置顶与内联搜索**：支持全 4 套主题及原版私信列表的图钉置顶（Preact 安全 Flex `order` 重排）、跨主题互通，以及按用户名/备注搜索和「全部/仅置顶/仅未读」筛选。
- **用户备注 & 交易信誉标签**：支持 5 种语义色备注标签与快捷交易预设，点击即编辑，跨主页/信息流/楼层实时同步。
- **交易区与社区效率工具箱（侧边栏「工具」Tab）**：
  - **VPS 剩余价值计算器**：支持正向核算与已知售价反算溢价/溢价率、按需刷新今日参考汇率（缓存 24h）、6 种周期与一键复制 Markdown 交易说明。
  - **低龄新号交易预警**：复用注册天数缓存，低于阈值天数自动挂出柔和提示徽章。
  - **关键词监控雷达**：可选后台低频监测 NodeSeek 官方 RSS 新帖，支持版块过滤与排除词（如 `已出|已收`），命中即推送桌面通知并点击直达。
- **共享增强脚本拆包与原版模式**：将增强引擎抽离为独立共享包 `enhancements.js`（4 套主题合计瘦身 ~240 kB），关闭主题主开关时仍可保留原版轻量增强；高亮引擎引入 `WeakMap` 节点级缓存与前后台可见性节流。
- **选中文本右键菜单**：仅限 NodeSeek 页面，划词右键一键添加高亮词、屏蔽词、拉黑用户或置顶私信联系人。
- **Chrome 云同步、WebDAV 定时自动备份与快照 & 智能合并恢复**：支持 `chrome.storage.sync` 自动同步、按需授权 WebDAV 定时自动备份与按日快照、智能合并/覆盖双模式恢复以及存储空间诊断清理。
- **多浏览器支持、i18n 与首装引导**：新增 Firefox MV3 构建目标（`dist-firefox/`、`sidebar_action`）、中英文 `_locales` 商店国际化、首次安装 30 秒速览引导卡与版本更新提示。

### Engineering & Scaffold
- 构建管线支持并行主题编译（~2.4s）、`--target=chrome|firefox`、`--shell-only`、`--theme=<id>` 与 `--sourcemap`，新增产物完整性校验与体积预算守卫。
- 开发监听 `dev-watch.mjs` 升级为按路径分类的智能增量重建（改增强脚本只需 0.4s 重编 Shell）。
- 新增零额外依赖单元测试（`npm test`）、上游 DOM 选择器契约守护测试、Chrome/Firefox MV3 冒烟脚本（`npm run smoke`）、商店 1280×800 截图脚本（`npm run screenshots`）、一键发版脚本（`npm run release`）及 GitHub Tag 自动发版工作流（`.github/workflows/release.yml`）。

## v0.1.0

- Initial release: Chrome MV3 extension with unified Side Panel Studio, Zero-FOUC `document_start` multi-theme switching, NodeImage proxy, and local Sticker Studio.
