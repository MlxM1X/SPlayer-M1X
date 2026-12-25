import { ipcMain } from "electron";
import { checkUpdate, startDownloadUpdate, installUpdate, getUpdateLogs } from "../update";
import mainWindow from "../windows/main-window";

const initUpdateIpc = () => {
  // 检查更新
  ipcMain.on("check-update", (_event, showTip) => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    checkUpdate(mainWin, showTip);
  });

  // 开始下载更新
  ipcMain.on("start-download-update", () => startDownloadUpdate());

  // 安装已下载的更新
  ipcMain.on("install-update", () => installUpdate());

  // 获取发布日志（私有仓库由主进程按需携带令牌）
  ipcMain.handle("get-update-logs", () => getUpdateLogs());
};

export default initUpdateIpc;
