import { app, BrowserWindow, ipcMain, screen, shell } from "electron";
import { mainWinUrl } from "../utils/config";
import { PREWARM_IDLE_TTL_MS, PREWARM_STARTUP_TTL_MS } from "../utils/prewarm-lifecycle";
import { isBackgroundWindowCleanupActive } from "../utils/window-background-cleanup";
import { processLog } from "../logger";
import { createWindow } from "./index";
import mainWindow from "./main-window";
import { MODE_BACKGROUND_HEX } from "@shared";

type PopupMeta = {
  title: string;
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  blocking?: boolean;
  prewarm?: boolean;
  resizable?: boolean;
  alwaysOnTop?: boolean;
};

// 设置相关子窗口与需要独立显示的弹窗
const POPUP_META: Record<string, PopupMeta> = {
  "theme-config": { title: "主题配置", width: 560, height: 720, prewarm: true },
  login: { title: "账号登录", width: 440, height: 620, blocking: true, resizable: false },
  "playlist-page-manager": { title: "歌单界面配置", width: 520, height: 600 },
  "fullscreen-player-manager": { title: "全屏播放器配置", width: 520, height: 600 },
  "context-menu-manager": { title: "右键菜单配置", width: 520, height: 640 },
  "font-manager": { title: "字体设置", width: 560, height: 670 },
  "custom-code": { title: "自定义代码注入", width: 720, height: 680 },
  "sidebar-hide-manager": { title: "侧边栏显示管理", width: 520, height: 600 },
  "home-page-section-manager": { title: "首页栏目配置", width: 520, height: 600 },
  "cover-manager": { title: "封面显示配置", width: 520, height: 600 },
  "song-unlock-manager": { title: "音源管理", width: 520, height: 560 },
  "amll-server": { title: "AMLL TTML DB 服务器配置", width: 620, height: 560 },
  "exclude-comment": { title: "评论排除", width: 620, height: 640 },
  "exclude-lyric": { title: "歌词排除", width: 620, height: 640 },
  "local-music-directory": { title: "目录管理", width: 620, height: 560 },
  equalizer: { title: "均衡器", width: 640, height: 420, alwaysOnTop: true },
  "auto-close": { title: "自动关闭", width: 620, height: 380, alwaysOnTop: true },
  "ab-loop": { title: "AB 循环", width: 520, height: 500, alwaysOnTop: true },
  "change-rate": { title: "播放速度", width: 620, height: 300, alwaysOnTop: true },
};

type PopupState = {
  key: string;
  meta: PopupMeta;
  win: BrowserWindow;
  loaded: boolean;
  pendingShow: boolean;
  payload: unknown;
  owner: BrowserWindow | null;
  prewarmTimer: ReturnType<typeof setTimeout> | null;
  destroyForIdle: boolean;
};

class PopupWindows {
  private states = new Map<string, PopupState>();
  private bounds = new Map<string, Electron.Rectangle>();
  private initPayloads = new Map<number, { key: string; payload: unknown }>();
  private blockingIds = new Set<number>();
  private quitting = false;

  constructor() {
    app.on("before-quit", () => {
      this.quitting = true;
      for (const state of this.states.values()) this.clearPrewarmTimer(state);
    });
    ipcMain.handle("popup-window:init", (event) => this.initPayloads.get(event.sender.id) || null);
    ipcMain.on("popup-window:ready", (event) => {
      const state = this.findState(event.sender.id);
      if (!state) return;
      state.loaded = true;
      if (state.pendingShow) {
        state.pendingShow = false;
        this.reveal(state);
      }
    });
    ipcMain.on("popup-window:close", (event) => {
      this.findState(event.sender.id)?.win.close();
    });
    ipcMain.on("popup-window:event", (event, eventName: string, data: unknown) => {
      const state = this.findState(event.sender.id);
      if (state) {
        this.getOwner(state)?.webContents.send("popup-window:event", state.key, eventName, data);
      }
    });
    ipcMain.on("popup-window:open", (event, key: string, payload: unknown) => {
      this.show(String(key), payload, BrowserWindow.fromWebContents(event.sender));
    });
  }

  private findState(webContentsId: number): PopupState | undefined {
    for (const state of this.states.values()) {
      if (!state.win.isDestroyed() && state.win.webContents.id === webContentsId) return state;
    }
    return undefined;
  }

