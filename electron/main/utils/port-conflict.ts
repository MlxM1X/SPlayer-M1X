import { app, BrowserWindow, dialog } from "electron";
import { execFile } from "node:child_process";
import { readlinkSync } from "node:fs";
import { promisify } from "node:util";
import { APP_NAME } from "@shared";
import { systemLog } from "../logger";
import splashWindow from "../windows/splash-screen";
import logoIcon from "../../../public/icons/logo.ico?asset";

const execFileAsync = promisify(execFile);
const OWN_INSTANCE_WAKE_TIMEOUT_MS = 5000;

interface PortOccupant {
  pid?: number;
  processName?: string;
  executablePath?: string;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const getWindowsProcessInfo = async (pid: number): Promise<PortOccupant> => {
  let processName: string | undefined;
  let executablePath: string | undefined;
  try {
    const { stdout } = await execFileAsync(
      "tasklist.exe",
      ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"],
      { encoding: "utf8", windowsHide: true },
    );
    processName = stdout.match(/^"([^"]+)"/)?.[1];
  } catch {
    // 查询失败时仍可用 PID 尝试识别
  }
  try {
    const command =
      `$ErrorActionPreference='Stop'; ` +
      `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').ExecutablePath`;
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      { encoding: "utf8", windowsHide: true, timeout: 5000 },
    );
    executablePath = stdout.trim() || undefined;
  } catch {
    // 没有权限读取路径时视为无法安全结束
  }
  return { pid, processName, executablePath };
};

const getWindowsOccupant = async (port: number): Promise<PortOccupant | null> => {
  try {
    const { stdout } = await execFileAsync("netstat.exe", ["-ano", "-p", "tcp"], {
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    });
    for (const line of stdout.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 5 || parts[0].toUpperCase() !== "TCP") continue;
      const local = parts[1] || "";
      if (!local.endsWith(`:${port}`)) continue;
      const foreign = parts[2] || "";
      if (!foreign.endsWith(":0")) continue;
      const pid = Number(parts[parts.length - 1]);
      if (Number.isSafeInteger(pid) && pid > 0) return getWindowsProcessInfo(pid);
    }
  } catch (error) {
    systemLog.warn("[PortConflict] 查询端口占用进程失败", error);
  }
  return null;
};

const getUnixOccupant = async (port: number): Promise<PortOccupant | null> => {
  try {
    const { stdout } = await execFileAsync(
      "lsof",
      ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fpc"],
      { encoding: "utf8", windowsHide: true, timeout: 4000 },
    );
    const pidLine = stdout.split(/\r?\n/).find((line) => line.startsWith("p"));
    const commandLine = stdout.split(/\r?\n/).find((line) => line.startsWith("c"));
    const pid = pidLine ? Number(pidLine.slice(1)) : undefined;
    const processName = commandLine?.slice(1);
    let executablePath: string | undefined;
    if (pid && process.platform === "linux") {
      try {
        executablePath = readlinkSync(`/proc/${pid}/exe`);
      } catch {
        // 忽略无法读取的可执行文件路径
      }
    }
    return pid && Number.isSafeInteger(pid) && pid > 0
      ? { pid, processName, executablePath }
      : null;
  } catch {
    return null;
  }
};

const getPortOccupant = async (port: number): Promise<PortOccupant | null> =>
  process.platform === "win32" ? getWindowsOccupant(port) : getUnixOccupant(port);

/**
 * 只接受本程序的 API 标识，或与当前进程完全相同的可执行文件。
 * 同为 electron.exe 的其它项目不满足这两个条件，不会被当作自己人。
 */
