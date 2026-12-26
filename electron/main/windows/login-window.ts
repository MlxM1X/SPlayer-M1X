import { app, BrowserWindow, session } from "electron";
import { createWindow } from "./index";
import popupWindows from "./popup-window";
import { join } from "path";

class LoginWindow {
  private win: BrowserWindow | null = null;
  private loginTimer: NodeJS.Timeout | null = null;
  private loginSession: Electron.Session | null = null;

  constructor() {}

  private getLoginSession(): Electron.Session {
    if (!this.loginSession) {
      this.loginSession = session.fromPartition("persist:login");
    }
    return this.loginSession;
  }
  // 检查是否已登录
  private async checkLogin(mainWin: BrowserWindow) {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    try {
      await win.webContents.executeJavaScript(
        "document.title = '登录网易云音乐（ 若遇到无响应请关闭后重试 ）'",
      );
      // 判断 MUSIC_U
      const MUSIC_U = await this.getLoginSession().cookies.get({ name: "MUSIC_U" });
      if (win.isDestroyed() || this.win !== win) return;
      if (MUSIC_U && MUSIC_U.length > 0) {
        if (this.loginTimer) clearInterval(this.loginTimer);
        this.loginTimer = null;
        const value = `MUSIC_U=${MUSIC_U[0].value};`;
        // 发送回主进程
        if (!mainWin.isDestroyed()) mainWin.webContents.send("send-cookies", value);
        win.destroy();
        if (this.win === win) this.win = null;
      }
    } catch (error) {
      // 关闭网页登录窗口时 executeJavaScript 会以 rejected promise 结束，属于正常竞态
      if (!win.isDestroyed()) console.error(error);
    }
  }

  // 创建登录窗口
  async create(cookieTarget: BrowserWindow): Promise<BrowserWindow | null> {
    await app.whenReady();
    if (this.win && !this.win.isDestroyed()) {
      if (this.win.isMinimized()) this.win.restore();
      this.win.show();
      return this.win;
    }
    const loginSession = this.getLoginSession();
    const win = createWindow({
      // 独立顶层窗口，不挂到模态登录窗口上，避免 Windows 处理 owned+modal 组合时原生崩溃
      title: "登录网易云音乐（ 若遇到无响应请关闭后重试 ）",
      width: 1280,
      height: 800,
      show: false,
      center: true,
      frame: true,
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, "../preload/index.mjs"),
        sandbox: false,
        webSecurity: false,
        allowRunningInsecureContent: true,
        spellcheck: false,
        nodeIntegration: true,
        nodeIntegrationInWorker: true,
        session: loginSession,
      },
    });
    if (!win) return null;
    this.win = win;
    let closing = false;
    win.once("close", () => {
      closing = true;
    });
    // 原生网页登录同样阻塞主窗口
    const blockerId = popupWindows.registerBlocker(win);
    if (this.loginTimer) clearInterval(this.loginTimer);
    this.loginTimer = null;
    win.once("closed", () => {
      console.info("网页登录窗口已关闭");
      popupWindows.unregisterBlocker(blockerId);
      if (this.win === win) this.win = null;
      if (this.loginTimer) clearInterval(this.loginTimer);
      this.loginTimer = null;
      // 关闭后把焦点还给发起登录的窗口，避免被系统恢复逻辑交给资源管理器
      if (!cookieTarget.isDestroyed()) {
        const restoreCookieTargetFocus = () => {
          try {
            if (cookieTarget.isDestroyed()) return;
            if (cookieTarget.isMinimized()) cookieTarget.restore();
            cookieTarget.focus();
          } catch (error) {
            console.warn("恢复登录窗口焦点失败：", error);
          }
        };
        restoreCookieTargetFocus();
        setImmediate(() => {
          if (!BrowserWindow.getFocusedWindow()) restoreCookieTargetFocus();
        });
      }
    });
    // 阻止网页登录再开新窗口
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    const loadingPage = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{height:100%;margin:0;background:#18181c;color:#eee;font:16px system-ui;display:flex;align-items:center;justify-content:center}</style></head><body>正在打开网易云音乐登录页…</body></html>`;
    try {
      // 先立即显示占位页，清理会话存储不再阻塞窗口出现
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loadingPage)}`);
      if (win.isDestroyed()) return null;
      win.show();
    } catch (error) {
      // 占位页加载期间关闭窗口也会让 loadURL 被中断
      if (!closing && !win.isDestroyed()) console.error("打开网页登录占位页失败：", error);
      return null;
    }
    try {
      await loginSession.clearStorageData({
        storages: ["cookies", "localstorage"],
      });
    } catch (error) {
      if (!win.isDestroyed()) console.error("清理网页登录会话失败：", error);
    }
    if (win.isDestroyed()) return null;
    try {
      await win.loadURL("https://music.163.com/#/login/");
    } catch (error) {
      // 用户在真实登录页加载期间关闭窗口属于正常操作，不能继续操作已销毁窗口
      if (!closing && !win.isDestroyed()) console.error("加载网易云登录页失败：", error);
      return null;
    }
    if (win.isDestroyed()) return null;
    this.loginTimer = setInterval(() => this.checkLogin(cookieTarget), 1000);
    return win;
  }

  // 获取窗口
  getWin(): BrowserWindow | null {
    return this.win;
  }
}

export default new LoginWindow();
