import { usePlayerController } from "@/core/player/PlayerController";

/** 独立工具子窗口发回主播放器的操作 */
export type PopupToolAction =
  | { type: "rate:set"; rate: number }
  | { type: "autoClose:start"; time: number; remainTime: number }
  | { type: "autoClose:stop" }
  | { type: "abLoop:setPoint"; point: "A" | "B" }
  | { type: "eq:update"; bands: number[]; frequencies?: number[] }
  | { type: "eq:disable" };

/** 仅主窗口执行会直接影响音频引擎的操作 */
export const runPopupToolAction = (action: PopupToolAction): void => {
  const player = usePlayerController();
  switch (action.type) {
    case "rate:set":
      player.setRate(action.rate);
      break;
    case "autoClose:start":
      player.startAutoCloseTimer(action.time, action.remainTime);
      break;
    case "autoClose:stop":
      player.stopAutoCloseTimer();
      break;
    case "abLoop:setPoint":
      player.setAbLoopPoint(action.point);
      break;
    case "eq:update":
      player.updateEq({ bands: action.bands, frequencies: action.frequencies });
      break;
    case "eq:disable":
      player.disableEq();
      break;
  }
};
