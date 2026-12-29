---
title: 获取与构建
---

# 获取 SPlayer-M1X

SPlayer-M1X 是独立维护的修改版，**不是上游 SPlayer 的发行通道**。上游官网、Docker 镜像与 Releases 中的安装包不包含本 fork 的改动，请勿混用。

## 安装包

本 fork 的仓库与 [GitHub Releases](https://github.com/MlxM1X/SPlayer-M1X/releases) 已公开。请确认文件名带 `SPlayer-M1X` 与对应版本号（例如 `SPlayer-M1X-0.2.0-x64-setup.exe`），也可以按下文从源码构建。

## 从源码构建

环境要求与完整步骤见 [使用指南](/guide)。最常用命令：

```bash
pnpm install
cp .env.example .env
pnpm build:win
```

安装包、便携版等输出在 `dist/`。其他平台脚本仍保留，但本 fork 的改动主要按 Windows 桌面端开发和验证。

## 版本与更新

- fork 使用独立版本号，当前版本为 `0.2.0`；上游基线版本为 `3.1.1`。
- 应用内更新只检查本 fork 的公开 GitHub Releases，无需令牌；可选提供 `GH_TOKEN` / `GITHUB_TOKEN` 提高 API 限额。
- 许可证、版权与分发义务见仓库根目录的 [LICENSE](https://github.com/MlxM1X/SPlayer-M1X/blob/refactor/visual-system/LICENSE) 和 [NOTICE.md](https://github.com/MlxM1X/SPlayer-M1X/blob/refactor/visual-system/NOTICE.md)。
