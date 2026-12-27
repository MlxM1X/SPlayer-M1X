---
# https://vitepress.dev/reference/default-theme-home-page
layout: home

hero:
  name: "SPlayer-M1X"
  text: "基于 SPlayer 的视觉与交互修改版"
  tagline: 保留 Vue 3 + TypeScript + Naive UI + Electron，重点打磨桌面端主题、窗口与播放体验
  actions:
    - theme: brand
      text: 获取与构建
      link: /download
    - theme: alt
      text: 使用指南
      link: /guide
    - theme: alt
      text: API
      link: /api

features:
  - title: 🎨 一致的浅色与深色
    details: 集中管理视觉 token；统一卡片、菜单、选项卡和悬浮控件反馈；封面与背景图动态取色同样适配。
  - title: 🪟 桌面窗口体验
    details: 深浅主题 Splash、主界面淡入、独立设置与主题窗口、四项独立播放工具窗口，以及窄屏设置抽屉。
  - title: 🎵 播放交互细节
    details: 播放队列按钮按下即响应、当前歌曲定位并保留手动滚动位置、进度条加载态与播放图标切换动画。
  - title: 🔄 继承上游能力
    details: 登录、推荐、歌单、本地音乐、歌词、评论、下载、云盘及 Subsonic / Navidrome 等基础能力来自上游 SPlayer。
  - title: 📖 开放与合规
    details: 继续按 AGPL-3.0 发布，保留上游署名、许可证与完整修改记录；本修改版不代表上游官方。
---

::: info 关于本修改版
SPlayer-M1X 基于 SPlayer `dev` 分支提交 `40d9ec6`（应用版本 `3.1.1`）独立维护，当前 fork 版本为 `3.1.1-m1x.1`。上游作者 imsyy 及贡献者的署名与许可证不变；本 fork 的改动见 [修改声明](https://github.com/MlxM1X/SPlayer-M1X/blob/refactor/visual-system/NOTICE.md) 与 [更新日志](https://github.com/MlxM1X/SPlayer-M1X/blob/refactor/visual-system/CHANGELOG.md)。
:::
