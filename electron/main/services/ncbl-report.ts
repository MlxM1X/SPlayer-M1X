import { randomBytes, randomUUID } from "node:crypto";
import * as zlib from "node:zlib";

/** NCBL v3 播放日志：PLV 记录播放资源，PLD 记录本轮最终实际收听秒数。 */
export interface ListenReportTrack {
  id: string;
  resourceType: "song" | "dj";
  sourceId: string;
  sourceType: "song" | "list" | "album" | "artist" | "radio";
  categoryId?: number;
  title: string;
  artist: string;
  bitrate: number;
  level: string;
  fee: number;
  durationSec: number;
}

interface NcblContext {
  app: {
    channel: string;
    version: string;
    versionCode: string;
  };
  device: {
    id: string;
    cid: string;
    ti: string;
    sign: string;
    model: string;
    nnid: string;
    nuid: string;
    csrf: string;
    systemType: string;
    systemVersion: string;
  };
  auth: { token: string; sessionId: string; vipType: string };
}

const CLIENT_LOG3_DOMAIN = "https://clientlog3.music.163.com";
const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];
const RSA_N = 0xfd90bd466ff9bc8a3fec2fbcf263b90d5c564879fa5d7aab89b31c1d5cb4139dn;
const RSA_E = 65537n;
const MAGIC = Buffer.from("NCBL", "ascii");
const NCBL_VERSION = 3;
const HEADER_FIXED_LEN = 70;
const META_BLOCK_TYPE = 0x4343;
const DEFAULT_MAX_FRAME = 0x8000;
const FIELD_SEP = "\x01";

const rotl = (x: number, n: number): number => ((x << n) | (x >>> (32 - n))) >>> 0;

const quarterRound = (state: Uint32Array, a: number, b: number, c: number, d: number): void => {
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] ^= state[a];
  state[d] = rotl(state[d], 16);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] ^= state[c];
  state[b] = rotl(state[b], 12);
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] ^= state[a];
  state[d] = rotl(state[d], 8);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] ^= state[c];
  state[b] = rotl(state[b], 7);
};

const chachaBlock = (key: Buffer, counter: number, nonce: Buffer): Buffer => {
  const state = new Uint32Array(16);
  state.set(SIGMA, 0);
  for (let i = 0; i < 8; i++) state[4 + i] = key.readUInt32LE(i * 4);
  state[12] = counter >>> 0;
  state[13] = nonce.readUInt32LE(0);
  state[14] = nonce.readUInt32LE(4);
  state[15] = nonce.readUInt32LE(8);
  const work = state.slice();
  for (let i = 0; i < 10; i++) {
    quarterRound(work, 0, 4, 8, 12);
    quarterRound(work, 1, 5, 9, 13);
    quarterRound(work, 2, 6, 10, 14);
    quarterRound(work, 3, 7, 11, 15);
    quarterRound(work, 0, 5, 10, 15);
    quarterRound(work, 1, 6, 11, 12);
    quarterRound(work, 2, 7, 8, 13);
    quarterRound(work, 3, 4, 9, 14);
  }
  const out = Buffer.allocUnsafe(64);
  for (let i = 0; i < 16; i++) out.writeUInt32LE((work[i] + state[i]) >>> 0, i * 4);
  return out;
};

const chacha20 = (key: Buffer, counter: number, nonce: Buffer, data: Buffer): Buffer => {
  const out = Buffer.allocUnsafe(data.length);
  for (let offset = 0; offset < data.length; offset += 64) {
    const block = chachaBlock(key, (counter + (offset >>> 6)) >>> 0, nonce);
    const end = Math.min(offset + 64, data.length);
    for (let i = offset; i < end; i++) out[i] = data[i] ^ block[i - offset];
  }
  return out;
};

const beToBig = (buf: Buffer): bigint => {
  let value = 0n;
  for (const byte of buf) value = (value << 8n) | BigInt(byte);
  return value;
};

