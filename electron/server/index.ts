import { APP_AUTHOR, APP_NAME } from "@shared";
import { join } from "path";
import { isDev } from "../main/utils/config";
import { serverLog } from "../main/logger";
import { initNcmAPI } from "./netease";
import { initUnblockAPI } from "./unblock";
import { initControlAPI } from "./control";
import { initQQMusicAPI } from "./qqmusic";
import fastifyCookie from "@fastify/cookie";
import fastifyMultipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import fastify from "fastify";
import { resolvePortConflict } from "../main/utils/port-conflict";

const initAppServer = async () => {
  // fork 独立默认端口，确保可与原版 SPlayer 同时运行
  const port = Number(process.env["VITE_SERVER_PORT"] || 25886);
  while (true) {
    try {
      const server = fastify({
        routerOptions: {
          // 忽略尾随斜杠
          ignoreTrailingSlash: true,
        },
      });
      // 注册插件
      server.register(fastifyCookie);
      server.register(fastifyMultipart);
      // 生产环境启用静态文件
      if (!isDev) {
        serverLog.info("📂 Serving static files from /renderer");
        server.register(fastifyStatic, {
          root: join(__dirname, "../renderer"),
        });
      }
      // 声明
      server.get("/api", (_, reply) => {
        reply.send({
          name: `${APP_NAME} API`,
          description: `${APP_NAME} API service`,
          author: "@imsyy",
          maintainer: APP_AUTHOR,
          list: [
            {
              name: "NeteaseCloudMusicApi",
              url: "/api/netease",
            },
            {
              name: "UnblockAPI",
              url: "/api/unblock",
            },
            {
              name: "ControlAPI",
              url: "/api/control",
            },
            {
              name: "QQMusicAPI",
              url: "/api/qqmusic",
            },
          ],
        });
      });
      // 供端口被同程序旧实例占用时请求显示主窗口
      server.post("/api/instance/activate", async () => {
        const { activateMainWindow } = await import("../main/utils/single-lock");
        return activateMainWindow();
      });
      // 注册接口
      server.register(initNcmAPI, { prefix: "/api" });
      server.register(initUnblockAPI, { prefix: "/api" });
      server.register(initControlAPI, { prefix: "/api" });
      server.register(initQQMusicAPI, { prefix: "/api" });
      try {
        await server.listen({ port, host: "127.0.0.1" });
      } catch (error) {
        try {
          await server.close();
        } catch {
          // 忽略失败实例的关闭异常
        }
        if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
        serverLog.warn(`端口 ${port} 已被占用，等待处理`);
        // 弹窗等待或唤醒/接管旧实例期间不继续创建窗口和托盘
        const choice = await resolvePortConflict(port);
        if (choice === "exit") return null;
        continue;
      }
      serverLog.info(`🌐 Starting AppServer on port ${port}`);
      return server;
    } catch (error) {
      serverLog.error("🚫 AppServer failed to start");
      throw error;
    }
  }
};

export default initAppServer;
