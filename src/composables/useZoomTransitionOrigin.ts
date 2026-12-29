/** 以整个窗口中心作为缩放锚点，不随滚动位置或页面内容高度偏移 */
export const updateZoomOrigin = (element: Element): void => {
  if (!(element instanceof HTMLElement)) return;
  const measured = element.getBoundingClientRect();
  let rect = measured;
  // enter-from 已经带了 scale(.95)，还原为布局尺寸后计算可见区域
  const transform = getComputedStyle(element).transform;
  if (transform && transform !== "none") {
    const matrix = new DOMMatrixReadOnly(transform);
    const scaleX = Math.hypot(matrix.a, matrix.b);
    const scaleY = Math.hypot(matrix.c, matrix.d);
    if (scaleX > 0 && scaleY > 0) {
      const width = measured.width / scaleX;
      const height = measured.height / scaleY;
      rect = new DOMRect(
        measured.left + (measured.width - width) / 2,
        measured.top + (measured.height - height) / 2,
        width,
        height,
      );
    }
  }
  if (rect.width <= 0 || rect.height <= 0) return;
  element.style.transformOrigin = `${window.innerWidth / 2 - rect.left}px ${window.innerHeight / 2 - rect.top}px`;
};

/** Vue Transition 的 before-enter / before-leave 共用钩子 */
export const captureZoomOrigin = (element: Element): void => {
  updateZoomOrigin(element);
};

/** 动画结束后恢复默认锚点，避免后续中断或布局变化沿用旧坐标 */
export const resetZoomOrigin = (element: Element): void => {
  if (element instanceof HTMLElement) element.style.removeProperty("transform-origin");
};
