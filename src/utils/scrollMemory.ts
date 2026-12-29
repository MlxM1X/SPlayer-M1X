type ScrollContainerGetter = () => HTMLElement | null;

/** 在内容/动画就绪前按帧重试恢复滚动位置；用户主动滚动则立即放弃恢复 */
export const restoreScrollTop = (
  getContainer: ScrollContainerGetter,
  target: number,
  maxFrames = 180,
): (() => void) => {
  let frame = 0;
  let raf = 0;
  let stopped = false;
  let container: HTMLElement | null = null;

  const cleanup = () => {
    container?.removeEventListener("wheel", stop);
    container?.removeEventListener("pointerdown", stop);
    container?.removeEventListener("touchstart", stop);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    cleanup();
  };
  const attempt = () => {
    if (stopped) return;
    const nextContainer = getContainer();
    if (nextContainer && nextContainer !== container) {
      cleanup();
      container = nextContainer;
      container.addEventListener("wheel", stop, { passive: true });
      container.addEventListener("pointerdown", stop, { passive: true });
      container.addEventListener("touchstart", stop, { passive: true });
    }
    if (container) {
      container.scrollTop = target;
      if (Math.abs(container.scrollTop - target) <= 1) {
        stop();
        return;
      }
    }
    if (++frame > maxFrames) {
      stop();
      return;
    }
    raf = requestAnimationFrame(attempt);
  };
  attempt();
  return stop;
};
