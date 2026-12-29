import { watch } from "vue";
import { useMusicStore, useSettingStore, useStatusStore, type ListenReportMode } from "@/stores";
import type { SongType } from "@/types/main";
import { QualityType } from "@/types/main";
import { getCookie } from "@/utils/cookie";

interface ReportTrack {
  id: string;
  resourceType: "song" | "dj";
  sourceId: string;
  sourceType: "song" | "radio";
  title: string;
  artist: string;
  bitrate: number;
  level: string;
  fee: number;
  durationSec: number;
}

interface PlaybackRound {
  track: ReportTrack;
  account: string;
  mode: Exclude<ListenReportMode, "off">;
  started: boolean;
  playedMs: number;
  playingSince: number | null;
  thresholdMs: number;
  startPromise: Promise<ReportResult> | null;
}

interface ReportResult {
  ok: boolean;
  message?: string;
}

interface AudioReportSource {
  // 只消费 AudioManager 转发的通用播放事件
  addEventListener: (...args: any[]) => void;
  duration: number;
}

const MAX_PENDING_REPORTS = 16;
let pendingReports = 0;
let currentRound: PlaybackRound | null = null;
let initialized = false;

const collectCookies = (): Record<string, string> => {
  const cookies: Record<string, string> = {};
  for (const part of document.cookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    cookies[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith("cookie-")) {
      cookies[key.slice(7)] = localStorage.getItem(key) || "";
    }
  }
  const token = getCookie("MUSIC_U");
  if (token) cookies.MUSIC_U = token;
  return cookies;
};

const toQualityFields = (quality: QualityType | undefined) => {
  switch (quality) {
    case QualityType.Master:
    case QualityType.Dolby:
    case QualityType.Spatial:
    case QualityType.Surround:
    case QualityType.HiRes:
    case QualityType.SQ:
      return { bitrate: 999, level: "lossless" };
    case QualityType.HQ:
      return { bitrate: 320, level: "exhigh" };
    case QualityType.MQ:
      return { bitrate: 192, level: "higher" };
    default:
      return { bitrate: 128, level: "higher" };
  }
};

/** 将当前播放歌曲转换成网易云资源元数据；只接受网易云在线数字 ID。 */
export const toListenReportTrack = (
  song: SongType | null | undefined,
  durationMs: number,
  currentQuality?: QualityType,
): ReportTrack | null => {
  if (!song || song.path || song.type === "streaming" || song.serverType) return null;
  const id = String(song.id ?? "");
  if (!/^[1-9]\d*$/.test(id)) return null;
  const isRadio = song.type === "radio" || Boolean(song.dj);
  const artists = Array.isArray(song.artists)
    ? song.artists.map((artist) => artist.name).join(" / ")
    : String(song.artists || "");
  const quality = toQualityFields(currentQuality ?? song.quality);
  const fee = [1, 4, 8].includes(Number(song.free)) ? Number(song.free) : 0;
  const durationSec = Math.max(1, Math.round(durationMs / 1000));
  return {
    id,
    resourceType: isRadio ? "dj" : "song",
    sourceId: isRadio ? String(song.dj?.radioId ?? song.id) : id,
    sourceType: isRadio ? "radio" : "song",
    title: song.name || "未知曲目",
    artist: artists || "未知艺术家",
    bitrate: quality.bitrate,
    level: quality.level,
    fee,
    durationSec,
  };
};

