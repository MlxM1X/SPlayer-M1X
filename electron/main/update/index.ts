import { APP_NAME, UPDATE_REPOSITORY } from "@shared";
import { net, type BrowserWindow } from "electron";
import { updateLog } from "../logger";
import electronUpdater from "electron-updater";
import { isDev } from "../utils/config";

// import
const { autoUpdater } = electronUpdater;

// 更新源
autoUpdater.setFeedURL({
  provider: "github",
  owner: UPDATE_REPOSITORY.owner,
  repo: UPDATE_REPOSITORY.repo,
  private: UPDATE_REPOSITORY.private,
});

// 禁用自动下载
autoUpdater.autoDownload = false;

// 是否初始化
let isInit: boolean = false;

// 是否提示
let isShowTip: boolean = false;

// 私有仓库需要运行时令牌，不把令牌写进源码或配置文件
const getGithubToken = (): string | undefined =>
  process.env.GH_TOKEN || process.env.GITHUB_TOKEN || undefined;

// 获取发布日志；私有仓库无令牌时静默跳过
export const getUpdateLogs = async (): Promise<unknown[]> => {
  const token = getGithubToken();
  if (UPDATE_REPOSITORY.private && !token) {
    updateLog.info("私有仓库未配置 GH_TOKEN 或 GITHUB_TOKEN，跳过更新日志请求");
    return [];
  }
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": APP_NAME,
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const url = `https://api.github.com/repos/${UPDATE_REPOSITORY.owner}/${UPDATE_REPOSITORY.repo}/releases?per_page=30`;
    const response = await net.fetch(url, { headers });
    if (!response.ok) {
      updateLog.warn(`获取发布日志失败：HTTP ${response.status}`);
      return [];
    }
    const data: unknown = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    updateLog.warn("获取发布日志失败", error);
    return [];
  }
};

// 事件监听
const initUpdaterListeners = (win: BrowserWindow) => {
  if (isInit) return;

  // 当有新版本可用时
  autoUpdater.on("update-available", (info) => {
    win.webContents.send("update-available", info);
    updateLog.info(`🚀 New version available: ${info.version}`);
  });

  // 更新下载进度
  autoUpdater.on("download-progress", (progress) => {
    win.webContents.send("download-progress", progress);
    updateLog.info(`🚀 Downloading: ${progress.percent}%`);
  });

  // 当下载完成时
  autoUpdater.on("update-downloaded", (info) => {
    win.webContents.send("update-downloaded", info);
    updateLog.info(`🚀 Update downloaded: ${info.version}`);
  });

  // 当没有新版本时
  autoUpdater.on("update-not-available", (info) => {
    if (isShowTip) win.webContents.send("update-not-available", info);
    updateLog.info(`✅ No new version available: ${info.version}`);
  });

  // 更新错误
  autoUpdater.on("error", (err) => {
    win.webContents.send("update-error", err);
    updateLog.error(`❌ Update error: ${err.message}`);
  });

  isInit = true;
};

// 强制开发环境调试
if (isDev) autoUpdater.forceDevUpdateConfig = true;

// 检查更新
export const checkUpdate = (win: BrowserWindow, showTip: boolean = false) => {
  // 初始化事件监听器
  initUpdaterListeners(win);
  // 更改提示
  isShowTip = showTip;

  // 私有仓库没有令牌时跳过，避免把预期的无权限当成网络错误
  if (UPDATE_REPOSITORY.private && !getGithubToken()) {
    updateLog.info("私有仓库未配置 GH_TOKEN 或 GITHUB_TOKEN，跳过更新检查");
    if (showTip) win.webContents.send("update-private-repository");
    return;
  }

  // 检查更新
  autoUpdater
    .checkForUpdates()
    .then((res) => {
      // 如果返回 null (例如在开发环境且未配置 dev-app-update.yml 时可能发生，或者被跳过)
      // 则手动发送 update-not-available 以结束前端 loading
      if (!res) {
        if (isShowTip) {
          win.webContents.send("update-not-available", {
            version: "0.0.0",
            files: [],
            path: "",
            sha512: "",
            releaseDate: "",
          });
        }
        updateLog.info("Update check skipped or no update info returned.");
      }
    })
    .catch((err) => {
      updateLog.error(`Check update error: ${err}`);
      win.webContents.send("update-error", err);
    });
};

// 开始下载
export const startDownloadUpdate = () => {
  autoUpdater.downloadUpdate();
};

// 安装已下载的更新
export const installUpdate = () => {
  autoUpdater.quitAndInstall();
};
