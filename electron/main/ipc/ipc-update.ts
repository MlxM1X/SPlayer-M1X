import { BrowserWindow, ipcMain } from "electron";
import { checkUpdate, startDownloadUpdate, installUpdate, getUpdateLogs } from "../update";
import mainWindow from "../windows/main-window";

const initUpdateIpc = () => {
  // 检查更新
  ipcMain.on("check-update", (event, showTip) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    const targetWindow = senderWindow || mainWindow.getWin();
    if (!targetWindow) return;
    checkUpdate(targetWindow, showTip);
  });

  // 开始下载更新
  ipcMain.on("start-download-update", () => startDownloadUpdate());

  // 安装已下载的更新
  ipcMain.on("install-update", () => installUpdate());

  // 获取公开仓库的发布日志
  ipcMain.handle("get-update-logs", () => getUpdateLogs());
};

export default initUpdateIpc;