const bigToBe = (value: bigint, len: number): Buffer => {
  const out = Buffer.alloc(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
};

const modPow = (base: bigint, exp: bigint, mod: bigint): bigint => {
  let result = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return result;
};

const rsaWrap = (key: Buffer): Buffer => bigToBe(modPow(beToBig(key), RSA_E, RSA_N), 32);

const compressBody = (buf: Buffer): Buffer => {
  const zstd = (zlib as unknown as { zstdCompressSync?: (input: Buffer) => Buffer })
    .zstdCompressSync;
  if (!zstd) throw new Error("当前运行时不支持 zstd，无法进行 NCBL 上报");
  return zstd(buf);
};

export const encryptNCBL = (meta: string | Buffer, body: string | Buffer): Buffer => {
  const metaBuf = Buffer.isBuffer(meta) ? meta : Buffer.from(meta, "utf-8");
  const bodyBuf = Buffer.isBuffer(body) ? body : Buffer.from(body, "utf-8");
  const keyA = randomBytes(32);
  if (keyA[0] >= 0xa3) keyA[0] = 0xa2;
  const keyB = rsaWrap(keyA);
  const uuid = randomBytes(16);
  uuid[6] = (uuid[6] & 0x0f) | 0x40;
  uuid[8] = (uuid[8] & 0x3f) | 0x80;
  const nonce = uuid.subarray(0, 12);
  const counter = uuid.readUInt32LE(12) >>> 2;
  const baseSeq = randomBytes(2).readUInt16LE(0);
  const metaCipher = chacha20(keyB, counter, nonce, metaBuf);
  const metaHead = Buffer.allocUnsafe(4);
  metaHead.writeUInt16LE(META_BLOCK_TYPE, 0);
  metaHead.writeUInt16LE(metaCipher.length, 2);
  const metaBlock = Buffer.concat([metaHead, metaCipher]);
  const headerLen = HEADER_FIXED_LEN + metaBlock.length;
  const compressed = compressBody(bodyBuf);
  const frames: Buffer[] = [];
  let seq = baseSeq;
  for (let offset = 0; offset < compressed.length || offset === 0; offset += DEFAULT_MAX_FRAME) {
    const slice = compressed.subarray(offset, offset + DEFAULT_MAX_FRAME);
    const cipher = chacha20(keyA, counter, nonce, slice);
    const head = Buffer.allocUnsafe(6);
    head.writeUInt16LE(cipher.length, 0);
    head.writeUInt32LE(seq >>> 0, 2);
    frames.push(head, cipher);
    seq++;
    if (compressed.length === 0) break;
  }
  const trailing = Buffer.concat(frames);
  const frameCount = seq - baseSeq;
  const header = Buffer.alloc(HEADER_FIXED_LEN);
  MAGIC.copy(header, 0);
  header.writeUInt32LE(NCBL_VERSION, 4);
  header.writeUInt16LE(headerLen, 8);
  uuid.copy(header, 10);
  keyB.copy(header, 26);
  header.writeUInt32LE(baseSeq >>> 0, 58);
  header.writeUInt32LE((baseSeq + frameCount - 1) >>> 0, 62);
  header.writeUInt32LE(trailing.length, 66);
  return Buffer.concat([header, metaBlock, trailing]);
};

const extractContext = (raw: Record<string, string>): NcblContext => {
  const cookies: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) cookies[key] = String(value ?? "");
  const randomCid = `${randomBytes(3).toString("hex")}.${Date.now()}.01.0`;
  return {
    app: {
      channel: cookies.channel || "netease",
      version: cookies.appver || "3.1.37",
      versionCode: cookies.versioncode || "205354",
    },
    device: {
      id: cookies.deviceId || cookies.sDeviceId || "",
      cid: cookies.WNMCID || randomCid,
      ti: cookies.NMTID || "",
      sign: cookies.clientSign || "",
      model: cookies.mode || cookies.mobilename || "",
      nnid: cookies._ntes_nnid || ",",
      nuid: cookies._ntes_nuid || "",
      csrf: cookies.__csrf || "",
      systemType: "pc",
      systemVersion: cookies.osver || "Microsoft-Windows-10-Professional-build-19045-64bit",
    },
    auth: {
      token: cookies.MUSIC_U || "",
      sessionId: cookies["JSESSIONID-WYYY"] || "",
      vipType: cookies.vipType || "",
    },
  };
};

