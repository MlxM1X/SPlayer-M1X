/** 主窗口启动背景是否已经完成加载与解码 */
let backgroundReady = false;

const readyCallbacks = new Set<() => void>();

/** 标记启动背景已就绪，重复调用无副作用 */
export const markMainWindowBackgroundReady = (): void => {
  if (backgroundReady) return;
  backgroundReady = true;
  for (const callback of readyCallbacks) callback();
  readyCallbacks.clear();
};

/** 等待启动背景就绪；已经就绪时立即回调 */
export const whenMainWindowBackgroundReady = (callback: () => void): (() => void) => {
  if (backgroundReady) {
    callback();
    return () => {};
  }
  readyCallbacks.add(callback);
  return () => readyCallbacks.delete(callback);
};
