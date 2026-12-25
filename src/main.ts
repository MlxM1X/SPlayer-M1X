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
import { sendRegisterProtocol } from "@/utils/protocol";
// 全局样式
import "@/style/main.scss";
import "@/style/animate.scss";
import "github-markdown-css/github-markdown.css";
import "@/style/interaction.scss";
import { isElectron } from "./utils/env";

// 可调 UI 参数统一写入 CSS 变量，供样式与组件读取
const rootStyle = document.documentElement.style;
rootStyle.setProperty("--ui-scale", String(UI_TUNING.scale));
rootStyle.setProperty("--ui-radius-large", `${UI_TUNING.radiusLarge}px`);
rootStyle.setProperty("--ui-radius-small", `${UI_TUNING.radiusSmall}px`);
rootStyle.setProperty("--ui-hover-filled", UI_TUNING.hoverFilled);
rootStyle.setProperty("--ui-hover-ghost", UI_TUNING.hoverGhost);
rootStyle.setProperty("--ui-hover-card", UI_TUNING.hoverCard);
rootStyle.setProperty("--ui-hover-duration", `${UI_TUNING.hoverDuration}s`);
rootStyle.setProperty("--ui-fullplayer-enter-duration", `${UI_TUNING.fullPlayerEnterDuration}s`);
rootStyle.setProperty("--ui-playing-card-opacity", String(UI_TUNING.playingCardOpacity));
rootStyle.setProperty("--ui-nav-height", `${Math.round(70 * UI_TUNING.scale)}px`);
rootStyle.setProperty("--ui-player-height", `${Math.round(80 * UI_TUNING.scale)}px`);
rootStyle.setProperty("--ui-song-row-height", `${UI_TUNING.songRowHeight}px`);
rootStyle.setProperty(
  "--ui-queue-row-height",
  `${Math.round(UI_TUNING.songRowHeight * UI_TUNING.queueRowHeightRatio)}px`,
);
rootStyle.setProperty("--ui-queue-info-gap-adjust", `${UI_TUNING.queueInfoGapAdjust}px`);
const contextMenuScale = UI_TUNING.scale * UI_TUNING.contextMenuItemHeightRatio;
rootStyle.setProperty("--ui-context-option-height-small", `${28 * contextMenuScale}px`);
rootStyle.setProperty("--ui-context-option-height-medium", `${34 * contextMenuScale}px`);
rootStyle.setProperty("--ui-context-option-height-large", `${40 * contextMenuScale}px`);
rootStyle.setProperty("--ui-context-option-height-huge", `${46 * contextMenuScale}px`);
rootStyle.setProperty("--ui-song-cover-size", `${UI_TUNING.songCoverSize}px`);
rootStyle.setProperty("--ui-song-info-gap", `${UI_TUNING.songInfoGap}px`);

const isPopupWindow = location.hash.includes("popup-window");
const isMainWindow =
  !location.hash.includes("desktop-lyric") &&
  !location.hash.includes("settings-window") &&
  !isPopupWindow;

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

// 初始化 ipc
if (isMainWindow) initIpc();

// 根据设置判断是否要注册协议
if (isElectron && isMainWindow) {
  const settings = useSettingStore();
  sendRegisterProtocol("orpheus", settings.registryProtocol.orpheus);
}