const sendReport = async (
  round: PlaybackRound,
  action: "start" | "settle",
  cookies: Record<string, string>,
  extra: { playedSeconds?: number; endReason?: string } = {},
): Promise<ReportResult> => {
  if (pendingReports >= MAX_PENDING_REPORTS) {
    return { ok: false, message: "同时上报的任务过多，本次已跳过" };
  }
  pendingReports++;
  try {
    const result = (await window.electron?.ipcRenderer.invoke("listen-report:send", {
      protocol: round.mode,
      action,
      track: round.track,
      cookies,
      ...extra,
    })) as ReportResult | undefined;
    if (!result?.ok) {
      console.warn(
        `[ListenReport] ${round.mode}/${action} 上报失败：${result?.message || "未知错误"}`,
      );
    }
    return result ?? { ok: false, message: "主进程未返回结果" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[ListenReport] ${round.mode}/${action} 上报异常：${message}`);
    return { ok: false, message };
  } finally {
    pendingReports--;
  }
};

const canReport = (round: PlaybackRound, cookies: Record<string, string>): boolean => {
  const settingStore = useSettingStore();
  return (
    settingStore.listenReportMode !== "off" &&
    Boolean(round.account) &&
    round.account === cookies.MUSIC_U
  );
};

const beginRound = (round: PlaybackRound): void => {
  if (round.started || round.playingSince == null) return;
  round.started = true;
  const cookies = collectCookies();
  if (!canReport(round, cookies)) return;
  round.startPromise = sendReport(round, "start", cookies);
};

const settleRound = (round: PlaybackRound, endReason: string): void => {
  if (round.playingSince != null) {
    round.playedMs += Date.now() - round.playingSince;
    round.playingSince = null;
  }
  const playedMs = round.playedMs;
  if (!round.started || playedMs <= 0 || playedMs < round.thresholdMs) return;
  const cookies = collectCookies();
  if (!canReport(round, cookies)) return;
  const playedSeconds = Math.max(1, Math.round(playedMs / 1000));
  void (async () => {
    if (round.startPromise) await round.startPromise;
    await sendReport(round, "settle", cookies, { playedSeconds, endReason });
  })();
};

const finishCurrentRound = (endReason: string): void => {
  const round = currentRound;
  currentRound = null;
  if (round) settleRound(round, endReason);
};

/** 播放器真正开始出声时调用：新歌建立轮次，暂停恢复继续原轮次。 */
export const onListenPlay = (song: SongType, durationMs: number): void => {
  const settingStore = useSettingStore();
  const statusStore = useStatusStore();
  const mode = settingStore.listenReportMode;
  const cookies = collectCookies();
  const track = toListenReportTrack(song, durationMs, statusStore.songQuality);
  if (mode === "off" || !cookies.MUSIC_U || !track) {
    finishCurrentRound("ui");
    return;
  }
  if (
    currentRound &&
    (currentRound.track.id !== track.id ||
      currentRound.track.resourceType !== track.resourceType ||
      currentRound.account !== cookies.MUSIC_U ||
      currentRound.mode !== mode)
  ) {
    finishCurrentRound("ui");
  }
  if (!currentRound) {
    const durationSec = track.durationSec;
    currentRound = {
      track,
      account: cookies.MUSIC_U,
      mode,
      started: false,
      playedMs: 0,
      playingSince: null,
      thresholdMs: durationSec > 0 ? Math.min(durationSec / 2, 240) * 1000 : Infinity,
      startPromise: null,
    };
  }
  if (currentRound.playingSince == null) currentRound.playingSince = Date.now();
  beginRound(currentRound);
};

export const onListenPause = (): void => {
  if (currentRound?.playingSince != null) {
    currentRound.playedMs += Date.now() - currentRound.playingSince;
    currentRound.playingSince = null;
  }
};

export const onListenEnded = (): void => finishCurrentRound("playend");
export const onListenStopped = (): void => finishCurrentRound("ui");
export const onListenBeforeUnload = (): void => finishCurrentRound("ui");

/** 初始化监听；重复调用不会重复绑定。 */
export const initListenReport = (audioManager: AudioReportSource): void => {
  if (initialized) return;
  initialized = true;
  const settingStore = useSettingStore();
  const musicStore = useMusicStore();
  const statusStore = useStatusStore();
  const durationMs = () =>
    audioManager.duration * 1000 || statusStore.duration || musicStore.playSong.duration || 0;
  audioManager.addEventListener("play", () => {
    onListenPlay(musicStore.playSong, durationMs());
  });
  audioManager.addEventListener("pause", onListenPause);
  audioManager.addEventListener("ended", onListenEnded);
  audioManager.addEventListener("emptied", onListenStopped);
  window.addEventListener("beforeunload", onListenBeforeUnload);
  watch(
    () => settingStore.listenReportMode,
    (mode, oldMode) => {
      if (currentRound && (mode === "off" || mode !== oldMode)) finishCurrentRound("ui");
    },
  );
};
