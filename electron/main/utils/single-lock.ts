import { app, dialog } from "electron";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createConnection, createServer, type Socket } from "node:net";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { systemLog } from "../logger";

// 用户重复启动只等待 5 秒；通过短超时多次探测，临时错过一次仍可在期限内成功
const WAKE_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 1200;
const RENDERER_PING_TIMEOUT_MS = 1000;
const RETRY_DELAY_MS = 150;
const execFileAsync = promisify(execFile);

interface InstanceMetadata {
  pid: number;
  startedAt: number;
  token: string;
  execPath: string;
  socketPath: string;
}

interface ActivationResponse {
  type?: "activated";
  ok?: boolean;
  reason?: string;
  pid?: number;
}

const getControlSocketPath = (): string => {
  const userData = app.getPath("userData");
  if (process.platform === "win32") {
    const key = createHash("sha1").update(userData).digest("hex").slice(0, 16);
    return `\\\\.\\pipe\\SPlayerM1X-instance-${key}`;
  }
  return join(userData, "instance-control.sock");
};

const getMetadataPath = (): string => join(app.getPath("userData"), "instance-control.json");

const readMetadata = (): InstanceMetadata | null => {
  try {
    const value = JSON.parse(readFileSync(getMetadataPath(), "utf-8")) as Partial<InstanceMetadata>;
    if (
      typeof value.pid === "number" &&
      Number.isSafeInteger(value.pid) &&
      value.pid > 0 &&
      typeof value.token === "string" &&
      typeof value.execPath === "string" &&
      typeof value.socketPath === "string" &&
      typeof value.startedAt === "number"
    ) {
      return value as InstanceMetadata;
    }
  } catch {
    // 文件不存在或正在写入时按无记录处理
  }
  return null;
};

const removeMetadataIfOwned = (token: string): void => {
  if (readMetadata()?.token === token) {
    rmSync(getMetadataPath(), { force: true });
  }
};

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const isProcessAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T | null> =>
  new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      },
    );
  });

/** 显示/还原已有窗口，并等待渲染进程真正应答 */
export const activateMainWindow = async (): Promise<{ ok: boolean; reason?: string }> => {
  const { default: mainWindow } = await import("../windows/main-window");
  const win = mainWindow.getWin();
  if (!win || win.isDestroyed()) return { ok: false, reason: "window-missing" };

  try {
    if (win.webContents.isDestroyed() || win.webContents.isCrashed()) {
      return { ok: false, reason: "renderer-unavailable" };
    }
    // 页面仍在加载时不提前显示空白窗口，交给下次重试
    if (win.webContents.isLoadingMainFrame()) return { ok: false, reason: "renderer-loading" };

    mainWindow.showWindow();
    if (win.isDestroyed()) return { ok: false, reason: "window-destroyed" };
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) return { ok: false, reason: "window-not-visible" };

    const pong = await withTimeout(
      win.webContents.executeJavaScript("true", true) as Promise<unknown>,
      RENDERER_PING_TIMEOUT_MS,
    );
    if (pong !== true) return { ok: false, reason: "renderer-unresponsive" };
    if (win.isDestroyed()) return { ok: false, reason: "window-destroyed" };

    win.focus();
    try {
      win.moveTop();
    } catch {
      // 前台锁定时无法强制置顶时只保留 focus 结果
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
};

const handleControlSocket = (socket: Socket): void => {
  socket.setEncoding("utf8");
  let buffer = "";
  let handled = false;
  const guard = setTimeout(() => socket.destroy(), 5000);

  socket.on("error", () => {});
  socket.on("close", () => clearTimeout(guard));
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    if (buffer.length > 4096) {
      socket.destroy();
      return;
    }
    const newline = buffer.indexOf("\n");
    if (newline < 0 || handled) return;
    handled = true;
    clearTimeout(guard);

    let message: { type?: unknown } = {};
    try {
      message = JSON.parse(buffer.slice(0, newline)) as { type?: unknown };
    } catch {
      socket.end('{"ok":false,"reason":"bad-request"}\n');
      return;
    }
    if (message.type !== "activate") {
      socket.end('{"ok":false,"reason":"bad-request"}\n');
      return;
    }
    void activateMainWindow().then((result) => {
      if (socket.destroyed) return;
      socket.end(JSON.stringify({ type: "activated", ...result, pid: process.pid }) + "\n");
    });
  });
};

