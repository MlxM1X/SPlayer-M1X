import {
  DiscordConfigPayload,
  MetadataParam,
  PlaybackStatus,
  PlayModePayload,
  SystemMediaEvent,
  TimelinePayload,
} from "@emi";
import { app, ipcMain, nativeImage } from "electron";
import { join } from "path";
import { processLog } from "../logger";
import { loadNativeModule } from "../utils/native-loader";
import mainWindow from "../windows/main-window";

type EmiModule = typeof import("@emi");

/**
 * 外部媒体集成模块
 */
let emi: EmiModule | null = null;

const SYSTEM_COVER_MAX_EDGE = 512;
const SYSTEM_COVER_MAX_BYTES = 1024 * 1024;

const toByteBuffer = (raw: unknown): Buffer | undefined => {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw);
  if (raw instanceof ArrayBuffer) return Buffer.from(raw);
  return undefined;
};

/**
 * 在交给原生 SMTC 前统一转成小尺寸 JPEG。
 * Windows 锁屏媒体卡片对原始 1920 封面可能不显示，Wallpaper Engine 解码更宽松。
 */
const normalizeSystemCover = (raw: unknown): Buffer | undefined => {
  const source = toByteBuffer(raw);
  if (!source?.length) return undefined;

  try {
    const image = nativeImage.createFromBuffer(source);
    if (image.isEmpty()) {
      processLog.warn("[Media] 封面解码失败，已跳过缩略图更新");
      return undefined;
    }
    const { width, height } = image.getSize();
    const scale = Math.min(1, SYSTEM_COVER_MAX_EDGE / Math.max(width, height));
    const resized =
      scale < 1
        ? image.resize({
            width: Math.max(1, Math.round(width * scale)),
            height: Math.max(1, Math.round(height * scale)),
            quality: "best",
          })
        : image;
    const encoded = resized.toJPEG(90);
    if (!encoded.length || encoded.length > SYSTEM_COVER_MAX_BYTES) {
      processLog.warn("[Media] 封面压缩后仍超出系统缩略图限制");
      return undefined;
    }
    const finalSize = resized.getSize();
    processLog.debug(
      `[Media] 封面已规范化 ${width}x${height} → ${finalSize.width}x${finalSize.height}，` +
        `${source.length} → ${encoded.length} 字节`,
    );
    return encoded;
  } catch (error) {
    processLog.warn("[Media] 封面规范化失败", error);
    return undefined;
  }
};

/**
 * 派发事件到主窗口渲染进程
 */
const emitMediaEvent = (event: SystemMediaEvent) => {
  const mainWin = mainWindow.getWin();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("media-event", event);
  }
};

/** 初始化 EMI */
const initNativeMedia = () => {
  emi = loadNativeModule("external-media-integration.node", "external-media-integration");
  if (!emi) {
    processLog.warn("[Media] 找不到 EMI 模块，媒体集成功能将不可用");
    return;
  }

  try {
    const logDir = join(app.getPath("userData"), "logs", "external-media-integration");
    emi.initialize(logDir);
    processLog.info("[Media] EMI 已初始化");

    emi.registerEventHandler((event) => {
      emitMediaEvent(event);
    });

    emi.enableSystemMedia();
  } catch (e) {
    processLog.error("[Media] 初始化时失败", e);
  }
};

/** 初始化媒体 IPC */
const initMediaIpc = () => {
  // 初始化原生模块
  initNativeMedia();

  // 元数据更新
  ipcMain.on("media-update-metadata", (_, payload: MetadataParam) => {
    if (!emi) return;
    try {
      const coverData =
        process.platform === "win32"
          ? normalizeSystemCover(payload.coverData)
          : toByteBuffer(payload.coverData);
      emi.updateMetadata({
        ...payload,
        // IPC 结构化克隆后是 Uint8Array，napi 需要真正的 Buffer 才能接收字节
        coverData,
      });
    } catch (e) {
      processLog.error("[Media] 更新元数据失败", e);
    }
  });

  // 播放状态更新
  ipcMain.on("media-update-play-state", (_, payload: { status: PlaybackStatus }) => {
    if (!emi) return;
    try {
      emi.updatePlayState(payload);
    } catch (e) {
      processLog.error("[Media] 更新播放状态失败", e);
    }
  });

  // 播放速率更新
  ipcMain.on("media-update-playback-rate", (_, payload: { rate: number }) => {
    if (!emi) return;
    try {
      emi.updatePlaybackRate(payload.rate);
    } catch (e) {
      processLog.error("[Media] 更新播放速率失败", e);
    }
  });

  // 音量更新
  ipcMain.on("media-update-volume", (_, payload: { volume: number }) => {
    if (!emi) return;
    try {
      emi.updateVolume(payload.volume);
    } catch (e) {
      processLog.error("[Media] 更新音量失败", e);
    }
  });

  // 进度更新
  ipcMain.on("media-update-timeline", (_, payload: TimelinePayload) => {
    if (!emi) return;
    try {
      emi.updateTimeline(payload);
    } catch (e) {
      processLog.error("[Media] 更新进度失败", e);
    }
  });

  // 播放模式更新
  ipcMain.on("media-update-play-mode", (_, payload: PlayModePayload) => {
    if (!emi) return;
    try {
      emi.updatePlayMode(payload);
    } catch (e) {
      processLog.error("[Media] 更新播放模式失败", e);
    }
  });

  // Discord 启用
  ipcMain.on("discord-enable", () => {
    if (emi) {
      try {
        emi.enableDiscordRpc();
      } catch (e) {
        processLog.error("[Discord RPC] 启用失败", e);
      }
    }
  });

  // Discord 禁用
  ipcMain.on("discord-disable", () => {
    if (emi) {
      try {
        emi.disableDiscordRpc();
      } catch (e) {
        processLog.error("[Discord RPC] 禁用失败", e);
      }
    }
  });

  // Discord 更新配置
  ipcMain.on("discord-update-config", (_, payload: DiscordConfigPayload) => {
    if (emi) {
      try {
        emi.updateDiscordConfig(payload);
      } catch (e) {
        processLog.error("[Discord RPC] 更新配置失败", e);
      }
    }
  });

  processLog.info("[Media] 媒体 IPC 已初始化");
};

/**
 * 关闭媒体 IPC
 */
export const shutdownMedia = () => {
  if (emi) {
    try {
      emi.shutdown();
    } catch (e) {
      processLog.error("[Media] 关闭时出错", e);
    }
  }

  processLog.info("[Media] 媒体 IPC 已关闭");
};

export default initMediaIpc;
