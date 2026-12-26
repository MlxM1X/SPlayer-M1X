import { onScopeDispose, shallowRef, watch, type Ref, type ShallowRef } from "vue";

/**
 * 延迟跟随响应式值；enabled 为 false 时立即更新，关闭延迟时取消未完成计时
 */
export const useDelayedValue = <T>(
  source: Readonly<Ref<T>>,
  enabled: Readonly<Ref<boolean>>,
  delay: number,
): ShallowRef<T> => {
  const delayed = shallowRef<T>(source.value);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  watch(
    [source, enabled],
    ([value, shouldDelay]) => {
      clearTimer();
      if (!shouldDelay || Object.is(value, delayed.value)) {
        delayed.value = value;
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        delayed.value = value;
      }, delay);
    },
    { flush: "sync" },
  );

  onScopeDispose(clearTimer);

  return delayed;
};
