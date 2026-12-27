import { createApp } from "vue";
import App from "./App.vue";
// pinia
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
// router
import router from "@/router";
// 自定义指令
import { debounceDirective, throttleDirective, visibleDirective } from "@/utils/instruction";
// ipc
import initIpc from "@/utils/initIpc";
// use-store
import { useSettingStore, useStatusStore } from "@/stores";
import { UI_TUNING } from "@/types/shared/ui";
import { DARK_VISUAL_THEME } from "@/types/shared/visualThemeDark";
import { LIGHT_VISUAL_THEME } from "@/types/shared/visualThemeLight";
import { sendRegisterProtocol } from "@/utils/protocol";
import { whenMainWindowBackgroundReady } from "@/utils/mainWindowBoot";
// 全局样式
import "@/style/main.scss";
import "@/style/animate.scss";
import "github-markdown-css/github-markdown.css";
import "@/style/interaction.scss";
import "@/style/loading.scss";
import { isElectron } from "./utils/env";

// 可调 UI 参数统一写入 CSS 变量，供样式与组件读取
const rootStyle = document.documentElement.style;
// 主题色变量定义在 body：颜色 token 引用了 body 上的 primary/main-cover-color
const colorStyle = document.body.style;
rootStyle.setProperty("--ui-scale", String(UI_TUNING.scale));
rootStyle.setProperty("--ui-radius-large", `${UI_TUNING.radiusLarge}px`);
rootStyle.setProperty("--ui-radius-small", `${UI_TUNING.radiusSmall}px`);
rootStyle.setProperty("--ui-radius-extra-large", `${UI_TUNING.radiusExtraLarge}px`);
rootStyle.setProperty("--ui-radius-indicator", `${UI_TUNING.radiusIndicator}px`);
rootStyle.setProperty("--ui-radius-round", `${UI_TUNING.radiusRound}px`);
rootStyle.setProperty("--ui-scrollbar-gutter", `${UI_TUNING.scrollbarGutter}px`);
const setStates = (name: string, states: { normal: string; hover: string; pressed: string }) => {
  colorStyle.setProperty(`--ui-color-${name}-normal`, states.normal);
  colorStyle.setProperty(`--ui-color-${name}-hover`, states.hover);
  colorStyle.setProperty(`--ui-color-${name}-pressed`, states.pressed);
};
const publishPalette = (
  mode: "dark" | "light",
  palette: typeof DARK_VISUAL_THEME | typeof LIGHT_VISUAL_THEME,
) => {
  setStates(`${mode}-filled`, palette.filled);
  setStates(`${mode}-ghost`, palette.ghost);
  setStates(`${mode}-surface`, palette.surface);
  setStates(`${mode}-text`, palette.text);
  setStates(`${mode}-border`, palette.border);
  setStates(`${mode}-accent-soft`, palette.accent.soft);
  setStates(`${mode}-accent-strong`, palette.accent.strong);
  setStates(`${mode}-accent-border`, palette.accent.border);
  setStates(`${mode}-cover-soft`, palette.cover.soft);
  setStates(`${mode}-cover-strong`, palette.cover.strong);
  setStates(`${mode}-cover-border`, palette.cover.border);
  setStates(`${mode}-overlay-solid`, palette.overlay.solid);
  setStates(`${mode}-overlay-media`, palette.overlay.media);
  colorStyle.setProperty(`--ui-color-${mode}-playing-list`, palette.playing.list);
  colorStyle.setProperty(`--ui-color-${mode}-playing-full`, palette.playing.full);
};
publishPalette("dark", DARK_VISUAL_THEME);
publishPalette("light", LIGHT_VISUAL_THEME);
rootStyle.setProperty("--ui-hover-duration", `${UI_TUNING.hoverDuration}s`);
rootStyle.setProperty("--ui-hover-enter-duration", `${UI_TUNING.hoverEnterDuration}s`);
rootStyle.setProperty("--ui-fullplayer-enter-duration", `${UI_TUNING.fullPlayerEnterDuration}s`);
rootStyle.setProperty("--ui-nav-height", `${Math.round(70 * UI_TUNING.scale)}px`);
rootStyle.setProperty("--ui-player-height", `${Math.round(80 * UI_TUNING.scale)}px`);
rootStyle.setProperty("--ui-song-row-height", `${UI_TUNING.songRowHeight}px`);
rootStyle.setProperty(
  "--ui-queue-row-height",
  `${Math.round(UI_TUNING.songRowHeight * UI_TUNING.queueRowHeightRatio)}px`,
);
rootStyle.setProperty("--ui-queue-info-gap-adjust", `${UI_TUNING.queueInfoGapAdjust}px`);
const contextMenuScale = UI_TUNING.scale * UI_TUNING.contextMenuItemHeightRatio;
const contextMenuExtra = UI_TUNING.contextMenuItemExtraHeight;
rootStyle.setProperty(
  "--ui-context-option-height-small",
  `${28 * contextMenuScale + contextMenuExtra}px`,
);
rootStyle.setProperty(
  "--ui-context-option-height-medium",
  `${34 * contextMenuScale + contextMenuExtra}px`,
);
rootStyle.setProperty(
  "--ui-context-option-height-large",
  `${40 * contextMenuScale + contextMenuExtra}px`,
);
rootStyle.setProperty(
  "--ui-context-option-height-huge",
  `${46 * contextMenuScale + contextMenuExtra}px`,
);
rootStyle.setProperty("--ui-slider-rail-base", `${4 * UI_TUNING.scale}px`);
rootStyle.setProperty("--ui-slider-handle-base", `${18 * UI_TUNING.scale}px`);
rootStyle.setProperty("--ui-slider-hover-expand", `${UI_TUNING.sliderHoverExpand}px`);
rootStyle.setProperty("--ui-slider-handle-hover-expand", `${UI_TUNING.sliderHandleHoverExpand}px`);
rootStyle.setProperty("--ui-full-queue-bg-opacity", String(UI_TUNING.fullQueueBackgroundOpacity));
rootStyle.setProperty("--ui-close-hit-scale", String(UI_TUNING.closeButtonHitScale));
rootStyle.setProperty("--ui-account-capsule-height", `${UI_TUNING.accountCapsuleHeight}px`);
rootStyle.setProperty("--ui-blocked-blur-duration", `${UI_TUNING.blockedBlurExitDuration}s`);
rootStyle.setProperty("--ui-song-cover-size", `${UI_TUNING.songCoverSize}px`);
rootStyle.setProperty("--ui-song-info-gap", `${UI_TUNING.songInfoGap}px`);

