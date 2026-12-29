import { ipcMain } from "electron";
import NeteaseCloudMusicApi from "@neteasecloudmusicapienhanced/api";
import { processLog } from "../logger";
import { uploadNcblStart, uploadNcblSettle, type ListenReportTrack } from "../services/ncbl-report";

interface ListenReportPayload {
  protocol: "weblog" | "ncbl";
  action: "start" | "settle";
  track: ListenReportTrack;
  cookies: Record<string, string>;
  playedSeconds?: number;
  endReason?: string;
}

const sourceNameOf = (track: ListenReportTrack): string => {
  if (track.resourceType === "dj" || track.sourceType === "radio") return "djradio";
  return track.sourceType === "song" ? "track" : track.sourceType;
};

/** 网页日志：startplay 与 play 使用网页端同款字段和 weapi 请求。 */
const sendWeblog = async (
  payload: ListenReportPayload,
): Promise<{ ok: boolean; message?: string }> => {
  const { track } = payload;
  const sourceId = track.sourceId || track.id;
  const sourceName = sourceNameOf(track);
  const sourceFields = {
    sourceId,
    source: sourceName,
    sourcetype: sourceName,
    ...(track.resourceType === "dj" && track.categoryId !== undefined
      ? { categoryId: track.categoryId }
      : {}),
  };
  const json =
    payload.action === "start"
      ? {
          id: track.id,
          type: track.resourceType,
          mainsite: "1",
          mainsiteWeb: "1",
          content: `id=${sourceId}`,
          ...sourceFields,
        }
      : {
          download: 0,
          end: "playend",
          id: track.id,
          time: Math.max(1, Math.round(payload.playedSeconds ?? 0)),
          type: track.resourceType,
          wifi: 0,
          mainsite: "1",
          mainsiteWeb: "1",
          content: `id=${sourceId}`,
          ...sourceFields,
        };
  try {
    const result = await (
      NeteaseCloudMusicApi as unknown as {
        weblog: (params: Record<string, unknown>) => Promise<{ body?: any }>;
      }
    ).weblog({
      data: {
        logs: JSON.stringify([{ action: payload.action === "start" ? "startplay" : "play", json }]),
      },
      cookie: payload.cookies,
    });
    const ok = result?.body?.code === 200 || result?.body?.data === "success";
    return ok
      ? { ok: true }
      : { ok: false, message: result?.body?.msg || "网页日志接口未确认成功" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
};

const validatePayload = (payload: ListenReportPayload): boolean => {
  if (!payload || !payload.track || !payload.cookies) return false;
  if (!["weblog", "ncbl"].includes(payload.protocol)) return false;
  if (!["start", "settle"].includes(payload.action)) return false;
  if (!/^[1-9]\d*$/.test(String(payload.track.id))) return false;
  return Boolean(payload.cookies.MUSIC_U);
};

export const initListenReportIpc = (): void => {
  ipcMain.handle("listen-report:send", async (_event, rawPayload: ListenReportPayload) => {
    if (!validatePayload(rawPayload)) return { ok: false, message: "上报参数或登录会话无效" };
    const { protocol, action, track, cookies } = rawPayload;
    if (protocol === "weblog") {
      // 只有启动时按设置记录开关；结算继续按已开始轮次处理
      return sendWeblog(rawPayload);
    }
    if (action === "start") return uploadNcblStart(track, cookies);
    return uploadNcblSettle(
      track,
      rawPayload.playedSeconds ?? 0,
      rawPayload.endReason || "ui",
      cookies,
    );
  });
  processLog.info("[ListenReport] 网易云听歌时长上报 IPC 已注册");
};
