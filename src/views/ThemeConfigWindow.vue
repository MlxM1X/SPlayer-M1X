<template>
  <div class="theme-config-window">
    <div v-if="backgroundPreviewUrl" class="theme-background" aria-hidden="true">
      <div
        class="theme-background-image"
        :style="{
          backgroundImage: `url(${backgroundPreviewUrl})`,
          transform: `scale(${statusStore.backgroundConfig.scale})`,
        }"
      />
      <div
        class="theme-background-mask"
        :style="{
          backgroundColor: `rgba(0, 0, 0, ${statusStore.backgroundConfig.maskOpacity / 100})`,
        }"
      />
    </div>
    <div class="theme-config-content">
      <ThemeConfig />
    </div>
  </div>
</template>

<script setup lang="ts">
import ThemeConfig from "@/components/Modal/ThemeConfig.vue";
import { useDataStore, useStatusStore } from "@/stores";
import {
  createSettingsBackgroundPreview,
  SETTINGS_BACKGROUND_PREVIEW_EVENT,
} from "@/utils/backgroundPreview";

const statusStore = useStatusStore();
const dataStore = useDataStore();
const backgroundPreviewUrl = ref<string | null>(null);
let backgroundLoadTask = 0;

const revokeBackgroundPreview = () => {
  if (!backgroundPreviewUrl.value) return;
  URL.revokeObjectURL(backgroundPreviewUrl.value);
  backgroundPreviewUrl.value = null;
};

const loadBackgroundPreview = async () => {
  const task = ++backgroundLoadTask;
  if (statusStore.themeBackgroundMode !== "image") {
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
        console.warn("生成主题配置窗口背景缓存失败:", error);
      }
    }
  }
  if (task !== backgroundLoadTask) return;
  revokeBackgroundPreview();
  if (preview) backgroundPreviewUrl.value = URL.createObjectURL(preview);
};

const handleBackgroundRefresh = () => void loadBackgroundPreview();

onMounted(() => {
  window.electron?.ipcRenderer.on("settings-background-preview-changed", handleBackgroundRefresh);
  window.addEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, handleBackgroundRefresh);
  void loadBackgroundPreview();
});

watch(
  () => statusStore.themeBackgroundMode,
  () => void loadBackgroundPreview(),
);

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
.theme-config-window {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: var(--background-hex);

  .theme-background {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .theme-background-image {
    position: absolute;
    inset: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    transform-origin: center center;
    will-change: transform;
  }

  .theme-background-mask {
    position: absolute;
    inset: 0;
  }

  .theme-config-content {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 0;
    padding: 20px 30px 24px;
    overflow: hidden;

    > .n-scrollbar {
      width: 100%;
      height: 100%;
      max-height: none !important;
    }

    .config-section {
      gap: 6px !important;
    }
  }
}

html.image .theme-config-window {
  background-color: transparent;
}
</style>
