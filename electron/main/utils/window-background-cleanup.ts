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

let cleanupScheduled = false;
let cleaning = false;

/** 主窗口后台时只回收隐藏的预热窗；子窗最小化后保留，关闭时自然销毁 */
const cleanupBackgroundWindows = (): void => {
  if (!isBackgroundWindowCleanupActive()) return;
  for (const win of BrowserWindow.getAllWindows()) {
    if (win === mainWindow || win.isDestroyed() || persistentWindows.has(win)) continue;
    if (win.isVisible() || win.isMinimized()) continue;
    if (win.isDestroyed()) continue;
    processLog.info(`[WindowCleanup] 后台回收窗口: ${win.getTitle()}#${win.id}`);
    try {
      win.destroy();
    } catch (error) {
      processLog.error(`[WindowCleanup] 后台回收窗口失败: ${win.getTitle()}#${win.id}`, error);
    }
  }
};

/** 窗口事件回调里只安排回收，避免在 minimize/hide 原生事件中同步销毁自身 */
const scheduleBackgroundWindowCleanup = (): void => {
  if (cleanupScheduled || cleaning) return;
  cleanupScheduled = true;
  setImmediate(() => {
    cleanupScheduled = false;
    if (cleaning) return;
    cleaning = true;
    try {
      cleanupBackgroundWindows();
    } finally {
      cleaning = false;
    }
  });
};

/** 所有普通窗口注册可见性事件；主窗口由 setBackgroundMainWindow 标记 */
export const registerBackgroundCleanupWindow = (win: BrowserWindow): void => {
  win.on("show", scheduleBackgroundWindowCleanup);
  win.on("hide", scheduleBackgroundWindowCleanup);
  win.on("closed", scheduleBackgroundWindowCleanup);
};

export const setBackgroundMainWindow = (win: BrowserWindow): void => {
  mainWindow = win;
};
