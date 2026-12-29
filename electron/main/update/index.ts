import { APP_NAME, UPDATE_REPOSITORY } from "@shared";
import { BrowserWindow, net } from "electron";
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
// 底层英文日志与原始网络堆栈不直接刷控制台，由本模块输出可读结果
autoUpdater.logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
};

// 是否初始化
let isInit: boolean = false;

// 是否提示
let isShowTip: boolean = false;
/** 本次检查更新由哪个窗口发起 */
let targetWindow: BrowserWindow | null = null;
let lastUpdateError: string | null = null;

const broadcastUpdateEvent = (channel: string, ...args: unknown[]) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, ...args);
    }
  }
};

const sendToTargetWindow = (channel: string, ...args: unknown[]) => {
  if (targetWindow && !targetWindow.isDestroyed()) {
    targetWindow.webContents.send(channel, ...args);
    return;
  }
  broadcastUpdateEvent(channel, ...args);
};

const describeUpdateError = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const httpCode = raw.match(/HttpError:\s*(\d{3})/)?.[1];
  if (httpCode) return `检查更新失败：更新服务暂时不可用（HTTP ${httpCode}），请稍后重试`;
  if (/timed? ?out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|network|fetch failed/i.test(raw)) {
    return "检查更新失败：网络连接异常，请检查网络后重试";
  }
  if (/Cannot parse releases feed|Unable to find latest version/i.test(raw)) {
    return "检查更新失败：暂时无法获取版本信息，请稍后重试";
  }
  return "检查更新失败，请稍后重试";
};

const reportUpdateError = (error: unknown): void => {
  const message = describeUpdateError(error);
  // electron-updater 的 error 事件与 checkForUpdates reject 可能同时触发
  if (message === lastUpdateError) return;
  lastUpdateError = message;
  updateLog.warn(message);
  broadcastUpdateEvent("update-error", message);
};

// 公开仓库无需令牌；如环境提供令牌可用于提高 API 速率限制
const getGithubToken = (): string | undefined =>
  process.env.GH_TOKEN || process.env.GITHUB_TOKEN || undefined;

// 获取公开仓库的发布日志
export const getUpdateLogs = async (): Promise<unknown[]> => {
  const token = getGithubToken();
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
const initUpdaterListeners = () => {
  if (isInit) return;

  // 当有新版本可用时
  autoUpdater.on("update-available", (info) => {
    sendToTargetWindow("update-available", info);
    updateLog.info(`🚀 New version available: ${info.version}`);
  });

  // 更新下载进度
  autoUpdater.on("download-progress", (progress) => {
    broadcastUpdateEvent("download-progress", progress);
    updateLog.info(`🚀 Downloading: ${progress.percent}%`);
  });

  // 当下载完成时
  autoUpdater.on("update-downloaded", (info) => {
    broadcastUpdateEvent("update-downloaded", info);
    updateLog.info(`🚀 Update downloaded: ${info.version}`);
  });

  // 当没有新版本时
  autoUpdater.on("update-not-available", (info) => {
    if (isShowTip) broadcastUpdateEvent("update-not-available", info);
    updateLog.info(`✅ No new version available: ${info.version}`);
  });

  // 更新错误
  autoUpdater.on("error", (err) => {
    reportUpdateError(err);
  });

  isInit = true;
};

// 强制开发环境调试
if (isDev) autoUpdater.forceDevUpdateConfig = true;

// 检查更新
export const checkUpdate = (win: BrowserWindow, showTip: boolean = false) => {
  // 初始化事件监听器
  initUpdaterListeners();
  targetWindow = win;
  lastUpdateError = null;
  // 更改提示
  isShowTip = showTip;

  // 检查更新
  autoUpdater
    .checkForUpdates()
    .then((res) => {
      // 如果返回 null (例如在开发环境且未配置 dev-app-update.yml 时可能发生，或者被跳过)
      // 则手动发送 update-not-available 以结束前端 loading
      if (!res) {
        if (isShowTip) {
          broadcastUpdateEvent("update-not-available", {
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
      reportUpdateError(err);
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