const isPopupWindow = location.hash.includes("popup-window");
const isMainWindow =
  !location.hash.includes("desktop-lyric") &&
  !location.hash.includes("settings-window") &&
  !isPopupWindow;

// 主窗口先显示主题底色，界面在遮罩下完成后淡出遮罩
if (isMainWindow && isElectron) {
  const bootCover = document.createElement("div");
  bootCover.className = "window-boot-cover";
  bootCover.setAttribute("aria-hidden", "true");
  document.body.appendChild(bootCover);
  document.documentElement.classList.add("window-booting");
  let windowShown = false;
  let backgroundReady = false;
  let revealing = false;
  const revealInterface = () => {
    if (revealing || !windowShown || !backgroundReady) return;
    revealing = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        let cleanupTimer: number | null = null;
        const removeBootCover = () => {
          if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
            cleanupTimer = null;
          }
          bootCover.removeEventListener("transitionend", handleTransitionEnd);
          bootCover.remove();
        };
        const handleTransitionEnd = (event: TransitionEvent) => {
          if (event.target === bootCover && event.propertyName === "opacity") {
            removeBootCover();
          }
        };
        document.documentElement.classList.remove("window-booting");
        bootCover.addEventListener("transitionend", handleTransitionEnd);
        // 兜底清理，避免系统禁用了过渡动画时遮罩节点残留
        cleanupTimer = window.setTimeout(removeBootCover, 600);
      });
    });
  };
  whenMainWindowBackgroundReady(() => {
    backgroundReady = true;
    revealInterface();
  });
  window.setTimeout(() => {
    if (!backgroundReady) {
      console.warn("[Boot] 启动背景加载超时，继续显示主界面");
      backgroundReady = true;
    }
    revealInterface();
  }, 10000);
  window.electron.ipcRenderer.on("main-window:content-ready", () => {
    windowShown = true;
    revealInterface();
  });
}

// 阻塞窗口打开期间模糊并禁止主窗口操作
if (isMainWindow && isElectron) {
  window.electron.ipcRenderer.on("main-window:blocked", (_event, blocked: boolean) => {
    document.documentElement.classList.toggle("window-blocked", blocked);
  });
}

// 设置独立窗口与主窗口双向同步 Pinia 的持久化状态（桌面歌词不参与）
if (!location.hash.includes("desktop-lyric")) {
  window.addEventListener("storage", (event) => {
    if (!event.key || !event.newValue) return;
    try {
      const nextState = JSON.parse(event.newValue) as Record<string, unknown>;
      const hasChanged = (currentState: object) =>
        Object.keys(nextState).some(
          (key) =>
            JSON.stringify((currentState as Record<string, unknown>)[key]) !==
            JSON.stringify(nextState[key]),
        );
      if (event.key === "setting-store") {
        const store = useSettingStore();
        if (hasChanged(store.$state)) store.$patch((state) => Object.assign(state, nextState));
      } else if (event.key === "status-store") {
        const store = useStatusStore();
        if (hasChanged(store.$state)) store.$patch((state) => Object.assign(state, nextState));
      }
    } catch (error) {
      console.warn("[Store] 跨窗口状态同步失败", error);
    }
  });
}

// 挂载
const app = createApp(App);
// pinia
const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);
app.use(pinia);
// router
app.use(router);
// 自定义指令
app.directive("debounce", debounceDirective);
app.directive("throttle", throttleDirective);
app.directive("visible", visibleDirective);
// 全局错误处理器
app.config.errorHandler = (err, _instance, info) => {
  // 判断是否为非致命错误
  const error = err as Error & { isAxiosError?: boolean; code?: string };
  const message = error?.message || "";
  const nonCriticalKeywords = [
    "timeout",
    "Network Error",
    "网络",
    "超时",
    "ECONNABORTED",
    "ECONNREFUSED",
    "ENOTFOUND",
    "Failed to fetch",
    "Load failed",
  ];
  const isNonCritical =
    error?.isAxiosError ||
    error?.code === "ECONNABORTED" ||
    nonCriticalKeywords.some((kw) => message.includes(kw));

  if (isNonCritical) {
    console.warn("[Vue ErrorHandler] 已忽略非致命错误：", err, info);
    return;
  }
  // 致命错误正常抛出
  console.error("[Vue ErrorHandler] 致命错误：", err, info);
};

// app
app.mount("#app");

if (isMainWindow && isElectron) {
  router.isReady().then(() => {
    window.electron.ipcRenderer.send("main-window:ui-ready");
  });
}

// 初始化 ipc
if (isMainWindow) initIpc();

// 根据设置判断是否要注册协议
if (isElectron && isMainWindow) {
  const settings = useSettingStore();
  sendRegisterProtocol("orpheus", settings.registryProtocol.orpheus);
}