const buildCookieStr = (ctx: NcblContext): string =>
  [
    `JSESSIONID-WYYY=${ctx.auth.sessionId}`,
    `MUSIC_U=${ctx.auth.token}`,
    `NMTID=${ctx.device.ti}`,
    `WEVNSM=1.0.0`,
    `WNMCID=${ctx.device.cid}`,
    `__csrf=${ctx.device.csrf}`,
    "__remember_me=true",
    "_iuqxldmzr_=33",
    `_ntes_nnid=${ctx.device.nnid}`,
    `_ntes_nuid=${ctx.device.nuid}`,
    `appver=${ctx.app.version}.${ctx.app.versionCode}`,
    `channel=${ctx.app.channel}`,
    `clientSign=${ctx.device.sign}`,
    `deviceId=${ctx.device.id}`,
    `mode=${ctx.device.model}`,
    "ntes_kaola_ad=1",
    "os=pc",
    `osver=${ctx.device.systemVersion}`,
  ].join("; ");

const buildMetaJson = (ctx: NcblContext): string =>
  JSON.stringify({
    "JSESSIONID-WYYY": ctx.auth.sessionId,
    MUSIC_U: ctx.auth.token,
    NMTID: ctx.device.ti,
    WEVNSM: "1.0.0",
    WNMCID: ctx.device.cid,
    __csrf: ctx.device.csrf,
    _iuqxldmzr_: "33",
    _ntes_nnid: ctx.device.nnid,
    _ntes_nuid: ctx.device.nuid,
    appver: `${ctx.app.version}.${ctx.app.versionCode}`,
    channel: ctx.app.channel,
    clientSign: ctx.device.sign,
    deviceId: ctx.device.id,
    mode: ctx.device.model,
    ntes_kaola_ad: "1",
    os: "pc",
    osver: ctx.device.systemVersion,
  });

const toSourceType = (track: ListenReportTrack): string => {
  if (track.resourceType === "dj" || track.sourceType === "radio") return "djradio";
  if (track.sourceType === "song") return "track";
  return track.sourceType;
};

const buildPlv = (ctx: NcblContext, track: ListenReportTrack) => {
  const sourceType = toSourceType(track);
  return {
    mode: "circulation",
    download: 0,
    alg: "",
    status: "front",
    id: track.id,
    bitrate: track.bitrate,
    type: track.resourceType,
    ...(track.resourceType === "dj" && track.categoryId !== undefined
      ? { categoryId: track.categoryId }
      : {}),
    is_listentogether: 0,
    source: sourceType,
    is_heart: 0,
    resource_ratio: "",
    resource_time: track.durationSec,
    musiceffect_id: "",
    app_mode: 2,
    bitrate_level: track.level,
    vipType: ctx.auth.vipType,
    fee: track.fee,
    file: 4,
    rightSource: 0,
    sourceId: track.sourceId,
    sourcetype: sourceType,
    libra_abt: "",
    channel: ctx.app.channel,
    curStartChannel: "",
  };
};

const buildPld = (
  ctx: NcblContext,
  track: ListenReportTrack,
  played: number,
  endReason: string,
) => {
  const sourceType = toSourceType(track);
  return {
    mode: "circulation",
    download: 0,
    alg: "",
    status: "front",
    id: track.id,
    time: played,
    type: track.resourceType,
    ...(track.resourceType === "dj" && track.categoryId !== undefined
      ? { categoryId: track.categoryId }
      : {}),
    is_listentogether: 0,
    source: sourceType,
    is_heart: 0,
    realtime: played,
    resource_ratio: "",
    resource_time: track.durationSec,
    musiceffect_id: "1001",
    app_mode: 1,
    lyriceffect: "default",
    displayMode: "classic",
    bitrate: track.bitrate,
    bitrate_level: track.level,
    vipType: ctx.auth.vipType,
    fee: track.fee,
    file: 4,
    rightSource: 0,
    sourceId: track.sourceId,
    sourcetype: sourceType,
    end: endReason === "playend" ? "playend" : "ui",
    libra_abt: "",
    channel: ctx.app.channel,
    curStartChannel: "",
  };
};

