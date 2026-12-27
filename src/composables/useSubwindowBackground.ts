import { useDataStore, useStatusStore } from "@/stores";
import {
  createSettingsBackgroundPreview,
  SETTINGS_BACKGROUND_PREVIEW_EVENT,
} from "@/utils/backgroundPreview";

/** 设置与全部子窗口共用同一份模糊背景预览 */
export const useSubwindowBackground = () => {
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
          console.warn("生成子窗口背景缓存失败:", error);
        }
      }
    }
    if (task !== backgroundLoadTask) return;
    revokeBackgroundPreview();
    if (preview) backgroundPreviewUrl.value = URL.createObjectURL(preview);
  };

  onMounted(() => {
    window.electron?.ipcRenderer.on("settings-background-preview-changed", loadBackgroundPreview);
    window.addEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, loadBackgroundPreview);
    void loadBackgroundPreview();
  });

  watch(
    () => statusStore.themeBackgroundMode,
    () => void loadBackgroundPreview(),
  );

  onBeforeUnmount(() => {
    window.electron?.ipcRenderer.removeListener(
      "settings-background-preview-changed",
      loadBackgroundPreview,
    );
    window.removeEventListener(SETTINGS_BACKGROUND_PREVIEW_EVENT, loadBackgroundPreview);
    backgroundLoadTask += 1;
    revokeBackgroundPreview();
  });

  return { backgroundPreviewUrl };
};
