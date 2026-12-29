import router from "@/router";
import { useDataStore, useSettingStore } from "@/stores";
import { isLogin } from "@/utils/auth";
import { isElectron } from "@/utils/env";

export const MY_PLAYLIST_PARENT_KEY = "__my_playlists__";
export const PLAYLIST_DESTINATION_PREFIX = "playlist:";

export const STARTUP_PAGE_OPTIONS = [
  { label: "为我推荐", value: "home" },
  { label: "发现音乐", value: "discover" },
  { label: "播客电台", value: "radio-hot" },
  { label: "我喜欢的音乐", value: "like-songs" },
  { label: "我的收藏", value: "like" },
  { label: "我的云盘", value: "cloud" },
  { label: "本地歌曲", value: "local" },
  { label: "最近播放", value: "history" },
] as const;

const isPageAvailable = (key: string): boolean => {
  const settingStore = useSettingStore();
  const loggedIn = isLogin() !== 0;
  switch (key) {
    case "home":
      return true;
    case "discover":
      return settingStore.useOnlineService && !settingStore.sidebarHide.hideDiscover;
    case "radio-hot":
      return settingStore.useOnlineService && !settingStore.sidebarHide.hideRadioHot;
    case "like-songs":
      return settingStore.useOnlineService && loggedIn;
    case "like":
      return settingStore.useOnlineService && loggedIn && !settingStore.sidebarHide.hideLike;
    case "cloud":
      return (
        settingStore.useOnlineService && isLogin() === 1 && !settingStore.sidebarHide.hideCloud
      );
    case "local":
      return isElectron && !settingStore.sidebarHide.hideLocal;
    case "history":
      return settingStore.useOnlineService && !settingStore.sidebarHide.hideHistory;
    default:
      return false;
  }
};

type StartupTarget = { name: string; query?: { id: string } };

/** 解析启动目标；挂载前允许仅凭登录态先进入歌单路由，数据加载后再校验 */
export const resolveStartupDestination = (allowUnverifiedPlaylist = false): StartupTarget => {
  const settingStore = useSettingStore();
  const dataStore = useDataStore();
  const destination = settingStore.startupDestination || "home";
  let target: StartupTarget | null = null;

  if (destination.startsWith(PLAYLIST_DESTINATION_PREFIX)) {
    const playlistId = destination.slice(PLAYLIST_DESTINATION_PREFIX.length);
    const exists = dataStore.userLikeData.playlists.some(
      (playlist) => String(playlist.id) === playlistId,
    );
    if (isLogin() !== 0 && (exists || allowUnverifiedPlaylist)) {
      target = { name: "playlist", query: { id: playlistId } };
    }
  } else if (isPageAvailable(destination)) {
    target = { name: destination };
  }

  return target ?? { name: "home" };
};

/** 冷启动数据加载完成后校验并进入目标；已在该页面时不再导航 */
export const applyStartupDestination = async (): Promise<void> => {
  const target = resolveStartupDestination();
  const resolved = router.resolve(target);
  if (resolved.fullPath === router.currentRoute.value.fullPath) return;
  await router.replace(target);
};
