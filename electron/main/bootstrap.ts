import { app } from "electron";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import splashWindow from "./windows/splash-screen";

// 必须在 app ready 前禁用 Chromium 自带媒体会话，否则会与原生 SMTC 并存成两个媒体卡片
if (["win32", "linux", "darwin"].includes(process.platform)) {
  app.commandLine.appendSwitch("disable-features", "HardwareMediaKeyHandling,MediaSessionService");
}
if (process.platform === "win32") {
  // GPU 稳定性配置：禁用 GPU 进程崩溃次数限制，允许 GPU 进程自动恢复
  app.commandLine.appendSwitch("disable-gpu-process-crash-limit");
}

// 便携/隔离模式必须在 Electron ready 与子进程启动前设置 userData，
// 否则配置与登录令牌会分到不同目录。
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const userDataPath = join(process.env.PORTABLE_EXECUTABLE_DIR, "UserData");
  if (!existsSync(userDataPath)) mkdirSync(userDataPath, { recursive: true });
  app.setPath("userData", userDataPath);
}

// 只加载 Splash 所需的最小模块，先显示再加载重型主进程
app
  .whenReady()
  .then(async () => {
    // 必须在创建 Splash 之前判定单实例，重复启动只负责唤醒旧实例或接管
    const { initSingleLock } = await import("./utils/single-lock");
    if (!initSingleLock()) return;
    await splashWindow.create();
    console.log("[Splash] 已显示，开始加载主进程");
    await import("./index");
  })
  .catch((error) => {
    console.error("[Bootstrap] 启动失败", error);
    app.exit(1);
  });
