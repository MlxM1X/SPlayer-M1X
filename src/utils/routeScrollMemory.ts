import { restoreScrollTop } from "@/utils/scrollMemory";

const scrollPositions = new Map<string, number>();
let cancelRestore: (() => void) | null = null;

const getMainScrollContainer = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("#main-content .n-scrollbar-container");

export const rememberMainScroll = (routeKey: string): void => {
  const container = getMainScrollContainer();
  if (container) scrollPositions.set(routeKey, container.scrollTop);
};

export const cancelMainRouteScrollRestore = (): void => {
  cancelRestore?.();
  cancelRestore = null;
};

/** 在旧页完成离场、新页 DOM 已插入但尚未执行进入动画时恢复 */
export const restoreMainRouteScroll = (routeKey: string): void => {
  cancelMainRouteScrollRestore();
  cancelRestore = restoreScrollTop(getMainScrollContainer, scrollPositions.get(routeKey) ?? 0);
};
