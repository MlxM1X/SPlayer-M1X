import { useStatusStore } from "@/stores";
import type { UpdateInfoType } from "@/types/main";
import { openUpdateApp } from "./modal";

const closeUpdateStatus = () => {
  useStatusStore().updateCheck = false;
};

const describeUpdateError = (error: unknown): string => {
  const raw =
    typeof error === "string"
      ? error
      : typeof error === "object" && error && "message" in error
        ? String(error.message)
        : "";
  if (/^检查更新失败|^更新失败|^下载失败/.test(raw)) return raw;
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

/**
 * 更新事件监听独立注册，主窗口与设置窗口都需要接收检查结果
 */
export const initUpdateIpc = () => {
  if (!window.electron) return;
  const ipc = window.electron.ipcRenderer;
  const statusStore = useStatusStore();
  const channels = [
    "update-not-available",
    "update-available",
    "download-progress",
    "update-downloaded",
    "update-error",
  ];
  for (const channel of channels) ipc.removeAllListeners(channel);

  ipc.on("update-not-available", () => {
    closeUpdateStatus();
    statusStore.updateAvailable = false;
    statusStore.updateInfo = null;
    window.$message.success("当前已是最新版本");
  });

  ipc.on("update-available", (_, info: UpdateInfoType) => {
    closeUpdateStatus();
    statusStore.updateAvailable = true;
    statusStore.updateInfo = info;
    statusStore.updateDownloaded = false;
    statusStore.updateDownloading = false;
    statusStore.updateDownloadProgress = 0;
    window.$message.success(`检测到新版本 v${info.version}`);
    void openUpdateApp(info);
  });

  ipc.on("download-progress", (_, progress) => {
    statusStore.updateDownloading = true;
    statusStore.updateDownloadProgress = Number((progress?.percent || 0).toFixed(1));
  });

  ipc.on("update-downloaded", () => {
    statusStore.updateDownloading = false;
    statusStore.updateDownloaded = true;
    statusStore.updateDownloadProgress = 100;
  });

  ipc.on("update-error", (_, error: unknown) => {
    closeUpdateStatus();
    statusStore.updateDownloading = false;
    window.$message.error(describeUpdateError(error));
  });
};
