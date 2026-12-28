import { BrowserWindow, BrowserWindowConstructorOptions } from "electron";
import { windowsLog } from "../logger";
import { appName } from "../utils/config";
import { loadNativeModule } from "../utils/native-loader";
import { join } from "path";
import icon from "../../../public/icons/favicon.png?asset";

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
