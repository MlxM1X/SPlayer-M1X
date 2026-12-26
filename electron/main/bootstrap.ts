import { app } from "electron";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import splashWindow from "./windows/splash-screen";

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
    await splashWindow.create();
    console.log("[Splash] 已显示，开始加载主进程");
    await import("./index");
  })
  .catch((error) => {
    console.error("[Bootstrap] 启动失败", error);
    app.exit(1);
  });
