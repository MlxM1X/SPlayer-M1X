<template>
  <div class="popup-window" :class="popupKey">
    <component :is="component" v-if="component" v-bind="bindingProps" />
  </div>
</template>

<script setup lang="ts">
import type { Component } from "vue";

const route = useRoute();
const popupKey = computed(() => String(route.query.key || ""));
const components: Record<string, Component> = {
  "theme-config": defineAsyncComponent(() => import("@/views/ThemeConfigWindow.vue")),
  login: defineAsyncComponent(() => import("@/components/Modal/Login/Login.vue")),
  "login-cookie": defineAsyncComponent(() => import("@/components/Modal/Login/LoginCookie.vue")),
  "login-uid": defineAsyncComponent(() => import("@/components/Modal/Login/LoginUID.vue")),
  "user-agreement": defineAsyncComponent(() => import("@/components/Modal/UserAgreement.vue")),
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
};

const component = computed(() => components[popupKey.value]);
const payload = ref<Record<string, unknown>>({});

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

const bindingProps = computed(() => ({
  ...payload.value,
  onClose: closePopup,
  onSuccess: handleSuccess,
  onCancel: closePopup,
  onSaveLogin: handleSaveLogin,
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
</style>
