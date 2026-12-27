interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

const VIEWPORT_SELECTOR = ".n-layout-scroll-container, .n-scrollbar-container";

/** 查找当前元素实际所在的滚动视口 */
const findViewport = (element: HTMLElement): HTMLElement | null =>
  element.parentElement?.closest<HTMLElement>(VIEWPORT_SELECTOR) ?? null;

/** 以可见区域中心作为缩放锚点；内容超出视口时不会因为整块高度而偏下 */
export const updateZoomOrigin = (element: Element, viewportRect?: RectLike): void => {
  if (!(element instanceof HTMLElement)) return;
  const measured = element.getBoundingClientRect();
  let rect: RectLike = measured;
  // enter-from 已经带了 scale(.95)，还原为布局尺寸后计算可见区域
  const transform = getComputedStyle(element).transform;
  if (transform && transform !== "none") {
    const matrix = new DOMMatrixReadOnly(transform);
    const scaleX = Math.hypot(matrix.a, matrix.b);
    const scaleY = Math.hypot(matrix.c, matrix.d);
    if (scaleX > 0 && scaleY > 0) {
      const width = measured.width / scaleX;
      const height = measured.height / scaleY;
      rect = {
        left: measured.left + (measured.width - width) / 2,
        top: measured.top + (measured.height - height) / 2,
        right: measured.left + (measured.width + width) / 2,
        bottom: measured.top + (measured.height + height) / 2,
        width,
        height,
      };
    }
  }
  if (rect.width <= 0 || rect.height <= 0) return;

  const viewport = viewportRect ?? findViewport(element)?.getBoundingClientRect();
  const viewportTop = viewport?.top ?? 0;
  const viewportBottom = viewport?.bottom ?? window.innerHeight;
  const viewportLeft = viewport?.left ?? 0;
  const viewportRight = viewport?.right ?? window.innerWidth;

  // 未被裁剪的元素保持默认中心点；超出部分从可见交集计算中心
  const visibleTop = Math.max(rect.top, viewportTop);
  const visibleBottom = Math.min(rect.bottom, viewportBottom);
  const visibleLeft = Math.max(rect.left, viewportLeft);
  const visibleRight = Math.min(rect.right, viewportRight);

  const originX =
    visibleRight > visibleLeft ? (visibleLeft + visibleRight) / 2 - rect.left : rect.width / 2;
  const originY =
    visibleBottom > visibleTop ? (visibleTop + visibleBottom) / 2 - rect.top : rect.height / 2;

  element.style.transformOrigin = `${originX}px ${originY}px`;
};

/** Vue Transition 的 before-enter / before-leave 共用钩子 */
export const captureZoomOrigin = (element: Element): void => {
  updateZoomOrigin(element);
};

/** 动画结束后恢复默认锚点，避免后续中断或布局变化沿用旧坐标 */
export const resetZoomOrigin = (element: Element): void => {
  if (element instanceof HTMLElement) element.style.removeProperty("transform-origin");
};
