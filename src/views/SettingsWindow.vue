<!-- 独立设置窗口 -->
<template>
  <div class="settings-window main-setting">
    <div v-if="backgroundPreviewUrl" class="settings-background" aria-hidden="true">
      <div
        class="settings-background-image"
        :style="{
          backgroundImage: `url(${backgroundPreviewUrl})`,
          transform: `scale(${statusStore.backgroundConfig.scale})`,
        }"
      />
      <div
        class="settings-background-mask"
        :style="{
          backgroundColor: `rgba(0, 0, 0, ${statusStore.backgroundConfig.maskOpacity / 100})`,
        }"
      />
    </div>
    <div class="n-card__content">
      <MainSetting :key="pageKey" :type="settingType" :scroll-to="scrollTo" standalone />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SettingType } from "@/types/main";
import MainSetting from "@/components/Setting/MainSetting.vue";
import { useStatusStore } from "@/stores";
import { useSubwindowBackground } from "@/composables/useSubwindowBackground";
import { initUpdateIpc } from "@/utils/updateIpc";

const settingType = ref<SettingType>("general");
const scrollTo = ref<string>();
const pageKey = ref(0);
const statusStore = useStatusStore();
const { backgroundPreviewUrl } = useSubwindowBackground();

const handleNavigate = (_event: unknown, type: SettingType = "general", target?: string) => {
  settingType.value = type;
  scrollTo.value = target;
  pageKey.value += 1;
};

onMounted(() => {
  initUpdateIpc();
  window.electron?.ipcRenderer.on("setting-window-navigate", handleNavigate);
  window.electron?.ipcRenderer.send("settings-window-ready");
});

onBeforeUnmount(() => {
  window.electron?.ipcRenderer.removeListener("setting-window-navigate", handleNavigate);
});
</script>

<style lang="scss">
.settings-window.main-setting {
  width: 100vw;
  max-width: none !important;
  height: 100vh;
  overflow: hidden;
  background-color: var(--background-hex);

  .settings-background {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .settings-background-image {
    position: absolute;
    inset: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    transform-origin: center center;
    will-change: transform;
  }

  .settings-background-mask {
    position: absolute;
    inset: 0;
  }

  > .n-card__content {
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
    padding: 0;
  }
}

html.image .settings-window.main-setting {
  background-color: transparent;
}
</style>
