<template>
  <div class="popup-window" :class="[popupKey, { 'tool-window': isToolWindow }]">
    <div v-if="isToolWindow && backgroundPreviewUrl" class="popup-background" aria-hidden="true">
      <div
        class="popup-background-image"
        :style="{
          backgroundImage: `url(${backgroundPreviewUrl})`,
          transform: `scale(${statusStore.backgroundConfig.scale})`,
        }"
      />
      <div
        class="popup-background-mask"
        :style="{
          backgroundColor: `rgba(0, 0, 0, ${statusStore.backgroundConfig.maskOpacity / 100})`,
        }"
      />
    </div>
    <component :is="component" v-if="component" v-bind="bindingProps" />
  </div>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import type { PopupToolAction } from "@/utils/popupToolActions";
import { useDataStore, useStatusStore } from "@/stores";
import {
  createSettingsBackgroundPreview,
  SETTINGS_BACKGROUND_PREVIEW_EVENT,
} from "@/utils/backgroundPreview";

const route = useRoute();
const popupKey = computed(() => String(route.query.key || ""));
const statusStore = useStatusStore();
const dataStore = useDataStore();
const TOOL_POPUP_KEYS = new Set(["change-rate", "auto-close", "ab-loop", "equalizer"]);
const isToolWindow = computed(() => TOOL_POPUP_KEYS.has(popupKey.value));
const components: Record<string, Component> = {
  "theme-config": defineAsyncComponent(() => import("@/views/ThemeConfigWindow.vue")),
  login: defineAsyncComponent(() => import("@/components/Modal/Login/Login.vue")),
  "playlist-page-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/PlaylistPageManager.vue"),
  ),
  "fullscreen-player-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/FullscreenPlayerManager.vue"),
  ),
  "context-menu-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/ContextMenuManager.vue"),
  ),
  "font-manager": defineAsyncComponent(() => import("@/components/Modal/Setting/FontManager.vue")),
  "custom-code": defineAsyncComponent(() => import("@/components/Modal/Setting/CustomCode.vue")),
  "sidebar-hide-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/SidebarHideManager.vue"),
  ),
  "home-page-section-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/HomePageSectionManager.vue"),
  ),
  "cover-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/CoverManager.vue"),
  ),
  "song-unlock-manager": defineAsyncComponent(
    () => import("@/components/Modal/Setting/SongUnlockManager.vue"),
  ),
  "amll-server": defineAsyncComponent(() => import("@/components/Modal/Setting/AMLLServer.vue")),
  "exclude-comment": defineAsyncComponent(
    () => import("@/components/Modal/Setting/ExcludeComment.vue"),
  ),
  "exclude-lyric": defineAsyncComponent(
    () => import("@/components/Modal/Setting/ExcludeLyrics.vue"),
  ),
  "local-music-directory": defineAsyncComponent(
    () => import("@/components/Modal/Setting/LocalMusicDirectory.vue"),
  ),
  "change-rate": defineAsyncComponent(() => import("@/components/Modal/ChangeRate.vue")),
  "auto-close": defineAsyncComponent(() => import("@/components/Modal/AutoClose.vue")),
  "ab-loop": defineAsyncComponent(() => import("@/components/Modal/ABLoop.vue")),
  equalizer: defineAsyncComponent(() => import("@/components/Modal/Equalizer.vue")),
};

const component = computed(() => components[popupKey.value]);
const payload = ref<Record<string, unknown>>({});
const backgroundPreviewUrl = ref<string | null>(null);
let backgroundLoadTask = 0;

const revokeBackgroundPreview = () => {
  if (!backgroundPreviewUrl.value) return;
  URL.revokeObjectURL(backgroundPreviewUrl.value);
  backgroundPreviewUrl.value = null;
};

// 工具窗口复用设置窗口的预模糊背景缓存
const loadBackgroundPreview = async () => {
  const task = ++backgroundLoadTask;
  if (!isToolWindow.value || statusStore.themeBackgroundMode !== "image") {
    revokeBackgroundPreview();
    return;
  }
  let preview = await dataStore.getSettingsBackgroundPreview();
  if (!preview) {
    const source = await dataStore.getBackgroundImage();
    if (source) {
      try {
        preview = await createSettingsBackgroundPreview(source);
        await dataStore.saveSettingsBackgroundPreview(preview);
      } catch (error) {
        console.warn("生成工具窗口背景缓存失败:", error);
      }
    }
  }
  if (task !== backgroundLoadTask) return;
  revokeBackgroundPreview();
  if (preview) backgroundPreviewUrl.value = URL.createObjectURL(preview);
};

const handleBackgroundRefresh = () => {
  if (isToolWindow.value) void loadBackgroundPreview();
};

const closePopup = () => {
  window.electron?.ipcRenderer.send("popup-window:event", "close");
  window.electron?.ipcRenderer.send("popup-window:close");
};

const handleSuccess = () => {
  window.electron?.ipcRenderer.send("popup-window:event", "success");
  closePopup();
};

const handleSaveLogin = (...args: unknown[]) => {
  window.electron?.ipcRenderer.send("popup-window:event", "saveLogin", args);
};

const dispatchToolAction = (action: PopupToolAction) => {
  window.electron?.ipcRenderer.send("popup-window:event", "action", action);
};

const bindingProps = computed(() => ({
  ...payload.value,
  onClose: closePopup,
  onSuccess: handleSuccess,
  onCancel: closePopup,
  onSaveLogin: handleSaveLogin,
  actionHandler: dispatchToolAction,
}));

onMounted(async () => {
  try {
    const init = await window.electron?.ipcRenderer.invoke("popup-window:init");
    if (init?.key === popupKey.value && init.payload && typeof init.payload === "object") {
      payload.value = init.payload as Record<string, unknown>;
    }
  } finally {
    window.electron?.ipcRenderer.send("popup-window:ready");
  }
});

watch(
  () => statusStore.themeBackgroundMode,
  () => void loadBackgroundPreview(),
);

onMounted(() => {
  window.electron?.ipcRenderer.on("settings-background-preview-changed", handleBackgroundRefresh);
  window.addEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, handleBackgroundRefresh);
  void loadBackgroundPreview();
});

onBeforeUnmount(() => {
  window.electron?.ipcRenderer.removeListener(
    "settings-background-preview-changed",
    handleBackgroundRefresh,
  );
  window.removeEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, handleBackgroundRefresh);
  backgroundLoadTask += 1;
  revokeBackgroundPreview();
});
</script>

<style lang="scss">
.popup-window {
  width: 100vw;
  height: 100vh;
  overflow: auto;
  padding: 20px;
  background-color: var(--background-hex);
}

.popup-window.theme-config {
  padding: 0;
  overflow: hidden;

  .n-card {
    border: none !important;
    background-color: var(--ui-hover-card) !important;
    box-shadow: none !important;
  }
}

.popup-window.tool-window {
  position: relative;
  isolation: isolate;

  > :not(.popup-background) {
    position: relative;
    z-index: 1;
  }

  .popup-background {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .popup-background-image {
    position: absolute;
    inset: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    transform-origin: center center;
    will-change: transform;
  }

  .popup-background-mask {
    position: absolute;
    inset: 0;
  }
}

// 账号登录窗口固定620px，压缩上下留白让验证码表单完整显示且不出现滚动条
.popup-window.login {
  padding: 12px 20px;
  overflow: hidden;
}
</style>
