import { BrowserWindow, BrowserWindowConstructorOptions } from "electron";
import { windowsLog } from "../logger";
import { appName } from "../utils/config";
import { loadNativeModule } from "../utils/native-loader";
import { join } from "path";
import icon from "../../../public/icons/favicon.png?asset";
import { registerBackgroundCleanupWindow } from "../utils/window-background-cleanup";

const tools = loadNativeModule("tools.node", "tools");

export const createWindow = (
  options: BrowserWindowConstructorOptions = {},
): BrowserWindow | null => {
  try {
    const defaultOptions: BrowserWindowConstructorOptions = {
      title: appName,
      width: 1280,
      height: 720,
      frame: false, // 是否显示窗口边框
      center: true, // 窗口居中
      icon, // 窗口图标
      autoHideMenuBar: true, // 隐藏菜单栏
      webPreferences: {
        preload: join(__dirname, "../preload/index.mjs"),
        // 禁用渲染器沙盒
        sandbox: false,
        // 禁用同源策略
        webSecurity: false,
        // 允许 HTTP
        allowRunningInsecureContent: true,
        // 禁用拼写检查
        spellcheck: false,
        // 允许 Chromium 在窗口隐藏、最小化或被遮挡时使用后台节流与系统效率模式
        backgroundThrottling: true,
        // 启用 Node.js
        nodeIntegration: true,
        nodeIntegrationInWorker: true,
      },
    };
    // 合并参数
    if (options.webPreferences) {
      options.webPreferences = Object.assign(
        {},
        defaultOptions.webPreferences,
        options.webPreferences,
      );
    }
    options = Object.assign(defaultOptions, options);
    // 创建窗口
    const win = new BrowserWindow(options);
    const winLabel = `${options.title ?? appName}#${win.id}`;
    registerBackgroundCleanupWindow(win);
    windowsLog.info(`[Window] 创建窗口: ${winLabel}`);
    win.webContents.on("did-finish-load", () => {
      windowsLog.info(`[Window] 页面加载完成: ${winLabel}`);
    });
    win.on("show", () => {
      windowsLog.info(`[Window] 显示: ${winLabel}`);
    });
    win.on("hide", () => {
      windowsLog.info(`[Window] 隐藏: ${winLabel}`);
    });
    win.on("minimize", () => {
      windowsLog.info(`[Window] 最小化: ${winLabel}`);
    });
    win.on("restore", () => {
      windowsLog.info(`[Window] 恢复: ${winLabel}`);
    });
    win.once("closed", () => {
      windowsLog.info(`[Window] 已销毁: ${winLabel}`);
    });
    win.webContents.on("render-process-gone", (_event, details) => {
      windowsLog.error(`[Window] 渲染进程异常退出: ${winLabel}`, details);
    });
    win.webContents.on(
      "did-fail-load",
      (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (!isMainFrame || errorCode === -3) return;
        windowsLog.error(
          `[Window] 页面加载失败: ${winLabel} code=${errorCode} url=${validatedURL}`,
          errorDescription,
        );
      },
    );
    win.on("unresponsive", () => {
      windowsLog.warn(`[Window] 页面无响应: ${winLabel}`);
    });
    win.on("responsive", () => {
      windowsLog.info(`[Window] 页面已恢复响应: ${winLabel}`);
    });
    // 标题栏固定深色：创建后和每次显示后都重新写入 DWM，避免显示时被重置
    const applyTitlebarTheme = () => {
      if (win.isDestroyed()) return;
      try {
        const hwnd = win.getNativeWindowHandle();
        if (hwnd) tools?.setTitlebarTheme?.(hwnd, true);
      } catch (error) {
        windowsLog.error("[createWindow] 设置原生标题栏主题失败", error);
      }
    };
    applyTitlebarTheme();
    win.on("show", applyTitlebarTheme);
    win.on("restore", applyTitlebarTheme);
    win.webContents.once("did-finish-load", applyTitlebarTheme);
    return win;
  } catch (error) {
    windowsLog.error(error);
    return null;
  }
};