  private getBounds(key: string, meta: PopupMeta): Electron.Rectangle {
    const remembered = meta.resizable === false ? undefined : this.bounds.get(key);
    if (remembered) return { ...remembered };
    const main = mainWindow.getWin();
    const mainBounds = main?.getBounds();
    const display = mainBounds ? screen.getDisplayMatching(mainBounds) : screen.getPrimaryDisplay();
    const workArea = display.workArea;
    const width = Math.min(meta.width, workArea.width);
    const height = Math.min(meta.height, workArea.height);
    return {
      width,
      height,
      x: mainBounds
        ? Math.round(mainBounds.x + (mainBounds.width - width) / 2)
        : Math.round(workArea.x + (workArea.width - width) / 2),
      y: mainBounds
        ? Math.round(mainBounds.y + (mainBounds.height - height) / 2)
        : Math.round(workArea.y + (workArea.height - height) / 2),
    };
  }

  private getOwner(state: PopupState): BrowserWindow | null {
    if (state.owner && !state.owner.isDestroyed()) return state.owner;
    return mainWindow.getWin();
  }

  private create(
    key: string,
    meta: PopupMeta,
    payload: unknown,
    owner?: BrowserWindow | null,
  ): PopupState | null {
    const bounds = this.getBounds(key, meta);
    const parent = owner && !owner.isDestroyed() ? owner : mainWindow.getWin();
    const win = createWindow({
      ...bounds,
      title: meta.title,
      frame: true,
      titleBarStyle: "default",
      autoHideMenuBar: true,
      show: false,
      resizable: meta.resizable !== false,
      center: false,
      minWidth: meta.minWidth ?? Math.min(360, bounds.width),
      minHeight: meta.minHeight ?? Math.min(260, bounds.height),
      backgroundColor: MODE_BACKGROUND_HEX.dark,
      ...(meta.alwaysOnTop ? { alwaysOnTop: true } : {}),
      ...(meta.blocking && parent ? { parent, modal: true } : {}),
      ...(meta.prewarm
        ? {
            // 主题配置预热窗在首次显示前保持后台状态，避免无效绘制
            paintWhenInitiallyHidden: false,
          }
        : {}),
    });
    if (!win) return null;
    const webContentsId = win.webContents.id;
    const state: PopupState = {
      key,
      meta,
      win,
      loaded: false,
      pendingShow: false,
      payload,
      owner: owner && !owner.isDestroyed() ? owner : null,
      prewarmTimer: null,
      destroyForIdle: false,
    };
    this.states.set(key, state);
    this.initPayloads.set(webContentsId, { key, payload: payload ?? null });
    win.on("page-title-updated", (event) => event.preventDefault());
    let destroyingModal = false;
    win.on("close", (event) => {
      // 先隐藏模态让父窗口恢复并拿回焦点，再销毁隐藏窗口，避免 Windows 在销毁瞬间激活终端
      if (meta.blocking && !destroyingModal && !this.quitting) {
        event.preventDefault();
        destroyingModal = true;
        const owner = this.getOwner(state);
        win.hide();
        this.restoreOwnerFocus(owner);
        setImmediate(() => {
          this.restoreOwnerFocus(owner);
          if (!win.isDestroyed()) win.destroy();
        });
        return;
      }
      if (!this.quitting && meta.resizable !== false) {
        this.bounds.set(key, win.getNormalBounds());
      }
    });
    const blockerId = meta.blocking ? this.registerBlocker(win) : null;
    win.on("closed", () => {
      const owner = this.getOwner(state);
      this.clearPrewarmTimer(state);
      this.initPayloads.delete(webContentsId);
      if (blockerId !== null) this.unregisterBlocker(blockerId);
      if (this.states.get(key) === state) this.states.delete(key);
      owner?.webContents.send("popup-window:event", key, "close");
      if (meta.blocking && owner && !owner.isDestroyed()) {
        // 立即还焦点，避免先闪到之前的终端；仅当系统还没激活任何 Electron 窗口时补一次
        this.restoreOwnerFocus(owner);
        setImmediate(() => {
          if (!BrowserWindow.getFocusedWindow()) this.restoreOwnerFocus(owner);
        });
      }
      const shouldPrewarmAgain =
        meta.prewarm &&
        !this.quitting &&
        !state.destroyForIdle &&
        !isBackgroundWindowCleanupActive();
      state.destroyForIdle = false;
      if (shouldPrewarmAgain) {
        processLog.info(`[PopupWindow] ${key} 已关闭，重新创建隐藏预热实例`);
        setImmediate(() => {
          if (!this.states.has(key)) {
            const next = this.create(key, meta, undefined);
            if (next) this.schedulePrewarmExpiry(next, PREWARM_IDLE_TTL_MS);
          }
        });
      }
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
      if (!url.startsWith(mainWinUrl)) {
        event.preventDefault();
        if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
      }
    });
    win.loadURL(`${mainWinUrl}#/popup-window?key=${encodeURIComponent(key)}`).catch((error) => {
      processLog.error(`[PopupWindow] 加载失败: ${key}`, error);
    });
    return state;
  }