const isOwnInstance = async (occupant: PortOccupant | null, port: number): Promise<boolean> => {
  let apiIsOurs = false;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api`, {
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const identity = (await response.json()) as { name?: unknown };
      apiIsOurs = identity.name === `${APP_NAME} API`;
    }
  } catch {
    // API 可能因为旧实例假死而没有响应
  }
  if (apiIsOurs) return true;

  const executablePath = occupant?.executablePath?.trim();
  if (!executablePath || !occupant?.pid) return false;
  const normalize = (value: string) =>
    process.platform === "win32" ? value.replace(/\//g, "\\").toLowerCase() : value;
  const currentExecutable = normalize(process.execPath);
  const targetExecutable = normalize(executablePath);
  // 开发版与发行版的可执行文件名可能不同，都只按当前进程的真实绝对路径确认
  // 不能按进程名（例如 electron.exe）做模糊匹配，避免误伤其它 Electron 应用
  if (targetExecutable === currentExecutable) return true;
  return false;
};

const wakeOwnInstance = async (port: number): Promise<boolean> => {
  const deadline = Date.now() + OWN_INSTANCE_WAKE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/instance/activate`, {
        method: "POST",
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        const result = (await response.json()) as { ok?: unknown; pid?: unknown };
        if (result.ok === true) {
          systemLog.info("[PortConflict] 已唤醒占用端口的同程序实例");
          return true;
        }
      }
    } catch {
      // 旧实例可能没有该端点或暂时无响应
    }
    await delay(250);
  }
  return false;
};

const terminateOccupant = async (pid: number): Promise<void> => {
  if (process.platform === "win32") {
    try {
      await execFileAsync("taskkill.exe", ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
      });
    } catch {
      if (isAlive(pid)) throw new Error(`无法结束旧实例 PID=${pid}`);
    }
    return;
  }
  process.kill(pid, "SIGKILL");
};

const waitForExit = async (pid: number, timeoutMs: number): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return true;
    await delay(100);
  }
  return !isAlive(pid);
};

/** 第三方占用：Electron 原生 warning 对话框，等待用户重试或退出 */
const showPortConflictDialog = async (
  port: number,
  occupant: PortOccupant | null,
): Promise<"retry" | "exit"> => {
  const processName = occupant?.processName || "未知程序";
  const pid = occupant?.pid ? String(occupant.pid) : "未知";
  const occupiedLine = `本地端口 ${port} 被占用。`;
  const processLine = `占用程序：${processName} (PID: ${pid})`;
  const owner = new BrowserWindow({
    show: false,
    width: 1,
    height: 1,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: "SPlayer-M1X",
    icon: logoIcon,
  });
  owner.setAlwaysOnTop(true, "screen-saver");
  // 先创建隐藏 owner 保持应用有窗口，再立即销毁 Splash，避免触发 window-all-closed 退出
  splashWindow.destroy();
  try {
    app.focus({ steal: true });
    const { response } = await dialog.showMessageBox(owner, {
      type: "warning",
      title: "SPlayer-M1X",
      message: "SPlayer-M1X 无法启动 >_<",
      detail: `${occupiedLine}\n${processLine}\n\n请尝试退出占用的程序并点击重试。`,
      buttons: ["重试", "退出"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    return response === 0 ? "retry" : "exit";
  } finally {
    if (!owner.isDestroyed()) owner.destroy();
  }
};

export const resolvePortConflict = async (port: number): Promise<"retry" | "exit"> => {
  const occupant = await getPortOccupant(port);
  const own = await isOwnInstance(occupant, port);
  if (own) {
    systemLog.warn(`[PortConflict] 端口 ${port} 被同程序实例占用 PID=${occupant?.pid ?? "未知"}`);
    if (await wakeOwnInstance(port)) return "exit";
    if (!occupant?.pid) {
      systemLog.warn("[PortConflict] 无法定位同程序旧实例 PID，不能安全结束");
      return showPortConflictDialog(port, occupant);
    }
    systemLog.warn(`[PortConflict] 旧实例无法唤醒，结束 PID=${occupant.pid} 后接管`);
    try {
      await terminateOccupant(occupant.pid);
    } catch (error) {
      systemLog.error("[PortConflict] 结束旧实例失败", error);
    }
    if (!(await waitForExit(occupant.pid, 3000))) {
      systemLog.error(`[PortConflict] 旧实例 PID=${occupant.pid} 未退出，取消接管`);
      return "exit";
    }
    return "retry";
  }
  return showPortConflictDialog(port, occupant);
};