const startControlServer = async (): Promise<void> => {
  const socketPath = getControlSocketPath();
  const metadataPath = getMetadataPath();
  mkdirSync(app.getPath("userData"), { recursive: true });
  const token = randomUUID();
  const server = createServer(handleControlSocket);

  try {
    if (process.platform !== "win32" && existsSync(socketPath)) {
      rmSync(socketPath, { force: true });
    }
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once("error", onError);
      server.listen(socketPath, () => {
        server.off("error", onError);
        resolve();
      });
    });
    server.on("error", (error) => systemLog.warn("[SingleInstance] 唤醒服务异常", error));
    writeFileSync(
      metadataPath,
      JSON.stringify({
        pid: process.pid,
        startedAt: Date.now(),
        token,
        execPath: process.execPath,
        socketPath,
      } satisfies InstanceMetadata),
      "utf-8",
    );
    systemLog.info(`[SingleInstance] 唤醒服务已启动 PID=${process.pid}`);
  } catch (error) {
    systemLog.warn("[SingleInstance] 唤醒服务启动失败", error);
    try {
      server.close();
    } catch {
      // 忽略未成功监听时的关闭异常
    }
    return;
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      server.close();
    } catch {
      // 忽略关闭异常
    }
    removeMetadataIfOwned(token);
    if (process.platform !== "win32") {
      try {
        unlinkSync(socketPath);
      } catch {
        // 忽略不存在的套接字
      }
    }
  };
  app.once("will-quit", cleanup);
  process.once("exit", cleanup);
};

const requestActivation = (socketPath: string): Promise<ActivationResponse | null> =>
  new Promise((resolve) => {
    let settled = false;
    let socket: Socket | null = null;
    const finish = (value: ActivationResponse | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), REQUEST_TIMEOUT_MS);

    try {
      socket = createConnection(socketPath);
    } catch {
      finish(null);
      return;
    }
    socket.setEncoding("utf8");
    let buffer = "";
    socket.once("connect", () => {
      socket?.write(JSON.stringify({ type: "activate" }) + "\n");
    });
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      const newline = buffer.indexOf("\n");
      if (newline < 0) return;
      try {
        finish(JSON.parse(buffer.slice(0, newline)) as ActivationResponse);
      } catch {
        finish(null);
      }
    });
    socket.once("error", () => finish(null));
    socket.once("close", () => finish(null));
  });

const tryWakeExistingInstance = async (): Promise<boolean> => {
  const socketPath = getControlSocketPath();
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let lastReason = "no-response";

  while (Date.now() < deadline) {
    const response = await requestActivation(socketPath);
    if (response?.ok === true) {
      systemLog.info("[SingleInstance] 已唤醒并显示现有窗口");
      return true;
    }
    if (response?.ok === false && response.reason) lastReason = response.reason;

    const metadata = readMetadata();
    if (metadata && metadata.pid !== process.pid && !isProcessAlive(metadata.pid)) return false;
    await delay(RETRY_DELAY_MS);
  }
  systemLog.warn(`[SingleInstance] 现有实例未能唤醒：${lastReason}`);
  return false;
};

const matchesExecutable = async (pid: number, execPath: string): Promise<boolean> => {
  if (process.platform === "win32") {
    try {
      const { stdout } = await execFileAsync(
        "tasklist.exe",
        ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"],
        { encoding: "utf8", windowsHide: true },
      );
      const imageName = stdout.match(/^"([^"]+)"/)?.[1];
      return imageName?.toLowerCase() === basename(execPath).toLowerCase();
    } catch {
      return false;
    }
  }
  if (process.platform === "linux") {
    try {
      return realpathSync(`/proc/${pid}/exe`) === realpathSync(execPath);
    } catch {
      return false;
    }
  }
  return true;
};

