<!-- 全局配置 -->
<template>
  <n-config-provider
    :locale="zhCN"
    :date-locale="dateZhCN"
    :theme="theme"
    :theme-overrides="themeOverrides"
    abstract
    inline-theme-disabled
    preflight-style-disabled
  >
    <n-global-style />
    <n-loading-bar-provider>
      <n-dialog-provider>
        <n-notification-provider>
          <n-message-provider :max="1" placement="bottom">
            <n-modal-provider>
              <slot />
              <NaiveProviderContent />
            </n-modal-provider>
          </n-message-provider>
        </n-notification-provider>
      </n-dialog-provider>
    </n-loading-bar-provider>
  </n-config-provider>
</template>

<script setup lang="ts">
import {
  zhCN,
  dateZhCN,
  darkTheme,
  useOsTheme,
  useLoadingBar,
  useModal,
  useDialog,
  useMessage,
  useNotification,
  GlobalThemeOverrides,
  type DialogOptions,
} from "naive-ui";
import { useSettingStore, useStatusStore } from "@/stores";
import { setColorSchemes, MONOTONOUS_THEME } from "@/utils/color";
import { useCustomCode } from "@/composables/useCustomCode";
import { UI_TUNING } from "@/types/shared/ui";
// import { rgbToHex } from "@imsyy/color-utils";
import themeColor from "@/assets/data/themeColor.json";

const statusStore = useStatusStore();
const settingStore = useSettingStore();
const osTheme = useOsTheme();

// 全局主题
const themeOverrides = shallowRef<GlobalThemeOverrides>({});
// 轻量的 rgba 构造器
const toRGBA = (rgb: string, alpha: number) => `rgba(${rgb}, ${alpha})`;
// 主题缓存键
let lastThemeCacheKey: string | null = null;

