import { UI_TUNING } from "@/types/shared/ui";

export const SETTINGS_BACKGROUND_PREVIEW_EVENT = "splayer:settings-background-preview-changed";

/**
 * 为设置窗口生成低分辨率预模糊缓存
 * 只生成一次并存入 IndexedDB，窗口显示时直接复用位图，不再实时做滤镜模糊
 */
export const createSettingsBackgroundPreview = async (source: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(source);
  try {
    const { maxSide, blurPx } = UI_TUNING.settingsBackgroundPreview;
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法创建背景预览画布");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.filter = `blur(${blurPx}px)`;
    // 以三倍覆盖绘制，避免最大模糊时输出边缘发透明
    context.drawImage(bitmap, -width, -height, width * 3, height * 3);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("背景预览生成失败"))),
        "image/jpeg",
        0.86,
      );
    });
  } finally {
    bitmap.close();
  }
};

/** 通知其他窗口背景缓存已更新 */
export const notifySettingsBackgroundPreviewChanged = (): void => {
  window.dispatchEvent(new Event(SETTINGS_BACKGROUND_PREVIEW_EVENT));
  window.electron?.ipcRenderer.send("settings-background-preview-changed");
  // 主窗口也需要立即读取 IndexedDB 中新的背景资源
  window.electron?.ipcRenderer.send("background-image-changed");
};