  private reveal(state: PopupState): void {
    const win = state.win;
    if (win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    const owner = this.getOwner(state);
    if (owner && !owner.isDestroyed()) {
      owner.webContents.send("popup-window:shown", state.key);
    }
  }

  private clearPrewarmTimer(state: PopupState): boolean {
    if (state.prewarmTimer === null) return false;
    clearTimeout(state.prewarmTimer);
    state.prewarmTimer = null;
    return true;
  }

  private schedulePrewarmExpiry(state: PopupState, delay: number): void {
    this.clearPrewarmTimer(state);
    processLog.info(
      `[PopupWindow] ${state.key} 预热实例已保留，${Math.round(delay / 60000)} 分钟内打开会取消销毁计时`,
    );
    state.prewarmTimer = setTimeout(() => {
      state.prewarmTimer = null;
      if (
        this.quitting ||
        this.states.get(state.key) !== state ||
        state.win.isDestroyed() ||
        state.win.isVisible()
      ) {
        return;
      }
      processLog.info(`[PopupWindow] ${state.key} 预热闲置到期，销毁隐藏实例`);
      state.destroyForIdle = true;
      state.win.destroy();
    }, delay);
  }

  /** 在模态窗口尚未销毁时把焦点交还父窗口 */
  private restoreOwnerFocus(owner: BrowserWindow | null): void {
    if (!owner || owner.isDestroyed()) return;
    try {
      if (!owner.isVisible()) return;
      if (owner.isMinimized()) owner.restore();
      owner.focus();
    } catch (error) {
      processLog.warn("[PopupWindow] 恢复父窗口焦点失败", error);
    }
  }

  show(key: string, payload?: unknown, owner?: BrowserWindow | null): void {
    const meta = POPUP_META[key];
    if (!meta) return;
    const existing = this.states.get(key);
    if (existing && !existing.win.isDestroyed()) {
      if (this.clearPrewarmTimer(existing)) {
        processLog.info(`[PopupWindow] 打开预热实例 ${key}，取消销毁计时`);
      }
      existing.payload = payload;
      existing.owner = owner && !owner.isDestroyed() ? owner : existing.owner;
      this.initPayloads.set(existing.win.webContents.id, { key, payload: payload ?? null });
      if (existing.loaded) this.reveal(existing);
      else existing.pendingShow = true;
      return;
    }
    processLog.info(`[PopupWindow] 无预热实例，按需创建窗口: ${key}`);
    const state = this.create(key, meta, payload, owner);
    if (state) state.pendingShow = true;
  }

  prewarm(key: string): void {
    const meta = POPUP_META[key];
    if (meta && !this.states.has(key)) {
      const state = this.create(key, meta, undefined);
      if (state) this.schedulePrewarmExpiry(state, PREWARM_STARTUP_TTL_MS);
    }
  }

  registerBlocker(win: BrowserWindow): number {
    if (win.isDestroyed()) return -1;
    this.blockingIds.add(win.id);
    this.syncMainBlocked();
    return win.id;
  }

  unregisterBlocker(winOrId: BrowserWindow | number): void {
    const id = typeof winOrId === "number" ? winOrId : winOrId.id;
    if (this.blockingIds.delete(id)) this.syncMainBlocked();
  }

  private syncMainBlocked(): void {
    const main = mainWindow.getWin();
    if (!main || main.isDestroyed()) return;
    const blocked = this.blockingIds.size > 0;
    // 只用 modal 关系禁用父窗口并广播模糊状态；不手动 setEnabled，避免 Windows 产生仅在非前台才可见的延迟闪烁
    if (!main.webContents.isDestroyed()) {
      main.webContents.send("main-window:blocked", blocked);
    }
  }
}

export default new PopupWindows();
