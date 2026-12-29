import { nextTick, onScopeDispose, ref } from "vue";

interface ManualDropdownRequest {
  x: number;
  y: number;
  prepare: () => void;
}

/** 手动下拉菜单：等待旧菜单离场后再显示，确保每次打开都有入场动画 */
export const useManualDropdown = () => {
  const show = ref(false);
  const x = ref(0);
  const y = ref(0);
  let pending: ManualDropdownRequest | null = null;
  let leaving = false;

  const present = (request: ManualDropdownRequest) => {
    request.prepare();
    x.value = request.x;
    y.value = request.y;
    show.value = true;
  };

  const open = (request: ManualDropdownRequest) => {
    pending = request;
    if (show.value || leaving) {
      show.value = false;
      return;
    }
    nextTick(() => {
      const current = pending;
      pending = null;
      if (current) present(current);
    });
  };

  const beforeLeave = () => {
    leaving = true;
  };

  const afterLeave = () => {
    leaving = false;
    const current = pending;
    pending = null;
    if (current) nextTick(() => present(current));
  };

  const dismiss = () => {
    pending = null;
    show.value = false;
  };
  const dismissOnVisibilityChange = () => {
    if (document.hidden) dismiss();
  };
  window.addEventListener("splayer:close-song-menus", dismiss);
  // 焦点离开整个窗口（桌面、子窗口、其它应用）时收回菜单，不依赖判断点击了哪里
  window.addEventListener("blur", dismiss);
  document.addEventListener("visibilitychange", dismissOnVisibilityChange);
  onScopeDispose(() => {
    window.removeEventListener("splayer:close-song-menus", dismiss);
    window.removeEventListener("blur", dismiss);
    document.removeEventListener("visibilitychange", dismissOnVisibilityChange);
  });

  return { show, x, y, open, beforeLeave, afterLeave };
};
