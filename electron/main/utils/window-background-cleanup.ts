import { BrowserWindow } from "electron";
import { processLog } from "../logger";

let mainWindow: BrowserWindow | null = null;
const persistentWindows = new WeakSet<BrowserWindow>();

/** 标记需要保留的播放可视化窗口（桌面歌词、任务栏歌词） */
export const markPersistentVisualWindow = (win: BrowserWindow): void => {
  persistentWindows.add(win);
};

export const isBackgroundWindowCleanupActive = (): boolean => {
  return Boolean(
    mainWindow &&
    !mainWindow.isDestroyed() &&
    (mainWindow.isMinimized() || !mainWindow.isVisible()),
  );
};

/** 主窗口后台时回收隐藏或最小化的普通子窗口，不打断仍可见的窗口 */
export const cleanupBackgroundWindows = (): void => {
  if (!isBackgroundWindowCleanupActive()) return;
  for (const win of BrowserWindow.getAllWindows()) {
    if (win === mainWindow || win.isDestroyed() || persistentWindows.has(win)) continue;
    if (win.isVisible() && !win.isMinimized()) continue;
    processLog.info(`[WindowCleanup] 后台回收窗口: ${win.getTitle()}#${win.id}`);
    win.destroy();
  }
};

/** 所有普通窗口注册可见性事件；主窗口由 setBackgroundMainWindow 标记 */
export const registerBackgroundCleanupWindow = (win: BrowserWindow): void => {
  win.on("show", cleanupBackgroundWindows);
  win.on("hide", cleanupBackgroundWindows);
  win.on("minimize", cleanupBackgroundWindows);
  win.on("closed", () => {
    setImmediate(cleanupBackgroundWindows);
  });
};

export const setBackgroundMainWindow = (win: BrowserWindow): void => {
  mainWindow = win;
};
