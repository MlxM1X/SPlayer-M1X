<template>
  <div class="popup-window" :class="[popupKey, { 'manager-window': isManagerWindow }]">
    <div v-if="backgroundPreviewUrl" class="popup-background" aria-hidden="true">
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
import { useStatusStore } from "@/stores";
import { useSubwindowBackground } from "@/composables/useSubwindowBackground";

const route = useRoute();
const popupKey = computed(() => String(route.query.key || ""));
const statusStore = useStatusStore();
const { backgroundPreviewUrl } = useSubwindowBackground();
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
const MANAGER_POPUP_KEYS = new Set([
  "font-manager",
  "custom-code",
  "fullscreen-player-manager",
  "context-menu-manager",
  "sidebar-hide-manager",
  "cover-manager",
  "local-music-directory",
]);
const isManagerWindow = computed(() => MANAGER_POPUP_KEYS.has(popupKey.value));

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
</script>

<style lang="scss">
.popup-window {
  width: 100vw;
  height: 100vh;
  overflow: auto;
  padding: 20px;
  position: relative;
  isolation: isolate;
  background-color: var(--background-hex);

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

:root .popup-window .n-card {
  border: none !important;
  border-radius: var(--ui-radius-large) !important;
  background-color: var(--ui-settings-card-bg) !important;
  box-shadow: none !important;
}

.popup-window.manager-window {
  padding: 0;
  overflow: hidden;

  > :not(.popup-background) {
    width: 100%;
    height: 100%;
    max-height: none !important;
  }

  > .n-scrollbar {
    height: 100%;
    max-height: none !important;

    .n-scrollbar-content {
      padding: 24px 30px;
    }
  }
}

.popup-window.sidebar-hide-manager .sidebar-hide-manager > .n-scrollbar {
  height: 100%;

  .n-scrollbar-content {
    padding: 24px 30px;
  }
}

.popup-window.cover-manager .cover-manager {
  display: flex;
  flex-direction: column;

  > .n-scrollbar {
    flex: 1;
    min-height: 0;

    .n-scrollbar-content {
      padding: 24px 30px 0;
    }
  }

  .list {
    gap: 6px !important;
    padding-right: 0 !important;
  }

  .footer {
    margin-top: 0;
    padding: 16px 30px 24px;
  }
}

.popup-window.local-music-directory .local-music-directory {
  display: flex;
  flex-direction: column;

  > .local-list-tip {
    margin: 24px 30px 12px;
  }

  > .n-scrollbar {
    flex: 1;
    min-height: 0;

    .n-scrollbar-content {
      padding: 0 30px;
    }
  }

  > .n-flex {
    margin-top: 0 !important;
    padding: 16px 30px 24px;
  }
}

.popup-window.theme-config {
  padding: 0;
  overflow: hidden;
}

// 账号登录窗口固定620px，压缩上下留白让验证码表单完整显示且不出现滚动条
.popup-window.login {
  padding: 12px 20px;
  overflow: hidden;
}
</style>