/** 按背景图黑色遮罩透明度压暗取色，使原生底色与界面可见明度一致 */
const applyBackgroundMaskBrightness = (color: string, opacity: number): string => {
  const factor = 1 - Math.max(0, Math.min(100, opacity)) / 100;
  const channels = [1, 3, 5].map((offset) =>
    Math.round(parseInt(color.slice(offset, offset + 2), 16) * factor),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
};

// 尽早把解析出的主题背景和偏好同步给主窗口
const syncMainWindowBackground = () => {
  if (!window.electron) return;
  let background = document.body.style.getPropertyValue("--background-hex").trim();
  if (statusStore.isCustomBackground) {
    const { themeColor, useCustomColor, customColor, maskOpacity } = statusStore.backgroundConfig;
    const accentColor = useCustomColor ? customColor : themeColor;
    if (accentColor && /^#[0-9a-f]{6}$/i.test(accentColor)) {
      background = applyBackgroundMaskBrightness(accentColor, maskOpacity);
    }
  }
  if (/^#[0-9a-f]{6}$/i.test(background)) {
    window.electron.ipcRenderer.send(
      "main-window:background",
      background,
      settingStore.themeMode,
      statusStore.isCustomBackground,
    );
  }
};

// 应用界面明暗模式（Windows 标题栏始终固定深色）
const theme = computed(() => {
  if (statusStore.isCustomBackground) return darkTheme;
  return settingStore.themeMode === "auto"
    ? osTheme.value === "dark"
      ? darkTheme
      : null
    : settingStore.themeMode === "dark"
      ? darkTheme
      : null;
});

// 获取当前主题色数据
const getThemeMainColor = () => {
  const themeType = theme.value ? "dark" : "light";
  // 背景图模式
  if (statusStore.isCustomBackground) {
    const { themeColor, useCustomColor, customColor, isSolid } = statusStore.backgroundConfig;
    // 纯色覆盖
    if (isSolid) return setColorSchemes(MONOTONOUS_THEME, themeType, true);
    const color = useCustomColor ? customColor : themeColor;
    // 强制使用 dark 模式生成
    if (color) return setColorSchemes(color, "dark", true);
  }
  // 封面模式
  if (settingStore.themeFollowCover && statusStore.songCoverTheme) {
    const coverColor = statusStore.songCoverTheme;
    if (!coverColor) return {};
    return setColorSchemes(coverColor, themeType, true);
  } else if (settingStore.themeColorType === "solid") {
    // 纯色预设
    return setColorSchemes(MONOTONOUS_THEME, themeType);
  } else if (settingStore.themeColorType !== "custom") {
    // 预设模式
    return setColorSchemes(themeColor[settingStore.themeColorType].color, themeType);
  } else {
    // 自定义模式
    return setColorSchemes(settingStore.themeCustomColor, themeType);
  }
};

// 更改全局主题
const changeGlobalTheme = () => {
  applyThemeBackgroundMode();
  try {
    // 获取配色方案
    const colorSchemes = getThemeMainColor();
    if (!colorSchemes || Object.keys(colorSchemes).length === 0) {
      themeOverrides.value = {};
      return;
    }
    syncMainWindowBackground();
    // 构造主题缓存 Key
    const themeModeLabel = theme.value ? "dark" : "light";
    const themeCacheKey = `${themeModeLabel}|${settingStore.themeGlobalColor ? 1 : 0}|${settingStore.globalFont}|${colorSchemes.primary}|${colorSchemes.background}|${colorSchemes["surface-container"]}|${colorSchemes["theme-accent"]}`;
    if (lastThemeCacheKey === themeCacheKey) return;
    lastThemeCacheKey = themeCacheKey;

    // 关键颜色
    const primaryRGB = colorSchemes.primary as string;
    const surfaceContainerRGB = colorSchemes["surface-container"] as string;
    const accentRGB = (colorSchemes["theme-accent"] as string) || primaryRGB;

    // 全局字体
    const fontFamily = `${settingStore.globalFont === "default" ? "v-sans" : settingStore.globalFont}, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"`;

    // 预计算颜色值
    const colors = {
      primary: `rgb(${primaryRGB})`,
      primary78: toRGBA(primaryRGB, 0.78),
      primary58: toRGBA(primaryRGB, 0.58),
      primary52: toRGBA(primaryRGB, 0.52),
      primary20: toRGBA(primaryRGB, 0.2),
      primary12: toRGBA(primaryRGB, 0.12),
      primary09: toRGBA(primaryRGB, 0.09),
      primary08: toRGBA(primaryRGB, 0.08),
      surface: `rgb(${surfaceContainerRGB})`,
      accent: `rgb(${accentRGB})`,
    };

    // 全站控件按 UI_TUNING.scale 缩放文字与常用控件高度
    const uiSize = (px: number) => `${Math.round(px * UI_TUNING.scale * 100) / 100}px`;
    const smallRadius = `${UI_TUNING.radiusSmall}px`;
    const roundRadius = `${UI_TUNING.radiusRound}px`;
    const baseButtonStyle = { borderRadiusLarge: `${UI_TUNING.radiusLarge}px` };
    const baseMenuStyle = { itemHeight: uiSize(42) };
    const baseSwitchStyle = {
      railHeightSmall: uiSize(18),
      railHeightMedium: uiSize(22),
      railHeightLarge: uiSize(26),
      railWidthSmall: uiSize(32),
      railWidthMedium: uiSize(40),
      railWidthLarge: uiSize(48),
      buttonHeightSmall: uiSize(14),
      buttonHeightMedium: uiSize(18),
      buttonHeightLarge: uiSize(22),
      buttonWidthSmall: uiSize(14),
      buttonWidthMedium: uiSize(18),
      buttonWidthLarge: uiSize(22),
      buttonWidthPressedSmall: uiSize(20),
      buttonWidthPressedMedium: uiSize(24),
      buttonWidthPressedLarge: uiSize(28),
    };
    // 通用样式基座
    const commonBase = {
      fontFamily,
      fontSize: uiSize(14),
      fontSizeMini: uiSize(12),
      fontSizeTiny: uiSize(12),
      fontSizeSmall: uiSize(14),
      fontSizeMedium: uiSize(14),
      fontSizeLarge: uiSize(15),
      fontSizeHuge: uiSize(16),
      heightMini: uiSize(16),
      heightTiny: uiSize(22),
      heightSmall: uiSize(28),
      heightMedium: uiSize(34),
      heightLarge: uiSize(40),
      heightHuge: uiSize(46),
      borderRadius: smallRadius,
      borderRadiusSmall: smallRadius,
      primaryColor: colors.primary,
      primaryColorHover: colors.primary78,
      primaryColorPressed: toRGBA(primaryRGB, 0.26),
      primaryColorSuppl: colors.primary12,
      popoverColor: colors.surface,
    } as GlobalThemeOverrides["common"];

    /**
     * 获取组件样式
     * @param isGlobal 是否全局着色
     */
    const getComponentStyles = (isGlobal: boolean) => ({
      Slider: {
        railHeight: uiSize(4),
        railWidthVertical: uiSize(4),
        handleSize: uiSize(18),
        handleColor: theme.value ? colors.primary : colors.accent,
        fillColor: theme.value ? colors.primary : colors.accent,
        fillColorHover: theme.value ? colors.primary : colors.accent,
        railColor: toRGBA(theme.value ? primaryRGB : accentRGB, 0.2),
        railColorHover: toRGBA(theme.value ? primaryRGB : accentRGB, 0.3),
        indicatorColor: colors.surface,
        indicatorTextColor: theme.value ? colors.primary : colors.accent,
      },
      Icon: {
        color: colors.primary,
      },
      Tooltip: {
        color: colors.surface,
        textColor: colors.primary,
      },
      Tabs: {
        colorSegment: colors.surface,
        tabColorSegment: colors.primary12,
        tabBorderRadius: roundRadius,
      },
      Button: baseButtonStyle,
      Menu: baseMenuStyle,
      Switch: { ...baseSwitchStyle, railColorActive: colors.accent },
      ...(isGlobal
        ? {
            Card: { borderColor: colors.primary09 },
            Button: {
              ...baseButtonStyle,
              textColorHover: colors.primary78,
              textColorFocus: colors.primary58,
              colorPrimary: toRGBA(primaryRGB, 0.9),
              colorHoverPrimary: colors.primary,
              colorPressedPrimary: toRGBA(primaryRGB, 0.8),
              colorFocusPrimary: colors.primary,
            },
            Switch: { ...baseSwitchStyle, railColorActive: colors.accent },
            Input: {
              color: toRGBA(primaryRGB, 0.1),
              colorFocus: colors.surface,
              placeholderColor: colors.primary58,
              border: `1px solid ${toRGBA(primaryRGB, 0.1)}`,
              clearColor: toRGBA(primaryRGB, 0.38),
              clearColorHover: toRGBA(primaryRGB, 0.48),
              clearColorPressed: toRGBA(primaryRGB, 0.3),
            },
            Empty: { textColor: toRGBA(primaryRGB, 0.38) },
            Divider: { color: colors.primary09 },
            Dropdown: { dividerColor: colors.primary09 },
            Layout: { siderBorderColor: colors.primary09 },
            Tabs: {
              colorSegment: colors.primary08,
              tabColorSegment: colors.primary12,
            },
            Drawer: {
              headerBorderBottom: `1px solid ${colors.primary09}`,
              footerBorderTop: `1px solid ${colors.primary09}`,
            },
            Menu: { ...baseMenuStyle, dividerColor: colors.primary09 },
            Progress: { railColor: toRGBA(primaryRGB, 0.16) },
            Popover: {
              color: colors.surface,
            },
          }
        : {}),
      ...(theme.value
        ? {}
        : {
            Progress: {
              fillColor: colors.accent,
              railColor: toRGBA(accentRGB, 0.16),
            },
          }),
    });

    // 获取组件样式
    const specificStyles = getComponentStyles(settingStore.themeGlobalColor);

    if (settingStore.themeGlobalColor) {
      themeOverrides.value = {
        common: {
          ...commonBase,
          textColorBase: primaryRGB,
          textColor1: colors.primary,
          textColor2: toRGBA(primaryRGB, 0.82),
          textColor3: colors.primary52,
          bodyColor: `rgb(${colorSchemes.background})`,
          cardColor: colors.surface,
          tagColor: colors.surface,
          modalColor: colors.surface,
          popoverColor: colors.surface,
          buttonColor2: colors.primary08,
          buttonColor2Hover: colors.primary12,
          buttonColor2Pressed: colors.primary08,
          iconColor: colors.primary,
          iconColorHover: toRGBA(primaryRGB, 0.475),
          closeIconColor: colors.primary58,
          hoverColor: colors.primary09,
          borderColor: colors.primary09,
          textColorDisabled: toRGBA(primaryRGB, 0.3),
          placeholderColorDisabled: toRGBA(primaryRGB, 0.3),
          iconColorDisabled: toRGBA(primaryRGB, 0.3),
        },
        ...specificStyles,
      };
    } else {
      themeOverrides.value = {
        common: commonBase,
        ...specificStyles,
      };
    }
  } catch (error) {
    themeOverrides.value = {};
    console.error("切换主题色出现错误：", error);
    window.$message.error("切换主题色出现错误，已使用默认配置");
  }
};

// 挂载 naive 组件
const setupNaiveTools = () => {
  // 进度条
  window.$loadingBar = useLoadingBar();
  // 通知
  window.$notification = useNotification();
  // 信息
  window.$message = useMessage();
  // 对话框
  const dialog = useDialog();
  const withButtonStyles = (options: DialogOptions): DialogOptions => ({
    ...options,
    negativeButtonProps: {
      type: "primary",
      ghost: false,
      secondary: true,
      strong: true,
      size: "medium",
      bordered: false,
      ...options.negativeButtonProps,
    },
    positiveButtonProps: {
      type: "warning",
      ghost: false,
      secondary: true,
      strong: true,
      size: "medium",
      bordered: false,
      ...options.positiveButtonProps,
    },
  });
  window.$dialog = {
    destroyAll: () => dialog.destroyAll(),
    create: (options) => dialog.create(withButtonStyles(options)),
    success: (options) => dialog.success(withButtonStyles(options)),
    warning: (options) => dialog.warning(withButtonStyles(options)),
    error: (options) => dialog.error(withButtonStyles(options)),
    info: (options) => dialog.info(withButtonStyles(options)),
  };
  // 模态框
  window.$modal = useModal();
};

// 挂载工具
const NaiveProviderContent = defineComponent({
  setup() {
    setupNaiveTools();
  },
  render() {
    return h("div", { className: "main-tools" });
  },
});

// 应用背景模式类名
const applyThemeBackgroundMode = () => {
  const isDark = Boolean(theme.value);
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  if (statusStore.isCustomBackground) {
    document.documentElement.classList.add("image");
  } else {
    document.documentElement.classList.remove("image");
  }
};

// 监听设置更改
watch(
  () => [
    settingStore.themeColorType,
    settingStore.themeCustomColor,
    settingStore.themeFollowCover,
    settingStore.themeGlobalColor,
    settingStore.globalFont,
    statusStore.songCoverTheme?.main,
    statusStore.themeBackgroundMode,
    statusStore.backgroundConfig.themeColor,
    statusStore.backgroundConfig.useCustomColor,
    statusStore.backgroundConfig.customColor,
    statusStore.backgroundConfig.isSolid,
    statusStore.backgroundConfig.maskOpacity,
    theme.value,
  ],
  () => changeGlobalTheme(),
);

onMounted(() => {
  changeGlobalTheme();
  // 自定义代码注入
  useCustomCode();
});
</script>
