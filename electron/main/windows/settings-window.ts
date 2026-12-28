import { app, BrowserWindow, screen, shell } from "electron";
import { MODE_BACKGROUND_HEX, UI_TUNING } from "@shared";
import { processLog } from "../logger";
import { mainWinUrl } from "../utils/config";
import { PREWARM_IDLE_TTL_MS, PREWARM_STARTUP_TTL_MS } from "../utils/prewarm-lifecycle";
import { isBackgroundWindowCleanupActive } from "../utils/window-background-cleanup";
import { createWindow } from "./index";
import mainWindow from "./main-window";

type SettingsOpenPayload = {
  type?: string;
  scrollTo?: string;
};

// 独立设置窗口：预建隐藏；关闭时记住位置尺寸并重建，保证每次打开都有系统原生动画
class SettingsWindow {
  private win: BrowserWindow | null = null;
  private ready = false;
  private quitting = false;
  private pending: SettingsOpenPayload | null = null;
  private rememberedBounds: Electron.Rectangle | null = null;
  private prewarmTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyForIdle = false;

  constructor() {
    app.on("before-quit", () => {
      this.quitting = true;
      this.clearPrewarmTimer();
    });
  }

  private clearPrewarmTimer(): boolean {
    if (this.prewarmTimer === null) return false;
    clearTimeout(this.prewarmTimer);
    this.prewarmTimer = null;
    return true;
  }

  private schedulePrewarmExpiry(win: BrowserWindow, delay: number): void {
    this.clearPrewarmTimer();
    processLog.info(
      `[SettingsWindow] 预热窗口已保留，${Math.round(delay / 60000)} 分钟内打开会取消销毁计时`,
    );
    this.prewarmTimer = setTimeout(() => {
      this.prewarmTimer = null;
      if (this.quitting || this.win !== win || win.isDestroyed() || win.isVisible()) return;
      processLog.info("[SettingsWindow] 预热窗口闲置到期，销毁隐藏实例");
      this.destroyForIdle = true;
      win.destroy();
    }, delay);
  }

  private getDefaultBounds(): Electron.Rectangle {
    const cfg = UI_TUNING.settingsWindow;
    if (this.rememberedBounds) {
      return {
        ...this.rememberedBounds,
        height: Math.max(this.rememberedBounds.height, cfg.minHeight),
      };
    }
    const main = mainWindow.getWin();
    const mainBounds = main?.getBounds();
    const display = mainBounds ? screen.getDisplayMatching(mainBounds) : screen.getPrimaryDisplay();
    const workArea = display.workArea;
    const width = Math.min(
      workArea.width,
      mainBounds
        ? Math.max(cfg.minWidth, Math.min(cfg.maxWidth, mainBounds.width - cfg.widthMargin))
        : cfg.maxWidth,
    );
    const height = Math.min(workArea.height, cfg.defaultHeight);
    const x = mainBounds
      ? Math.round(mainBounds.x + (mainBounds.width - width) / 2)
      : Math.round(workArea.x + (workArea.width - width) / 2);
    const y = mainBounds
      ? Math.round(mainBounds.y + (mainBounds.height - height) / 2)
      : Math.round(workArea.y + (workArea.height - height) / 2);
    return { x, y, width, height };
  }

  private create(): BrowserWindow | null {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const bounds = this.getDefaultBounds();
    const cfg = UI_TUNING.settingsWindow;
    const win = createWindow({
      ...bounds,
      title: "全局设置",
      frame: true,
      titleBarStyle: "default",
      autoHideMenuBar: true,
      show: false,
      resizable: true,
      center: false,
      minWidth: cfg.minWidth,
      minHeight: cfg.minHeight,
      backgroundColor: MODE_BACKGROUND_HEX.dark,
      // 预热窗口未显示前保持后台状态，进入效率模式并避免无意义绘制
      paintWhenInitiallyHidden: false,
    });
    if (!win) return null;
    this.win = win;
    this.ready = false;
    win.on("page-title-updated", (event) => event.preventDefault());
    win.on("close", () => {
      if (this.quitting || win !== this.win) return;
      // 复用隐藏窗口不会再次触发 Windows 显示动画，因此记住 bounds 后销毁重建
      this.rememberedBounds = win.getNormalBounds();
      this.win = null;
      this.ready = false;
    });
    win.on("closed", () => {
      if (this.win === win) {
        this.win = null;
        this.ready = false;
      }
      if (this.destroyForIdle) {
        this.destroyForIdle = false;
        return;
      }
      if (!this.quitting && !isBackgroundWindowCleanupActive()) {
        setImmediate(() => {
          if (!this.win) this.prewarm(PREWARM_IDLE_TTL_MS);
        });
      }
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://") || url.startsWith("http://")) {
        shell.openExternal(url);
      }
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
      if (!url.startsWith(mainWinUrl)) {
        event.preventDefault();
        if (url.startsWith("https://") || url.startsWith("http://")) {
          shell.openExternal(url);
        }
      }
    });
    win.loadURL(`${mainWinUrl}#/settings-window`).catch((error) => {
      processLog.error("[SettingsWindow] 加载设置窗口失败", error);
    });
    return win;
  }

  private deliver(payload: SettingsOpenPayload): void {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    win.webContents.send("setting-window-navigate", payload.type || "general", payload.scrollTo);
    if (win.isMinimized()) win.restore();
    // show() 走系统原生窗口显示流程，由 Windows 执行系统打开动画
    win.show();
    win.focus();
    mainWindow.getWin()?.webContents.send("settings-window:shown");
  }

  /** 应用启动时预建隐藏窗口，让首次点击尽量即时显示 */
  prewarm(ttl: number = PREWARM_STARTUP_TTL_MS): void {
    try {
      const win = this.create();
      if (win) this.schedulePrewarmExpiry(win, ttl);
    } catch (error) {
      processLog.error("[SettingsWindow] 预建失败", error);
    }
  }

  /** 渲染进程完成监听后通知主进程可以显示 */
  handleReady(): void {
    this.ready = true;
    if (this.pending) {
      const payload = this.pending;
      this.pending = null;
      this.deliver(payload);
    }
  }

  show(type: string = "general", scrollTo?: string): void {
    try {
      const hadPrewarmTimer = this.clearPrewarmTimer();
      const isOnDemand = !this.win;
      if (hadPrewarmTimer) {
        processLog.info("[SettingsWindow] 打开预热窗口，取消销毁计时");
      }
      const win = this.create();
      if (!win) return;
      if (isOnDemand) processLog.info("[SettingsWindow] 无预热实例，按需创建窗口");
      const payload = { type, scrollTo };
      if (this.ready) {
        this.deliver(payload);
      } else {
        this.pending = payload;
      }
    } catch (error) {
      processLog.error("[SettingsWindow] 打开失败", error);
    }
  }

  getWin(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null;
  }
}

export default new SettingsWindow();
