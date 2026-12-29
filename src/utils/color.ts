import type { CoverColors } from "@/types/main";
import {
  themeFromSourceColor,
  QuantizerCelebi,
  Hct,
  Score,
  argbFromHex,
  type Theme,
} from "@material/material-color-utilities";
import { rgbToHex } from "@imsyy/color-utils";
import { useSettingStore, useStatusStore } from "@/stores";
import { argbToRgb } from "./helper";
import { chunk } from "lodash-es";
import { sendTaskbarThemeColor } from "@/core/player/PlayerIpc";
import { MODE_BACKGROUND } from "@shared";

// 单调主题（纯色模式）
export const MONOTONOUS_THEME = {
  main: { r: 239, g: 239, b: 239 },
  light: {
    primary: { r: 10, g: 10, b: 10 },
    background: { ...MODE_BACKGROUND.light },
    "surface-container": { r: 212, g: 212, b: 212 },
  },
  dark: {
    primary: { r: 239, g: 239, b: 239 },
    background: { ...MODE_BACKGROUND.dark },
    "surface-container": { r: 39, g: 39, b: 39 },
  },
};

/**
 * 主色以 RGB 格式返回
 * @param {number} argb - 表示颜色的 ARGB 格式整数
 */
const getAccentColor = (argb: number) => {
  // 将 ARGB 转换为 RGB
  const [r, g, b] = [...argbToRgb(argb)];
  // 返回 rgb
  return { r, g, b };
};

// 动态取色可能接近白色，限制明度并提高彩度，拉开与白色圆钮的差距
const MAX_SWITCH_ACCENT_TONE = 64;
const SWITCH_ACCENT_CHROMA_BOOST = 1.25;
const MIN_SWITCH_ACCENT_CHROMA = 40;
const clampSwitchAccent = (color: { r: number; g: number; b: number }) => {
  const argb = (0xff000000 | (color.r << 16) | (color.g << 8) | color.b) >>> 0;
  const hct = Hct.fromInt(argb);
  const tone = Math.min(hct.tone, MAX_SWITCH_ACCENT_TONE);
  const chroma = Math.max(hct.chroma * SWITCH_ACCENT_CHROMA_BOOST, MIN_SWITCH_ACCENT_CHROMA);
  return getAccentColor(Hct.from(hct.hue, chroma, tone).toInt());
};

/**
 * 生成主题配色方案
 * @param theme Material Theme 对象
 * @param variant 变体名称，默认为 'secondary'
 */
const getThemeSchema = (theme: Theme, variant: keyof Theme["palettes"] = "secondary") => {
  const { hue, chroma } = theme.palettes[variant];
  const getColor = (tone: number) => getAccentColor(Hct.from(hue, chroma, tone).toInt());
  const accent = getAccentColor(theme.source);

  return {
    main: getColor(90),
    light: {
      primary: getColor(10),
      background: getColor(94),
      "surface-container": getColor(90),
      "theme-accent": accent,
    },
    dark: {
      primary: getColor(90),
      background: getColor(20),
      "surface-container": getColor(16),
      "theme-accent": accent,
    },
  };
};

/**
 * 根据颜色生成主题
 * @param color 颜色 Hex
 * @param variant 变体名称
 */
export const getThemeFromColor = (
  color: string,
  variant: keyof Theme["palettes"] = "secondary",
) => {
  const argb = argbFromHex(color);
  const theme = themeFromSourceColor(argb);
  return getThemeSchema(theme, variant);
};

// 修改全局颜色
export const setGlobalColor = (name: string, colorValue: string): void => {
  if (!name.startsWith("--")) {
    throw new Error("Variable name must start with '--'");
  }
  const root = document.body;
  root.style.setProperty(name, colorValue);
};

