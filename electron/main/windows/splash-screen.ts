import { app, BrowserWindow, nativeImage, nativeTheme } from "electron";
import { readFileSync } from "fs";
import { join } from "path";

type ThemeMode = "auto" | "light" | "dark";

interface StoredThemeSettings {
  themeMode?: ThemeMode;
  themeForceDark?: boolean;
  /** 旧版本可能遗留的主题来源字段 */
  nativeThemeSource?: string;
}

const normalizeThemeMode = (value: unknown): ThemeMode | undefined => {
  if (value === "light" || value === "dark" || value === "auto") return value;
  if (value === "system") return "auto";
  return undefined;
};

/** 在 Splash 显示前读取持久化主题，缺失时跟随系统 */
const isSplashDark = (): boolean => {
  let settings: StoredThemeSettings = {};
  try {
    const configPath = join(app.getPath("userData"), "config.json");
    settings = JSON.parse(readFileSync(configPath, "utf8")) as StoredThemeSettings;
  } catch {
    // 首次启动尚无配置文件时按系统主题显示
  }
  if (settings.themeForceDark) return true;
  const mode =
    normalizeThemeMode(settings.themeMode) ??
    normalizeThemeMode(settings.nativeThemeSource) ??
    "auto";
  return mode === "dark" || (mode === "auto" && nativeTheme.shouldUseDarkColors);
};

/** 启动 Splash Screen：按主题读取对应图片，原始像素尺寸展示 */
class SplashWindow {
  private win: BrowserWindow | null = null;

  async create(): Promise<BrowserWindow | null> {
    try {
      const splashRoot = app.isPackaged
        ? join(process.resourcesPath, "splash")
        : join(app.getAppPath(), "splash");
      const imageName = isSplashDark() ? "SplashScreen.png" : "SplashScreen-light.png";
      const imagePath = join(splashRoot, imageName);
      const image = nativeImage.createFromPath(imagePath);
      if (image.isEmpty()) {
        console.error(`[Splash] 无法读取 splash/${imageName}`);
        return null;
      }
      const { width, height } = image.getSize();
      const win = new BrowserWindow({
        title: "SplashScreen",
        width,
        height,
        useContentSize: true,
        frame: false,
        transparent: true,
        backgroundColor: "#00000000",
        hasShadow: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        movable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        show: false,
        // 关闭 Windows 原生窗口过渡动画，显示和销毁都立即完成
        thickFrame: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false,
        },
      });
      this.win = win;
      const hwnd = win.getNativeWindowHandle();
      const hwndText = hwnd.length >= 8 ? hwnd.readBigUInt64LE(0).toString() : hwnd.toString("hex");
      console.info(`[Splash] 创建窗口 hwnd=${hwndText}`);
      try {
        const { loadNativeModule } = await import("../utils/native-loader");
        const tools = loadNativeModule("tools.node", "tools") as {
          disableWindowTransitions?: (handle: Buffer) => boolean;
        } | null;
        const disabled = tools?.disableWindowTransitions?.(hwnd) ?? false;
        console.info(`[Splash] 禁用 DWM 过渡${disabled ? "成功" : "失败"}`);
      } catch (error) {
        console.error("[Splash] 禁用 DWM 过渡失败", error);
      }
      win.once("closed", () => console.info("[Splash] 窗口已销毁"));
      win.setSkipTaskbar(true);
      win.setIgnoreMouseEvents(true);
      const shown = new Promise<void>((resolve) => {
        let revealed = false;
        const reveal = () => {
          if (revealed) return;
          revealed = true;
          if (!win.isDestroyed()) {
            win.show();
            console.info("[Splash] 窗口已显示");
          }
          resolve();
        };
        win.once("ready-to-show", reveal);
        // 正常只走 ready-to-show；仅在第一帧事件异常缺失时兜底，避免抢在绘制前显示
        const fallbackTimer = setTimeout(reveal, 5000);
        win.once("closed", () => clearTimeout(fallbackTimer));
      });
      const imgUrl = image.toDataURL();
      const html = [
        '<!doctype html><html><head><meta charset="utf-8"><style>',
        "html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:transparent}",
        "img{display:block;width:100%;height:100%;-webkit-user-drag:none;user-select:none}",
        "</style></head><body>",
        `<img src="${imgUrl}" alt="" draggable="false">`,
        "</body></html>",
      ].join("");
      win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch((error) => {
        console.error("[Splash] 页面加载失败", error);
        this.destroy();
      });
      // 等 Splash 真正显示后再加载主进程，确保先出画面、后启动后端
      await shown;
      return win;
    } catch (error) {
      console.error("[Splash] 创建失败", error);
      return null;
    }
  }

  getWin(): BrowserWindow | null {
    return this.win && !this.win.isDestroyed() ? this.win : null;
  }

  destroy(): void {
    const win = this.win;
    if (win && !win.isDestroyed()) {
      console.info("[Splash] 立即销毁窗口");
      win.destroy();
    }
    this.win = null;
  }
}

export default new SplashWindow();
