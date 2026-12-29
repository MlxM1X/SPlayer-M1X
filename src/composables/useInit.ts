import { mediaSessionManager } from "@/core/player/MediaSessionManager";
import { usePlayerController } from "@/core/player/PlayerController";
import { useDownloadManager } from "@/core/resource/DownloadManager";
import { useDataStore, useSettingStore, useShortcutStore, useStatusStore } from "@/stores";
import { TASKBAR_IPC_CHANNELS } from "@/types/shared";
import { isElectron, isMac } from "@/utils/env";
import { printVersion } from "@/utils/log";
import { openUserAgreement } from "@/utils/modal";
import { useEventListener } from "@vueuse/core";
import { debounce } from "lodash-es";
import { onMounted, watch } from "vue";
import { applyStartupDestination } from "@/utils/startupDestination";

/** 最终聚焦主窗口的延迟时间（毫秒） */
const FINAL_FOCUS_DELAY_MS = 500;

/**
 * 应用初始化时需要执行的操作
 */
export const useInit = () => {
  // init pinia-data
  const dataStore = useDataStore();
  const statusStore = useStatusStore();
  const settingStore = useSettingStore();
  const shortcutStore = useShortcutStore();

  const player = usePlayerController();
  const downloadManager = useDownloadManager();

  // 事件监听
  initEventListener();

  onMounted(async () => {
    // 检查并执行设置迁移
    settingStore.checkAndMigrate();
    // 打印版本信息
    printVersion();
    // 用户协议
    openUserAgreement();
    // 加载数据
    await dataStore.loadData();
    await applyStartupDestination();
    // 初始化 MediaSession
    mediaSessionManager.init();
    // 初始化播放器
    player.playSong({
      autoPlay: settingStore.autoPlay,
      seek: settingStore.memoryLastSeek ? statusStore.currentTime : 0,
    });
    // 同步播放模式
    player.playModeSyncIpc();
    // 初始化自动关闭定时器
    if (statusStore.autoClose.enable) {
      const { endTime, time } = statusStore.autoClose;
      const now = Date.now();
      if (endTime > now) {
        // 计算真实剩余时间
        const realRemainTime = Math.ceil((endTime - now) / 1000);
        player.startAutoCloseTimer(time, realRemainTime);
      } else {
        // 定时器已过期，重置状态
        statusStore.autoClose.enable = false;
        statusStore.autoClose.remainTime = time * 60;
        statusStore.autoClose.endTime = 0;
      }
    }

    // 监听设置变化以更新 ReplayGain
    watch(
      () => [settingStore.enableReplayGain, settingStore.replayGainMode],
      () => player.applyReplayGain(),
    );

    if (isElectron) {
      // 注册全局快捷键
      shortcutStore.registerAllShortcuts();
      // 初始化下载管理器
      downloadManager.init();
      // 显示窗口
      window.electron.ipcRenderer.send("win-loaded");
      // 同步任务栏歌词状态
      const taskbarConfig = await window.electron.ipcRenderer.invoke(
        TASKBAR_IPC_CHANNELS.GET_OPTION,
      );
      statusStore.showTaskbarLyric =
        taskbarConfig?.enabled ?? statusStore.showTaskbarLyric ?? false;
      window.electron.ipcRenderer.send(
        TASKBAR_IPC_CHANNELS.SET_OPTION,
        { enabled: statusStore.showTaskbarLyric },
        true,
      );
      // 显示桌面歌词
      window.electron.ipcRenderer.send("desktop-lyric:toggle", statusStore.showDesktopLyric);
      // 检查更新
      if (settingStore.checkUpdateOnStart) window.electron.ipcRenderer.send("check-update", false);
      // 如果启用macOS歌词，发送初始数据
      if (isMac && settingStore.macos.statusBarLyric.enabled) {
        window.electron.ipcRenderer.send(TASKBAR_IPC_CHANNELS.REQUEST_DATA);
      }
      // 确保主窗口在最后获得焦点
      if (statusStore.showDesktopLyric) {
        setTimeout(() => {
          window.electron.ipcRenderer.send("win-show-main");
        }, FINAL_FOCUS_DELAY_MS);
      }
    }
  });
};

// 可编辑区域保留按键默认行为
const isEditableTarget = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  const tagName = element.tagName?.toLowerCase();
  return (
    ["input", "textarea", "select"].includes(tagName) ||
    element.isContentEditable ||
    Boolean(element.closest?.('[contenteditable="true"], [contenteditable="plaintext-only"]'))
  );
};

// 匹配当前按下的快捷键（修饰键必须完全一致）
const getMatchedShortcutKeys = (event: KeyboardEvent): string[] => {
  const shortcutStore = useShortcutStore();
  const isCtrl = event.ctrlKey || event.metaKey;
  const matched: string[] = [];
  for (const shortcutKey in shortcutStore.shortcutList) {
    const shortcut =
      shortcutStore.shortcutList[shortcutKey as keyof typeof shortcutStore.shortcutList];
    const shortcutParts = shortcut.shortcut.split("+");
    const hasCmdOrCtrl = shortcutParts.includes("CmdOrCtrl");
    const hasShift = shortcutParts.includes("Shift");
    const hasAlt = shortcutParts.includes("Alt");
    if (hasCmdOrCtrl !== isCtrl || hasShift !== event.shiftKey || hasAlt !== event.altKey) {
      continue;
    }
    const mainKey = shortcutParts.find(
      (part: string) => part !== "CmdOrCtrl" && part !== "Shift" && part !== "Alt",
    );
    if (mainKey === event.code) matched.push(shortcutKey);
  }
  return matched;
};

// 必须同步阻止默认行为，不能放进 debounce；否则空格会先触发浏览器翻页
const handleKeyDown = (event: KeyboardEvent) => {
  if (event.isComposing || isEditableTarget(event.target)) return;
  const matchedKeys = getMatchedShortcutKeys(event);
  if (matchedKeys.length === 0) return;
  event.preventDefault();
  event.stopPropagation();
  keyDownEvent(matchedKeys);
};

// 事件监听
const initEventListener = () => {
  // 键盘事件
  useEventListener(window, "keydown", handleKeyDown);
};

// 快捷键动作本身去抖，避免连续触发播放/暂停
const keyDownEvent = debounce((matchedKeys: string[]) => {
  const player = usePlayerController();
  const statusStore = useStatusStore();
  for (const shortcutKey of matchedKeys) {
    console.log(shortcutKey, "快捷键触发");
    switch (shortcutKey) {
      case "playOrPause":
        player.playOrPause();
        break;
      case "playPrev":
        player.nextOrPrev("prev");
        break;
      case "playNext":
        player.nextOrPrev("next");
        break;
      case "seekForward":
        player.seekBy(5000);
        break;
      case "seekBackward":
        player.seekBy(-5000);
        break;
      case "volumeUp":
        player.setVolume("up");
        break;
      case "volumeDown":
        player.setVolume("down");
        break;
      case "toggle-desktop-lyric":
        player.toggleDesktopLyric();
        break;
      case "openPlayer":
        statusStore.showFullPlayer = true;
        break;
      case "closePlayer":
        if (statusStore.showFullPlayer) {
          statusStore.showFullPlayer = false;
        }
        break;
      case "openPlayList":
        statusStore.playListShow = !statusStore.playListShow;
        break;
      default:
        break;
    }
  }
}, 100);
