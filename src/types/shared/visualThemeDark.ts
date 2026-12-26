/** 深色配色方案（应用界面 + 固定暗色媒体区域） */
export const DARK_VISUAL_THEME = {
  filled: {
    normal: "rgba(255, 255, 255, 0.08)",
    hover: "rgba(255, 255, 255, 0.16)",
    pressed: "rgba(255, 255, 255, 0.24)",
  },
  ghost: {
    normal: "transparent",
    hover: "rgba(255, 255, 255, 0.09)",
    pressed: "rgba(255, 255, 255, 0.18)",
  },
  surface: {
    normal: "transparent",
    hover: "rgba(255, 255, 255, 0.1)",
    pressed: "rgba(255, 255, 255, 0.16)",
  },
  accent: {
    soft: {
      normal: "rgba(var(--primary), 0.08)",
      hover: "rgba(var(--primary), 0.12)",
      pressed: "rgba(var(--primary), 0.2)",
    },
    strong: {
      normal: "rgba(var(--primary), 0.16)",
      hover: "rgba(var(--primary), 0.26)",
      pressed: "rgba(var(--primary), 0.36)",
    },
    border: {
      normal: "rgba(var(--primary), 0.12)",
      hover: "rgba(var(--primary), 0.58)",
      pressed: "rgba(var(--primary), 0.72)",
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
    normal: "var(--primary-hex)",
    hover: "#ffffff",
    pressed: "#ffffff",
  },
  border: {
    normal: "rgba(255, 255, 255, 0.12)",
    hover: "rgba(255, 255, 255, 0.24)",
    pressed: "rgba(255, 255, 255, 0.32)",
  },
  overlay: {
    solid: {
      normal: "transparent",
      hover: "rgba(0, 0, 0, 0.1)",
      pressed: "rgba(0, 0, 0, 0.16)",
    },
    media: {
      normal: "transparent",
      hover: "rgba(255, 255, 255, 0.3)",
      pressed: "rgba(255, 255, 255, 0.45)",
    },
  },
  playing: {
    list: "rgba(var(--primary), 0.187)",
    full: "rgba(var(--main-cover-color), 0.187)",
  },
} as const;
