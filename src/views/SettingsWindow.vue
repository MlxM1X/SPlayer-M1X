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
import { useDataStore, useStatusStore } from "@/stores";
import {
  createSettingsBackgroundPreview,
  SETTINGS_BACKGROUND_PREVIEW_EVENT,
} from "@/utils/backgroundPreview";

const settingType = ref<SettingType>("general");
const scrollTo = ref<string>();
const pageKey = ref(0);
const statusStore = useStatusStore();
const dataStore = useDataStore();
const backgroundPreviewUrl = ref<string | null>(null);
let backgroundLoadTask = 0;

const handleNavigate = (_event: unknown, type: SettingType = "general", target?: string) => {
  settingType.value = type;
  scrollTo.value = target;
  pageKey.value += 1;
};

const revokeBackgroundPreview = () => {
  if (!backgroundPreviewUrl.value) return;
  URL.revokeObjectURL(backgroundPreviewUrl.value);
  backgroundPreviewUrl.value = null;
};

// 预建窗口在后台先读缓存或生成一次模糊位图，显示时不再实时模糊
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
        console.warn("生成设置窗口背景缓存失败:", error);
      }
    }
  }
  if (task !== backgroundLoadTask) return;
  revokeBackgroundPreview();
  if (preview) backgroundPreviewUrl.value = URL.createObjectURL(preview);
};

const handleBackgroundRefresh = () => {
  void loadBackgroundPreview();
};

onMounted(() => {
  window.electron?.ipcRenderer.on("setting-window-navigate", handleNavigate);
  window.electron?.ipcRenderer.on("settings-background-preview-changed", handleBackgroundRefresh);
  window.addEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, handleBackgroundRefresh);
  void loadBackgroundPreview();
  window.electron?.ipcRenderer.send("settings-window-ready");
});

watch(
  () => statusStore.themeBackgroundMode,
  () => void loadBackgroundPreview(),
);

onBeforeUnmount(() => {
  window.electron?.ipcRenderer.removeListener("setting-window-navigate", handleNavigate);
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
