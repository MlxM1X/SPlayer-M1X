#!/usr/bin/env node

/**
 * 跨平台开发启动脚本
 * 自动检测操作系统并设置相应的字符编码
 */

import { execSync, spawn } from "child_process";
import { existsSync, readdirSync, statSync } from "fs";
import os from "os";
import path from "path";

// 检测操作系统平台
const platform = os.platform();
const isWindows = platform === "win32";
const isMacOS = platform === "darwin";
const projectRoot = path.resolve(import.meta.dirname, "..");
const nativeModules = ["external-media-integration", "tools"];

if (isWindows) nativeModules.push("taskbar-lyric");

// 读取源码的最新修改时间，用于判断原生模块是否过期
const getLatestMtime = (target: string): number => {
  if (!existsSync(target)) return 0;
  const stat = statSync(target);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let latest = 0;
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    const fullPath = path.join(target, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, getLatestMtime(fullPath));
    } else if (/\.(rs|toml)$/.test(entry.name)) {
      latest = Math.max(latest, statSync(fullPath).mtimeMs);
    }
  }
  return latest;
};

// 只在缺少产物、源码变化或依赖锁变化时重新编译原生模块
const needsNativeBuild = (): boolean => {
  if (process.env.SPLAYER_FORCE_NATIVE_BUILD === "1") return true;
  const workspaceMtime = Math.max(
    getLatestMtime(path.join(projectRoot, "Cargo.toml")),
    getLatestMtime(path.join(projectRoot, "Cargo.lock")),
  );
  return nativeModules.some((name) => {
    const moduleDir = path.join(projectRoot, "native", name);
    const output = path.join(moduleDir, `${name}.node`);
    if (!existsSync(output)) return true;
    const outputMtime = statSync(output).mtimeMs;
    if (workspaceMtime > outputMtime) return true;
    return [
      path.join(moduleDir, "Cargo.toml"),
      path.join(moduleDir, "build.rs"),
      path.join(moduleDir, "src"),
    ].some((input) => getLatestMtime(input) > outputMtime);
  });
};

if (process.env.SKIP_NATIVE_BUILD === "true") {
  console.log("⏭️ 已设置 SKIP_NATIVE_BUILD，跳过原生模块检查");
} else {
  console.log("🔎 检查原生模块是否需要重新编译...");
  if (needsNativeBuild()) {
    console.log("🧱 原生模块有更新，开始编译...");
    execSync("pnpm build:native -- --dev", {
      cwd: projectRoot,
      stdio: "inherit",
      env: { ...process.env },
    });
    console.log("✅ 原生模块编译完成");
  } else {
    console.log("✅ 原生模块已是最新，跳过重复编译");
  }
}

console.log(`🚀 检测到操作系统: ${platform}`);

// 设置环境变量
const env: NodeJS.ProcessEnv = { ...process.env };

const startElectronVite = (): void => {
  console.log("🔧 正在启动 Electron Vite 开发服务器...");

  // 设置 Node.js 选项
  env.NODE_OPTIONS = [env.NODE_OPTIONS, "--max-old-space-size=4096"].filter(Boolean).join(" ");

  // 传递给 electron-vite 的参数
  const runArgs = ["dev"];
  // 前两个参数分别是 node 和此脚本的路径，丢弃它们
  const args = process.argv.slice(2);
  // 添加参数
  if (args.length > 0) {
    runArgs.push(...args);
  }

  const electronViteBin = path.join(
    projectRoot,
    "node_modules",
    "electron-vite",
    "bin",
    "electron-vite.js",
  );
  const electronVite = spawn(process.execPath, [electronViteBin, ...runArgs], {
    stdio: "inherit",
    env,
    cwd: projectRoot,
  });

  electronVite.on("close", (code) => {
    console.log(`\n🏁 开发服务器已停止 (退出码: ${code})`);
    process.exit(code ?? 0);
  });

  electronVite.on("error", (err) => {
    console.error("❌ 启动失败:", err.message);
    process.exit(1);
  });

  // 优雅退出处理
  process.on("SIGINT", () => {
    console.log("\n🛑 正在停止开发服务器...");
    electronVite.kill("SIGINT");
  });

  process.on("SIGTERM", () => {
    console.log("\n🛑 正在停止开发服务器...");
    electronVite.kill("SIGTERM");
  });
};

if (isWindows) {
  console.log("Windows 环境 - 正在设置代码页为 UTF-8");
  // Windows 环境下先执行 chcp 65001
  const chcp = spawn("chcp.com", ["65001"], {
    stdio: "inherit",
    env,
  });

  chcp.on("close", (code) => {
    if (code === 0) {
      console.log("✅ 代码页设置成功");
      startElectronVite();
    } else {
      console.warn("⚠️  代码页设置失败，继续启动...");
      startElectronVite();
    }
  });
} else {
  // macOS 和 Linux 环境
  console.log(`🐧 ${isMacOS ? "macOS" : "Linux"} 环境 - 正在设置 UTF-8 编码`);
  const langVar = env.LC_ALL || env.LANG || "";
  if (langVar.endsWith("UTF-8")) {
    console.log("✅ 当前环境已设置 UTF-8 编码");
  } else {
    if (langVar.startsWith("zh_CN")) {
      env.LC_ALL = "zh_CN.UTF-8";
      env.LANG = "zh_CN.UTF-8";
    } else {
      env.LC_ALL = "en_US.UTF-8";
      env.LANG = "en_US.UTF-8";
    }
  }
  setTimeout(() => startElectronVite(), 0);
}