const buildRecords = (records: Array<{ time: number; action: string; data: unknown }>): string =>
  records
    .map(({ time, action, data }) =>
      [time, action, typeof data === "string" ? data : JSON.stringify(data)].join(FIELD_SEP),
    )
    .join("");

const buildMultipart = (payload: Buffer) => {
  const boundary = randomUUID().replace(/-/g, "");
  const fileName = `op_${Math.floor(Math.random() * 90000) + 10000}_0_${
    Math.floor(Math.random() * 4294967295) + 1
  }`;
  const crlf = "\r\n";
  const header = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="file"; filename="${fileName}"`,
    "Content-Type: multipart/form-data",
    "",
    "",
  ].join(crlf);
  const footer = `${crlf}--${boundary}--${crlf}`;
  return {
    boundary,
    fileName,
    body: Buffer.concat([Buffer.from(header, "utf-8"), payload, Buffer.from(footer, "utf-8")]),
  };
};

const doUpload = async (
  ctx: NcblContext,
  metaJson: string,
  body: string,
  cookieStr: string,
): Promise<{ ok: boolean; message?: string }> => {
  try {
    const payload = encryptNCBL(metaJson, body);
    const multipart = buildMultipart(payload);
    let response: Response | null = null;
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        response = await fetch(
          `${CLIENT_LOG3_DOMAIN}/api/clientlog/encrypt/upload?multiupload=true`,
          {
            method: "POST",
            headers: {
              "Content-Type": `multipart/form-data; boundary=${multipart.boundary}`,
              Referer: "https://music.163.com/di",
              "User-Agent": `Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/${ctx.app.version}`,
              Cookie: cookieStr,
            },
            body: new Uint8Array(multipart.body),
            signal: AbortSignal.timeout(15000),
          },
        );
        break;
      } catch (error) {
        lastError = error;
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 200));
      }
    }
    if (!response) throw lastError instanceof Error ? lastError : new Error(String(lastError));
    const text = await response.text();
    let result: Record<string, any> = {};
    try {
      result = JSON.parse(text) as Record<string, any>;
    } catch {
      result = { code: response.status, raw: text };
    }
    const files = result?.data?.successfiles as string[] | undefined;
    const ok = result?.code === 200 && Boolean(files?.includes(multipart.fileName));
    return {
      ok,
      message: ok
        ? undefined
        : `NCBL 服务端未确认文件${result?.data?.rate != null ? ` (rate=${result.data.rate})` : ""}`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
};

export const uploadNcblStart = async (
  track: ListenReportTrack,
  cookies: Record<string, string>,
): Promise<{ ok: boolean; message?: string }> => {
  const ctx = extractContext(cookies);
  if (!ctx.auth.token) return { ok: false, message: "缺少 MUSIC_U 登录会话" };
  const body = buildRecords([
    { time: Math.floor(Date.now() / 1000), action: "_plv", data: buildPlv(ctx, track) },
  ]);
  return doUpload(ctx, buildMetaJson(ctx), body, buildCookieStr(ctx));
};

export const uploadNcblSettle = async (
  track: ListenReportTrack,
  playedSeconds: number,
  endReason: string,
  cookies: Record<string, string>,
): Promise<{ ok: boolean; message?: string }> => {
  const ctx = extractContext(cookies);
  if (!ctx.auth.token) return { ok: false, message: "缺少 MUSIC_U 登录会话" };
  const played = Math.max(1, Math.min(Math.round(playedSeconds), track.durationSec));
  const body = buildRecords([
    {
      time: Math.floor(Date.now() / 1000),
      action: "_pld",
      data: buildPld(ctx, track, played, endReason),
    },
  ]);
  return doUpload(ctx, buildMetaJson(ctx), body, buildCookieStr(ctx));
};
