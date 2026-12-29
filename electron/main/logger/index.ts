// 日志输出
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "fs";
import { join } from "path";
import { formatWithOptions } from "util";
import { app } from "electron";
import { isDev } from "../utils/config";
import log from "electron-log";

// 日志文件路径
const logDir = isDev ? join(app.getPath("logs"), "dev") : join(app.getPath("logs"));

// 是否存在日志目录
if (!existsSync(logDir)) mkdirSync(logDir);

// 获取日期 - YYYY-MM-DD
const dateString = new Date().toISOString().slice(0, 10);
const logFilePath = join(logDir, `${dateString}.log`);

// 配置日志系统
// 控制台保留普通日志但过滤高频噪声；完整内容仍写入日志文件供排查
log.transports.console.useStyles = true;
log.transports.console.level = process.env.SPLAYER_VERBOSE_CONSOLE ? "debug" : "info";
const CONSOLE_LEVEL_COLORS: Record<string, string> = {
  warn: "\x1b[33m",
  error: "\x1b[31m",
  debug: "\x1b[90m",
  verbose: "\x1b[90m",
  silly: "\x1b[90m",
};
log.transports.console.format = ({ data, level, message }) => {
  const date = message.date || new Date();
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  const millis = String(date.getMilliseconds()).padStart(3, "0");
  const scope = typeof message.scope === "string" ? ` (${message.scope})` : "";
  const color = CONSOLE_LEVEL_COLORS[level] || "";
  const reset = color ? "\x1b[0m" : "";
  const text = formatWithOptions({ colors: false }, ...data);
  return [`${color}${time}.${millis} [${level.toUpperCase()}]${scope} ${text}${reset}`];
};
log.scope.labelPadding = false;
log.transports.file.level = "info"; // 仅记录 info 及以上级别
log.transports.file.resolvePathFn = (): string => logFilePath; // 日志文件路径
log.transports.file.maxSize = 2 * 1024 * 1024; // 文件最大 2MB

// 自动清理
const autoCleanLog = (daysToKeep: number = 30) => {
  try {
    const files = readdirSync(logDir);
    const now = Date.now();
    const msToKeep = daysToKeep * 24 * 60 * 60 * 1000;

    files.forEach((file) => {
      const filePath = join(logDir, file);
      const stats = statSync(filePath);

      // 如果文件修改时间早于 (当前时间 - 需要保留的天数)，则删除
      if (now - stats.mtimeMs > msToKeep) {
        unlinkSync(filePath);
        console.log(`已清理旧日志: ${file}`);
      }
    });
  } catch (err) {
    console.error("清理日志失败:", err);
  }
};

autoCleanLog();

// 仅过滤控制台的高频过程日志，文件保留完整内容
const CONSOLE_QUIET_INFO_SCOPES = new Set([
  "default",
  "store",
  "windows",
  "thumbar",
  "shortcut",
  "cache",
  "socket",
  "ipc",
  "tray",
  "renderer",
]);
const PROCESS_NOISE = [/^MPV stdout:/, /^音频设备已设置为:/, /^记录待应用的 MPV 初始音量:/];

log.hooks.push((message, _transport, transportName) => {
  if (transportName !== "console" || message.level !== "info") return message;
  const scope = typeof message.scope === "string" ? message.scope : "default";
  if (CONSOLE_QUIET_INFO_SCOPES.has(scope) || scope === "system") return false;
  const text = message.data.filter((item): item is string => typeof item === "string").join(" ");
  if (scope === "server") return text.includes("Starting AppServer") ? message : false;
  if (scope === "process" && PROCESS_NOISE.some((pattern) => pattern.test(text))) return false;
  return message;
});

// 绑定默认事件
const defaultLog = log.scope("default");
console.log = defaultLog.log;
console.info = defaultLog.info;
console.warn = defaultLog.warn;
console.error = defaultLog.error;

// 分作用域导出
export { defaultLog };
export const ipcLog = log.scope("ipc");
export const trayLog = log.scope("tray");
export const thumbarLog = log.scope("thumbar");
export const storeLog = log.scope("store");
export const updateLog = log.scope("update");
export const systemLog = log.scope("system");
export const configLog = log.scope("config");
export const windowsLog = log.scope("windows");
export const processLog = log.scope("process");
export const preloadLog = log.scope("preload");
export const rendererLog = log.scope("renderer");
export const shortcutLog = log.scope("shortcut");
export const serverLog = log.scope("server");
export const cacheLog = log.scope("cache");
export const socketLog = log.scope("socket");
