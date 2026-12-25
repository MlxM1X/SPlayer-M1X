import { electronApp } from "@electron-toolkit/utils";
import { APP_ID } from "@shared";
import { app, BrowserWindow, dialog, session } from "electron";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import initAppServer from "../server";
import initIpc from "./ipc";
import { shutdownMedia } from "./ipc/ipc-media";
import { processLog } from "./logger";
import { MpvService } from "./services/MpvService";
import { SocketService } from "./services/SocketService";
import { unregisterShortcuts } from "./shortcut";
import { initTray, MainTray } from "./tray";
import { appName, isMac, port } from "./utils/config";
import { trySendCustomProtocol } from "./utils/protocol";
import { initSingleLock } from "./utils/single-lock";
import loadWindow from "./windows/load-window";
import mainWindow from "./windows/main-window";
import settingsWindow from "./windows/settings-window";
import popupWindows from "./windows/popup-window";
import { setAppQuitting } from "./utils/lifecycle";
import { closeTaskbarLyricWindow } from "./windows/taskbar-lyric-window";

// 屏蔽报错
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = "true";

// 便携模式下设置用户数据路径
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  processLog.info(
    "🔍 Portable mode detected, setting userData path to:",
    join(process.env.PORTABLE_EXECUTABLE_DIR, "UserData"),
  );
  const userDataPath = join(process.env.PORTABLE_EXECUTABLE_DIR, "UserData");
  if (!existsSync(userDataPath)) mkdirSync(userDataPath, { recursive: true });
  app.setPath("userData", userDataPath);
}

// 启动失败时提示用户并退出，避免无窗口进程占用单实例锁
const showStartupError = (error: unknown): void => {
  processLog.error("应用启动失败", error);
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  const message =
    code === "EADDRINUSE"
      ? `本地服务端口 ${port} 已被占用。\n如果旧 SPlayer 正在运行，请先退出它；或关闭占用端口 ${port} 的其他程序后重试。`
      : `应用初始化失败：${error instanceof Error ? error.message : String(error)}\n请查看日志获取详情。`;
  dialog.showErrorBox(`${appName} 启动失败`, message);
  app.exit(1);
};

// 主进程
class MainProcess {
  // 窗口
  mainWindow: BrowserWindow | null = null;
  loadWindow: BrowserWindow | null = null;
  // 托盘
  mainTray: MainTray | null = null;
  // 是否退出
  isQuit: boolean = false;
  constructor() {
    processLog.info("🚀 Main process startup");

    // 在 Windows、Linux 和 MacOS 上禁用自带的媒体控件功能，因为我们已经通过原生插件实现媒体控件的集成了
    const platform = process.platform;
    const hasNativeMediaSupport = ["win32", "linux", "darwin"].includes(platform);

    if (hasNativeMediaSupport) {
      app.commandLine.appendSwitch(
        "disable-features",
        "HardwareMediaKeyHandling,MediaSessionService",
      );
    }

    if (platform === "win32") {
      // GPU 稳定性配置：禁用 GPU 进程崩溃次数限制，允许 GPU 进程自动恢复
      app.commandLine.appendSwitch("disable-gpu-process-crash-limit");
    }

    // 防止后台时渲染进程被休眠
    app.commandLine.appendSwitch("disable-renderer-backgrounding");
    app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");

    // 程序单例锁
    if (!initSingleLock()) return;
    // 监听应用事件
    this.handleAppEvents();
    // Electron 初始化完成后
    // 某些 API 只有在此事件发生后才能使用
    app
      .whenReady()
      .then(async () => {
        processLog.info("🚀 Application Process Startup");

        // 配置 COOP/COEP/CORP 头，FFmpeg 需要
        session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
          const responseHeaders = { ...details.responseHeaders };
          const url = new URL(details.url);

          // 桌面歌词窗口需要透明背景，必须排除严格的安全策略
          if (url.searchParams.get("win") === "desktop-lyric") {
            callback({ responseHeaders });
            return;
          }

          // 同样可以解决 CORS 限制，但为了避免安全问题，等真有需要的时候再开
          // responseHeaders["Access-Control-Allow-Origin"] = ["*"];
          // responseHeaders["Access-Control-Allow-Headers"] = ["*"];

          // COOP/COEP/CORP 配置
          responseHeaders["Cross-Origin-Opener-Policy"] = ["same-origin"];
          responseHeaders["Cross-Origin-Embedder-Policy"] = ["require-corp"];
          responseHeaders["Cross-Origin-Resource-Policy"] = ["cross-origin"];

          callback({ responseHeaders });
        });

        // 设置应用程序名称
        electronApp.setAppUserModelId(APP_ID);
        // 启动主服务进程
        await initAppServer();
        // 启动窗口
        this.loadWindow = loadWindow.create();
        this.mainWindow = mainWindow.create();
        // 注册其他服务
        this.mainTray = initTray(this.mainWindow!);
        // 注册 IPC 通信
        initIpc();
        // 预建隐藏的设置窗口，首次点击时即时显示
        settingsWindow.prewarm();
        // 主题配置同样预建隐藏新窗口，首次打开即时显示原生动画
        popupWindows.prewarm("theme-config");
        // 自动启动 WebSocket
        SocketService.tryAutoStart();
      })
      .catch(showStartupError);
  }
  // 应用程序事件
  handleAppEvents() {
    // 窗口被关闭时
    app.on("window-all-closed", () => {
      if (!isMac) app.quit();
      this.mainWindow = null;
      this.loadWindow = null;
    });

    // 应用被激活
    app.on("activate", () => {
      if (isMac) {
        mainWindow.showWindow();
        return;
      }

      const allWindows = BrowserWindow.getAllWindows();
      if (allWindows.length) {
        allWindows[0].focus();
      }
    });

    // 自定义协议
    app.on("open-url", (_, url) => {
      processLog.log("🔗 Received custom protocol URL:", url);
      trySendCustomProtocol(url);
    });

    // 退出前
    app.on("before-quit", (event) => {
      if (this.isQuit) return;
      event.preventDefault();
      this.isQuit = true;
      setAppQuitting();
      (async () => {
        // 注销全部快捷键
        unregisterShortcuts();
        // 清理媒体集成资源
        shutdownMedia();
        // 关闭任务栏歌词窗口（停止原生 watcher / service）
        closeTaskbarLyricWindow();
        // 停止 MPV 服务
        const mpvService = MpvService.getInstance();
        try {
          await mpvService.stop();
          processLog.info("MPV 进程已停止");
        } catch (err) {
          processLog.error("停止 MPV 进程失败", err);
        } finally {
          mpvService.terminate();
          processLog.info("MPV 进程已终止");
        }
        processLog.info("全部服务已停止，退出应用...");
        app.exit(0);
      })();
    });
  }
}

export default new MainProcess();
