/** 深浅模式下的固定默认背景，不随动态主题色变化 */
export const MODE_BACKGROUND = {
  dark: { r: 16, g: 16, b: 20 },
  light: { r: 246, g: 246, b: 246 },
} as const;

/** 原生窗口与遮罩使用的固定背景色 */
export const MODE_BACKGROUND_HEX = {
  dark: "#101014",
  light: "#f6f6f6",
} as const;