const terminateProcessTree = async (pid: number): Promise<void> => {
  if (process.platform === "win32") {
    try {
      await execFileAsync("taskkill.exe", ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
      });
    } catch {
      if (isProcessAlive(pid)) throw new Error(`无法结束进程 PID=${pid}`);
    }
    return;
  }
  process.kill(pid, "SIGKILL");
};

const waitForExit = async (pid: number, timeoutMs: number): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isProcessAlive(pid)) return true;
    await delay(100);
  }
  return !isProcessAlive(pid);
};

/** 已有实例假死时清理它，再拉起一个干净的新进程接管单实例锁 */
const replaceUnresponsiveInstance = async (): Promise<void> => {
  const metadata = readMetadata();
  if (
    !metadata ||
    metadata.pid === process.pid ||
    metadata.execPath !== process.execPath ||
    !isProcessAlive(metadata.pid)
  ) {
    const message =
      "已有实例无响应，但无法确认其进程信息。\n请打开任务管理器结束残留的 SPlayer-M1X 后重试。";
    systemLog.warn("[SingleInstance] 无法定位可安全结束的旧实例", metadata);
    dialog.showErrorBox("SPlayer-M1X 启动失败", message);
    app.exit(1);
    return;
  }

  if (!(await matchesExecutable(metadata.pid, metadata.execPath))) {
    systemLog.warn("[SingleInstance] 旧实例 PID 与程序不匹配，取消结束", metadata.pid);
    dialog.showErrorBox("SPlayer-M1X 启动失败", "检测到异常实例但无法确认程序身份，已取消结束。");
    app.exit(1);
    return;
  }

  systemLog.warn(`[SingleInstance] 旧实例 PID=${metadata.pid} 假死，强制结束并重新启动`);
  try {
    await terminateProcessTree(metadata.pid);
  } catch (error) {
    systemLog.error("[SingleInstance] 结束假死实例失败", error);
  }
  if (!(await waitForExit(metadata.pid, 3000))) {
    dialog.showErrorBox(
      "SPlayer-M1X 启动失败",
      `无法结束无响应的旧实例 PID=${metadata.pid}，请以管理员身份结束该进程后重试。`,
    );
    app.exit(1);
    return;
  }

  removeMetadataIfOwned(metadata.token);
  app.relaunch();
  app.exit(0);
};

const recoverFromDuplicateLaunch = async (): Promise<void> => {
  systemLog.warn("❌ 已有一个实例正在运行，尝试唤醒");
  if (await tryWakeExistingInstance()) {
    app.exit(0);
    return;
  }
  await replaceUnresponsiveInstance();
};

/**
 * 初始化单实例锁
 * @returns 如果当前实例获得了锁，返回 true；否则启动唤醒/接管流程并返回 false
 */
export const initSingleLock = (): boolean => {
  const gotTheLock = app.requestSingleInstanceLock();
  if (!gotTheLock) {
    void recoverFromDuplicateLaunch().catch((error) => {
      systemLog.error("[SingleInstance] 重复启动恢复失败", error);
      dialog.showErrorBox("SPlayer-M1X 启动失败", "无法唤醒或接管已有实例，请稍后重试。");
      app.exit(1);
    });
    return false;
  }

  app.on("second-instance", (_, commandLine) => {
    void (async () => {
      let protocolHandled = false;
      try {
        const { processProtocolFromCommand } = await import("./protocol");
        protocolHandled = processProtocolFromCommand(commandLine);
      } catch (error) {
        systemLog.warn("[SingleInstance] 处理自定义协议失败", error);
      }
      if (protocolHandled) {
        systemLog.info("🚀 第二个实例将要启动，通过 Custom Protocol");
      } else {
        systemLog.warn("❌ 第二个实例将要启动");
      }
      try {
        const { default: mainWindow } = await import("../windows/main-window");
        mainWindow.showWindow();
      } catch (error) {
        systemLog.warn("[SingleInstance] 显示现有主窗口失败", error);
      }
    })();
  });
  void startControlServer();
  return true;
};
