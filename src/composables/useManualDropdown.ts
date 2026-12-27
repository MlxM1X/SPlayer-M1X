import { nextTick, ref } from "vue";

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

  return { show, x, y, open, beforeLeave, afterLeave };
};
