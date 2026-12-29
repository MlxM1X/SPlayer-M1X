import { app, BrowserWindow, ipcMain } from "electron";
import { MpvService } from "../services/MpvService";
import { useStore } from "../store";
import { isDev } from "../utils/config";
import { initThumbar } from "../thumbar";
import { processProtocolFromCommand } from "../utils/protocol";
import mainWindow from "../windows/main-window";
import splashWindow from "../windows/splash-screen";
import loginWindow from "../windows/login-window";
import settingsWindow from "../windows/settings-window";
import { processLog } from "../logger";

/** 是否已首次启动 */
let isFirstLaunch = false;
/** 是否已处理协议 */
let isProtocolProcessed = false;

/**
 * 窗口 IPC 通信
 * @returns void
 */
const initWindowsIpc = (): void => {
  // store
  const store = useStore();
  let mainWindowRevealed = false;

  // 恢复窗口状态并显示主窗口
  const revealMainWindow = (mainWin: BrowserWindow | null) => {
    if (!mainWin || mainWin.isDestroyed()) return;
    splashWindow.destroy();
    if (!mainWindowRevealed) {
      const { maximized, zoomFactor } = store.get("window");
      if (maximized) mainWin.maximize();
      if (zoomFactor) mainWin.webContents.setZoomFactor(zoomFactor);
      mainWindowRevealed = true;
    }
    mainWin.show();
    mainWin.focus();
    if (!isFirstLaunch) {
      // 解决窗口不立即显示
      mainWin.setAlwaysOnTop(true);
      // 100ms 后取消置顶
      const timer = setTimeout(() => {
        if (mainWin && !mainWin.isDestroyed()) {
          mainWin.setAlwaysOnTop(false);
          mainWin.focus();
          clearTimeout(timer);
        }
      }, 100);
      isFirstLaunch = true;
    }
  };

  ipcMain.on(
    "main-window:background",
    (event, color: unknown, themeMode: unknown, forceDark: unknown) => {
      const mainWin = mainWindow.getWin();
      if (!mainWin || event.sender.id !== mainWin.webContents.id) return;
      if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) {
        mainWin.setBackgroundColor(color);
        if (store.get("mainWindowBackground") !== color) {
          store.set("mainWindowBackground", color);
        }
      }
      if (
        (themeMode === "auto" || themeMode === "light" || themeMode === "dark") &&
        store.get("themeMode") !== themeMode
      ) {
        store.set("themeMode", themeMode);
      }
      if (typeof forceDark === "boolean" && store.get("themeForceDark") !== forceDark) {
        store.set("themeForceDark", forceDark);
      }
    },
  );

  // 界面骨架挂载后立即显示主窗口，音乐和网络继续在后台初始化
  ipcMain.on("main-window:ui-ready", (event) => {
    const mainWin = mainWindow.getWin();
    if (!mainWin || event.sender.id !== mainWin.webContents.id) return;
    if (!mainWindowRevealed) revealMainWindow(mainWin);
    // 先让原生主题底色完成一帧绘制，再通知界面开始淡入
    setTimeout(() => {
      if (!mainWin.isDestroyed()) {
        mainWin.webContents.send("main-window:content-ready");
      }
    }, 32);
  });

  // 当前窗口状态
  ipcMain.on("win-state", (event) => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    event.returnValue = mainWin?.isMaximized();
  });

  // 加载完成
  ipcMain.on("win-loaded", () => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    if (!mainWindowRevealed) revealMainWindow(mainWin);
    // 初始化缩略图工具栏
    if (mainWin) {
      initThumbar(mainWin);
      // 检查是否有自定义协议启动（仅执行一次）
      if (!isProtocolProcessed) {
        processProtocolFromCommand(process.argv);
        isProtocolProcessed = true;
      }
    }
  });

  // 设置缩放系数
  ipcMain.handle("set-zoom-factor", (event, factor: number) => {
    // 获取窗口
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    // 限制范围 0.5 - 2.0
    const safeFactor = Math.max(0.5, Math.min(2.0, factor));
    win.webContents.setZoomFactor(safeFactor);
    // 保存到 store
    const windowConfig = store.get("window") || {};
    store.set("window", { ...windowConfig, zoomFactor: safeFactor });
    return true;
  });

  // 获取缩放系数
  ipcMain.handle("get-zoom-factor", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return 1.0;
    return win.webContents.getZoomFactor();
  });

  // 最小化
  ipcMain.on("win-min", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    event.preventDefault();
    win.minimize();
  });

  // 最大化
  ipcMain.on("win-max", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.maximize();
  });

  // 还原
  ipcMain.on("win-restore", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.restore();
  });

  // 隐藏
  ipcMain.on("win-hide", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.hide();
  });

  // 显示
  ipcMain.on("win-show", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.show();
    win.focus();
  });

  // 显示主窗口
  ipcMain.on("win-show-main", () => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    mainWin.show();
    mainWin.focus();
  });

  // 重载
  ipcMain.on("win-reload", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    win.reload();
  });

  // 重启
  ipcMain.on("win-restart", async () => {
    // 先停止 MPV 服务，避免占用资源
    const mpvService = MpvService.getInstance();
    try {
      await mpvService.stop();
      processLog.info("MPV 进程已停止");
    } catch (err) {
      processLog.error("停止 MPV 进程失败", err);
    } finally {
      mpvService.terminate();
    }

    // 重启应用
    app.relaunch();
    app.exit(0);
  });

  // 向主窗口发送事件
  ipcMain.on("send-to-main-win", (_, eventName, ...args) => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    mainWin.webContents.send(eventName, ...args);
  });

  // 进度条状态
  let currentProgress = -1;
  let currentMode: "normal" | "paused" | "error" | "indeterminate" = "normal";

  // 更新进度条
  const updateProgressBar = () => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    if (currentProgress < 0) {
      mainWin.setProgressBar(-1);
    } else {
      mainWin.setProgressBar(currentProgress, { mode: currentMode });
    }
  };

  // 设置进度
  ipcMain.on("set-bar-progress", (_event, progress: number | "none") => {
    if (progress === "none") {
      currentProgress = -1;
    } else {
      currentProgress = progress / 100;
    }
    updateProgressBar();
  });

  // 设置模式
  ipcMain.on("set-bar-mode", (_event, mode: "normal" | "paused" | "error" | "indeterminate") => {
    currentMode = mode;
    updateProgressBar();
  });

  // 显示进度 (兼容旧版，建议使用 set-bar-progress 和 set-bar-mode)
  ipcMain.on(
    "set-bar",
    (
      _event,
      val:
        | number
        | "none"
        | "indeterminate"
        | "error"
        | "paused"
        | { progress: number; mode: "normal" | "paused" | "error" | "indeterminate" },
    ) => {
      if (typeof val === "object" && val !== null) {
        currentProgress = val.progress / 100;
        currentMode = val.mode === "normal" ? "normal" : val.mode;
        updateProgressBar();
        return;
      }

      switch (val) {
        case "none":
          currentProgress = -1;
          break;
        case "indeterminate":
          currentProgress = 2; // Electron treat > 1 as indeterminate usually, but let's stick to mode
          currentMode = "indeterminate";
          break;
        case "error":
          currentMode = "error";
          break;
        case "paused":
          currentMode = "paused";
          break;
        default:
          if (typeof val === "number") {
            currentProgress = val / 100;
          } else {
            currentProgress = -1;
          }
          break;
      }
      updateProgressBar();
    },
  );

  // 开启控制台
  ipcMain.on("open-dev-tools", () => {
    const mainWin = mainWindow.getWin();
    if (!mainWin) return;
    mainWin?.webContents.openDevTools({
      title: "开发者工具",
      mode: isDev ? "right" : "detach",
    });
  });

  // 开启登录窗口
  ipcMain.on("open-login-web", (event) => {
    // 网页登录挂在发起它的登录窗口上；Cookie 登录监听也在这个窗口
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow.getWin();
    if (!parent) return;
    void loginWindow.create(parent).catch((error) => {
      console.error("打开网页登录窗口异常：", error);
    });
  });

  // 开启设置
  ipcMain.on("open-setting", (_, type, scrollTo) => {
    settingsWindow.show(type, scrollTo);
  });

  // 设置窗口渲染进程已注册导航监听
  ipcMain.on("settings-window-ready", () => {
    settingsWindow.handleReady();
  });

  // 主窗口更换或清除背景后通知已预建的设置窗口刷新缓存
  ipcMain.on("settings-background-preview-changed", (event) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.isDestroyed() || win.webContents.id === event.sender.id) continue;
      win.webContents.send("settings-background-preview-changed");
    }
  });

  // 主题配置窗口更换/清除背景后，通知主窗口立即刷新背景资源
  ipcMain.on("background-image-changed", () => {
    mainWindow.getWin()?.webContents.send("background-image-changed");
  });

  // 同步应用明暗主题到 Windows 原生标题栏
};

export default initWindowsIpc;
