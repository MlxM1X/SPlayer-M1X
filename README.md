# SPlayer-M1X

基于 [SPlayer](https://github.com/SPlayer-Dev/SPlayer) 的独立修改版，由 [Morr1X莫锂](https://github.com/MlxM1X) 维护。本 fork 以 Naive UI 为基础，重点打磨桌面端的视觉一致性、主题适配、窗口体验与播放交互，不是上游官方发行版。

- 当前版本：`0.1.2`（fork 独立版本号，上游基线版本为 `3.1.1`）
- 上游基线：`SPlayer-Dev/SPlayer` 的 `dev` 分支，提交 [`40d9ec6`](https://github.com/SPlayer-Dev/SPlayer/commit/40d9ec606cc1e323c964ffea7bf0ab02f137e93b)，应用版本 `3.1.1`
- 许可证：[AGPL-3.0](LICENSE)
- 修改与版权声明：[NOTICE.md](NOTICE.md)
- 更新日志：[CHANGELOG.md](CHANGELOG.md)
- 测试计划：[TESTING.md](TESTING.md)

> [!IMPORTANT]
> 原项目 SPlayer 的作者 imsyy、上游贡献者及原项目的版权、署名和许可信息均予保留。SPlayer-M1X 的修改不改变上游许可证，也不代表上游官方对本修改版作出任何认可或背书。

## 这个 fork 改了什么

相对上游 `3.1.1`，主要改动集中在 Windows 桌面端体验；下列内容按功能域概括，细项见 [CHANGELOG.md](CHANGELOG.md) 与 Git 提交历史。

### 品牌与发行

- 产品名、窗口标题、应用标识、安装包/快捷方式名称、Splash、用户协议与关于页改为 SPlayer-M1X；主窗口左上角保留 SPlayer 专用字标。
- 应用标识使用 `com.morr1x.splayer-m1x`，更新源指向本 fork 的私有仓库。
- 私有更新源仅在运行时提供 `GH_TOKEN` 或 `GITHUB_TOKEN` 时请求；未提供时跳过更新，不把令牌写入源码或配置文件。
- 版本采用 fork 独立语义化版本，当前发布版本为 `0.1.2`；上游基线版本 `3.1.1` 单独在来源说明中记录。

### 启动与窗口

- 使用独立 Splash 替换原启动 Loading，先呈现启动画面再加载主进程重模块。
- Splash 按已保存主题选择深色或浅色资源：显式深/浅跟随应用设置，`auto`、无主题记录或首次启动读取系统深浅模式；自定义背景固定使用深色界面。
- 主窗口和启动遮罩先以深浅模式固定的背景底色显示，Vue 应用与路由骨架挂载后立刻淡入界面（`0.25s`），不再等待音乐、歌单和网络请求完成。
- 设置改为独立窗口并支持窄屏抽屉，最小宽度降至 `520px`；主题配置、登录与各管理子窗口以及均衡器、自动关闭、AB 循环、播放速度四项播放工具使用统一模糊背景的子窗口。
- 主窗口打开阻塞窗口时使用覆盖式背景模糊遮罩；子窗口同步背景预览与主题状态。

### 视觉系统与主题

- 保留 Vue 3 + Naive UI，不引入 MD3 或其他 UI 组件库。
- 深浅两套视觉主题拆分为独立 token 文件，常用控件尺寸、圆角、悬停时长集中到 `UI_TUNING`。
- 统一卡片、歌手、歌单、选项卡、可点击标签、菜单、悬浮按钮和图标按钮的悬停/按压反馈，并区分“进入立即响应、离开渐隐”的节奏。
- 主题配置色块使用选中色作为强调色；封面/背景图等动态取色对开关填充色做 HCT 明度钳制并提高彩度，避免接近白色圆钮或过于灰暗。
- 优化背景图模式下的内置窗口、卡片、菜单和遮罩底色；背景 Blob URL 原子替换，避免切换背景时闪烁。

### 菜单、列表与播放交互

- 重写歌单、封面和搜索历史等右键/下拉菜单的切换逻辑：旧菜单退场后再展示新菜单，避免快速换位时丢失入场动画。
- 播放队列按钮按下（`pointerdown`）即响应；统一无边框与全屏队列头部留白并调整抽屉动画。
- 播放队列每首歌首次打开时把正在播放项对齐到视口顶部；手动滚动后关闭再打开保持位置，切歌后才重新对齐，末尾附近歌曲按自然滚动范围处理。
- 扩大主进度条透明命中区域，加载期间冻结进度显示位置；为播放/暂停图标增加方向正确的旋转淡入淡出切换。
- 任务栏歌词首次播放与暂停同步修正、悬停原位交叉淡化、控制按钮悬停反馈调整；关闭歌词切换动画时可延迟跳转避免空白。

### 稳定性与体验细节

- 启动阶段修复 `userData` 过早初始化可能导致的配置/登录令牌目录分离，并修复 Splash 卡死和窗口打开异常。
- 修复缩放/路由切换动画锚点，使其以可见视口中心为准。
- 修正推荐卡片与歌单菜单类名冲突、按钮命中区与动画冲突、浅色/全屏控件可读性等问题。
- 上述桌面端改进主要按 Windows 环境开发和验证；macOS、Linux 与 Web 能力主要继承自上游，未逐一保证同等体验。

## 上游已有的功能

本 fork 继承 SPlayer 的网易云音乐客户端能力，包括账号登录、推荐与歌单、搜索、播放历史、本地音乐管理与标签编辑、歌词与桌面歌词、任务栏歌词、播放队列、评论、MV、下载、云盘、Subsonic / Navidrome 等流媒体接入，以及 Last.fm 记录等。具体可用性受账号权限、第三方接口与网络环境影响；这些基础能力大部分来自上游，不是本 fork 原创。

## 运行与构建

### 环境要求

- 优先支持 Windows 10/11。
- Node.js `>= 20`，当前开发使用 Node.js 24 LTS。
- 仅使用 pnpm，版本以 `package.json` 的 `packageManager` 字段为准（`pnpm@10.28.1`）。
- 默认构建 `native/*` 原生模块需要 Rust 工具链；不需要原生能力的场景可设 `SKIP_NATIVE_BUILD=true`。

### 从源码启动

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Windows PowerShell 可用 `Copy-Item .env.example .env`。`.env` 中的端口、API 地址按需调整，不要提交私人令牌。

### 检查与构建

```bash
pnpm format
pnpm typecheck
pnpm lint
pnpm build
pnpm build:win
```

- `pnpm build` 会构建原生模块、运行类型检查并执行 Electron 渲染层构建。
- 安装包、便携版等输出到 `dist/`；文件名包含当前版本号，例如 `SPlayer-M1X-0.1.2-x64-setup.exe`（具体目标由构建参数决定）。
- `pnpm build:mac`、`pnpm build:linux` 与 `pnpm build:web` 仍保留，但本 fork 未对它们做与 Windows 同等级的验收。

## 获取与更新

- 本 fork 的开发仓库由维护者私有托管，未向公众开放匿名下载；请勿把上游 [SPlayer Releases](https://github.com/SPlayer-Dev/SPlayer/releases) 的安装包误认为 SPlayer-M1X。
- 如需试用本修改版，请从源码自行构建，或使用维护者实际提供的构建产物。
- 应用内更新只面向本 fork；私有仓库未配置令牌时检查更新会提示并跳过，这是预期行为，不是网络故障。配置方式见 [electron/main/update/index.ts](electron/main/update/index.ts)，令牌只从环境变量读取。

## 仓库结构

```text
SPlayer/
├─ src/                 Vue 3 渲染进程（页面、组件、主题、Pinia）
├─ electron/            Electron 主进程、preload、IPC、窗口与内置服务
├─ native/              Rust/N-API 原生模块与 WASM 组件
├─ splash/              Splash 深浅主题图片
├─ docs/                文档站点（部分说明继承自上游，本 fork 补充了入口说明）
├─ scripts/             开发、原生构建与发布辅助脚本
├─ windows/             独立 Windows 小工具/歌词窗口
└─ screenshots/         继承自上游的界面截图
```

上游架构、API 与原生模块细节仍可参考 `docs/`；其中提到的上游下载地址、Docker 镜像、贡献流程与上游维护计划不等同于本 fork 的发布或支持渠道。

## 许可证与合规

- 本仓库以 **GNU Affero General Public License v3.0（AGPL-3.0）** 发布，完整条文见 [LICENSE](LICENSE)。该文件与上游基线逐字一致，未移除或替换。
- 原始版权：`Copyright © imsyy 2023`。修改部分版权：`Copyright © 2026 Morr1X莫锂`。具体来源、修改范围与上游提交见 [NOTICE.md](NOTICE.md)。
- 分发本修改版的安装包、可执行文件或其他二进制时，必须同时满足 AGPL-3.0：保留许可证与版权声明，并向接收者提供对应版本的完整源码及构建所需信息，使其能够复制、修改并重新构建。**仅提供一个私有仓库链接不等于履行源码提供义务。**
- 如将修改版作为网络服务提供给他人使用，也应按 AGPL-3.0 第 13 条提供对应源码的获取方式。
- AGPL-3.0 允许商业使用；但本 fork 不因此授予任何第三方商标、网易云音乐接口、字体、图片、歌词或其他第三方内容的使用权。使用第三方服务时仍需遵守其条款。本项目与网易云音乐及上游作者不存在官方关联，不提供担保。
- 本文件是项目层面的合规说明，不构成法律意见；对外发行前请结合实际分发方式核对 AGPL-3.0 义务。

## 致谢

感谢上游 SPlayer 作者 [imsyy](https://github.com/imsyy) 及所有贡献者，也感谢下列项目与社区提供的灵感或基础能力：

- [NeteaseCloudMusicApi Enhanced](https://github.com/neteasecloudmusicapienhanced/api-enhanced)
- [YesPlayMusic](https://github.com/qier222/YesPlayMusic)
- [UnblockNeteaseMusic](https://github.com/UnblockNeteaseMusic/server)
- [applemusic-like-lyrics](https://github.com/Steve-xmh/applemusic-like-lyrics)
- [Vue-mmPlayer](https://github.com/maomao1996/Vue-mmPlayer)
- [refined-now-playing-netease](https://github.com/solstice23/refined-now-playing-netease)
- [material-color-utilities](https://github.com/material-foundation/material-color-utilities)

上游贡献者列表见 [SPlayer Contributors](https://github.com/SPlayer-Dev/SPlayer/graphs/contributors)。SPlayer-M1X 独立维护，上游作者和贡献者不对本修改版提供支持或担保。
