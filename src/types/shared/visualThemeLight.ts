/** 浅色配色方案：白色表面 + 墨色透明叠加；媒体区域继续使用深色方案 */
export const LIGHT_VISUAL_THEME = {
  filled: {
    normal: "rgba(0, 0, 0, 0.04)",
    hover: "rgba(0, 0, 0, 0.09)",
    pressed: "rgba(0, 0, 0, 0.15)",
  },
  ghost: {
    normal: "transparent",
    hover: "rgba(0, 0, 0, 0.07)",
    pressed: "rgba(0, 0, 0, 0.13)",
  },
  surface: {
    normal: "#ffffff",
    hover: "rgba(0, 0, 0, 0.06)",
    pressed: "rgba(0, 0, 0, 0.11)",
  },
  accent: {
    soft: {
      normal: "rgba(var(--primary), 0.07)",
      hover: "rgba(var(--primary), 0.12)",
      pressed: "rgba(var(--primary), 0.18)",
    },
    strong: {
      normal: "rgba(var(--primary), 0.14)",
      hover: "rgba(var(--primary), 0.22)",
      pressed: "rgba(var(--primary), 0.3)",
    },
    border: {
      normal: "rgba(var(--primary), 0.16)",
      hover: "rgba(var(--primary), 0.5)",
      pressed: "rgba(var(--primary), 0.64)",
    },
  },
  cover: {
    soft: {
      normal: "rgba(var(--main-cover-color), 0.08)",
      hover: "rgba(var(--main-cover-color), 0.12)",
      pressed: "rgba(var(--main-cover-color), 0.2)",
    },
    strong: {
      normal: "rgba(var(--main-cover-color), 0.14)",
      hover: "rgba(var(--main-cover-color), 0.29)",
      pressed: "rgba(var(--main-cover-color), 0.2)",
    },
    border: {
      normal: "rgba(var(--main-cover-color), 0.6)",
      hover: "rgb(var(--main-cover-color))",
      pressed: "rgb(var(--main-cover-color))",
    },
  },
  text: {
    // 柔和的浅黑，混入极少量当前主题主色
    normal: "color-mix(in srgb, rgb(var(--primary)) 68%, #ffffff)",
    hover: "color-mix(in srgb, rgb(var(--primary)) 86%, #ffffff)",
    pressed: "color-mix(in srgb, rgb(var(--primary)) 95%, #ffffff)",
  },
  border: {
    normal: "rgba(0, 0, 0, 0.12)",
    hover: "rgba(0, 0, 0, 0.24)",
    pressed: "rgba(0, 0, 0, 0.32)",
  },
  overlay: {
    solid: {
      normal: "transparent",
      hover: "rgba(0, 0, 0, 0.08)",
      pressed: "rgba(0, 0, 0, 0.16)",
    },
    media: {
      normal: "transparent",
      hover: "rgba(255, 255, 255, 0.3)",
      pressed: "rgba(255, 255, 255, 0.45)",
    },
  },
  playing: {
    list: "rgba(var(--primary), 0.14)",
    full: "rgba(var(--main-cover-color), 0.187)",
  },
} as const;