// 设置动态配色
export const setColorSchemes = (
  color: string | CoverColors,
  // 明暗模式
  mode: "dark" | "light",
  // 动态取色是否为滑动开关钳制强调色明度
  clampAccent = false,
): { [key: string]: string } => {
  const settingStore = useSettingStore();
  const statusStore = useStatusStore();
  const colorData =
    typeof color === "string" ? getThemeFromColor(color, settingStore.themeVariant) : color;
  if (!colorData) throw new Error("Color data not found");
  // 指定模式颜色数据
  const colorModeData = colorData[mode];
  const modifiedColorModeData: { [key: string]: string } = {};
  // 主题配置色块的原始颜色，动态取色时限制开关填充色明度
  const accentSource =
    typeof color === "string"
      ? getAccentColor(argbFromHex(color))
      : colorModeData && "theme-accent" in colorModeData
        ? colorModeData["theme-accent"]
        : colorData.main;
  const accentColor = accentSource
    ? clampAccent
      ? clampSwitchAccent(accentSource)
      : accentSource
    : undefined;
  if (colorModeData) {
    // 仅全局着色且未设置自定义背景时，背景跟随动态取色
    if (!settingStore.themeGlobalColor || statusStore.isCustomBackground) {
      colorModeData.background = { ...MODE_BACKGROUND[mode] };
    }
  }
  // 非全局着色时容器也保持中性表面
  if (!settingStore.themeGlobalColor && colorModeData) {
    colorModeData["surface-container"] =
      mode === "dark" ? { r: 24, g: 24, b: 28 } : { r: 255, g: 255, b: 255 };
  }
  // 遍历颜色并修改
  for (const key in colorModeData) {
    if (key === "theme-accent") continue;
    const color = colorModeData[key];
    if (typeof color === "object" && "r" in color && "g" in color && "b" in color) {
      const hexValue = rgbToHex(color.r, color.g, color.b);
      // 修改后的颜色值存储在新的对象中
      modifiedColorModeData[`${key}-hex`] = hexValue;
      modifiedColorModeData[key] = `${color.r}, ${color.g}, ${color.b}`;
      // 设置样式
      setGlobalColor(`--${key}`, `${color.r}, ${color.g}, ${color.b}`);
      setGlobalColor(`--${key}-hex`, hexValue);
    } else {
      console.error(`Invalid color data for key: ${key}`);
    }
  }
  if (accentColor) {
    const hexValue = rgbToHex(accentColor.r, accentColor.g, accentColor.b);
    modifiedColorModeData["theme-accent-hex"] = hexValue;
    modifiedColorModeData["theme-accent"] = `${accentColor.r}, ${accentColor.g}, ${accentColor.b}`;
    setGlobalColor("--theme-accent", `${accentColor.r}, ${accentColor.g}, ${accentColor.b}`);
    setGlobalColor("--theme-accent-hex", hexValue);
  }
  return modifiedColorModeData;
};

// 获取封面主题
export const getCoverColorData = (dom: HTMLImageElement) => {
  if (!dom) return null;
  // canvas
  const canvas = document.createElement("canvas");
  canvas.width = 50;
  canvas.height = 50;
  // 获取 50x50 大小的图像颜色数据
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(dom, 0, 0, dom.naturalWidth, dom.naturalHeight, 0, 0, 50, 50);
  const pixels = chunk(ctx.getImageData(0, 0, 50, 50).data, 4).map((pixel) => {
    // 将颜色数据转换为整数表示
    return (
      (((pixel[3] << 24) >>> 0) | ((pixel[0] << 16) >>> 0) | ((pixel[1] << 8) >>> 0) | pixel[2]) >>>
      0
    );
  });
  // 使用 QuantizerCelebi 进行颜色量化
  const quantizedColors = QuantizerCelebi.quantize(pixels, 128);
  const sortedQuantizedColors = Array.from(quantizedColors).sort((a, b) => b[1] - a[1]);
  // 获取最频繁的颜色，并转换为 RGB 格式
  const mostFrequentColors = sortedQuantizedColors.slice(0, 5).map((x) => argbToRgb(x[0]));
  // 如果最频繁的颜色差异很小，使用灰色强调色
  if (mostFrequentColors.every((x) => Math.max(...x) - Math.min(...x) < 5)) {
    return MONOTONOUS_THEME;
  }
  // 使用 Score 库对颜色进行评分
  const ranked = Score.score(new Map(sortedQuantizedColors.slice(0, 50)));
  const topColor = ranked[0];
  const theme = themeFromSourceColor(topColor);
  // 移除 canvas
  canvas.remove();
  const settingStore = useSettingStore();
  // 返回主题
  return getThemeSchema(theme, settingStore.themeVariant);
};

/**
 * 获取歌曲封面颜色数据
 * @param coverUrl 歌曲封面地址
 */
export const getCoverColor = async (coverUrl: string) => {
  if (!coverUrl) return;
  const statusStore = useStatusStore();
  const settingStore = useSettingStore();
  // 创建图像元素
  const image = new Image();
  image.crossOrigin = "Anonymous";
  image.src = coverUrl;
  // 图像加载完成
  image.onload = () => {
    // 获取图片数据
    const coverColorData = getCoverColorData(image);
    if (coverColorData) statusStore.songCoverTheme = coverColorData;
    if (!settingStore.playerFollowCoverColor) {
      statusStore.songCoverTheme.main = { r: 239, g: 239, b: 239 };
    }
    // 获取任务栏封面颜色
    sendTaskbarCoverColor();
    // 移除元素
    image.remove();
  };
};

/**
 * 发送任务栏封面颜色
 * 从 statusStore.songCoverTheme 读取封面主色
 */
export const sendTaskbarCoverColor = () => {
  const settingStore = useSettingStore();
  if (!settingStore.taskbarLyricUseThemeColor) {
    sendTaskbarThemeColor(null);
    return;
  }
  const statusStore = useStatusStore();
  const coverTheme = statusStore.songCoverTheme;
  // 检查亮暗模式数据是否存在
  if (!coverTheme?.dark?.primary || !coverTheme?.light?.primary) return;
  const darkPrimary = coverTheme.dark.primary;
  const lightPrimary = coverTheme.light.primary;
  sendTaskbarThemeColor({
    dark: rgbToHex(darkPrimary.r, darkPrimary.g, darkPrimary.b),
    light: rgbToHex(lightPrimary.r, lightPrimary.g, lightPrimary.b),
  });
};
