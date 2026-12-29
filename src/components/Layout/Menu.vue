<!-- 主菜单 -->
<template>
  <n-menu
    ref="menuRef"
    v-model:value="menuActiveKey"
    v-model:expanded-keys="settingStore.menuExpandedKeys"
    :class="{ cover: settingStore.menuShowCover }"
    :indent="0"
    :root-indent="26"
    :collapsed="statusStore.menuCollapsed && isDesktop"
    :collapsed-width="64"
    :collapsed-icon-size="22"
    :options="menuOptions"
    :render-label="renderMenuLabel"
    :node-props="getMenuNodeProps"
    @dragover="handlePlaylistZoneDragOver"
    @drop="handlePlaylistZoneDrop"
    @update:value="menuUpdate"
  />
</template>

<script setup lang="ts">
import { useMobile } from "@/composables/useMobile";
import { usePlayerController } from "@/core/player/PlayerController";
import { useSongManager } from "@/core/player/SongManager";
import {
  useDataStore,
  useLocalStore,
  useMusicStore,
  useSettingStore,
  useStatusStore,
} from "@/stores";
import type { CoverType } from "@/types/main";
import { isLogin, updateUserLikePlaylist } from "@/utils/auth";
import { isElectron } from "@/utils/env";
import { renderIcon } from "@/utils/helper";
import { openCreatePlaylist } from "@/utils/modal";
import { playlistTracks } from "@/api/playlist";
import SvgIcon from "@/components/Global/SvgIcon.vue";
import {
  canDropToLocalPlaylist,
  canDropToOnlinePlaylist,
  endPlaylistDrag,
  playlistDragState,
} from "@/composables/usePlaylistDrag";
import { debounce } from "lodash-es";
import {
  type MenuGroupOption,
  type MenuInst,
  type MenuNodeProps,
  type MenuOption,
  NBadge,
  NButton,
  NEllipsis,
  NText,
  NPopselect,
} from "naive-ui";
import { RouterLink, useRouter } from "vue-router";

const emit = defineEmits<{ (e: "menu-click", key: string): void }>();

const router = useRouter();
const dataStore = useDataStore();
const localStore = useLocalStore();
const musicStore = useMusicStore();
const statusStore = useStatusStore();
const settingStore = useSettingStore();
const player = usePlayerController();
const songManager = useSongManager();

const { isDesktop } = useMobile();

// 菜单数据
const menuRef = ref<MenuInst | null>(null);
const menuActiveKey = ref<string | number>((router.currentRoute.value.name as string) || "home");

const handlePlaylistZoneDragOver = (event: DragEvent) => {
  if (!playlistDragState.active) return;
  event.preventDefault();
  event.stopPropagation();
};

const handlePlaylistZoneDrop = (event: DragEvent) => {
  if (!playlistDragState.active) return;
  event.preventDefault();
  event.stopPropagation();
  endPlaylistDrag();
};

/** Naive NMenu 只读取 node-props 的整行属性，不会展开 option.props */
const getMenuNodeProps: MenuNodeProps = (option) => {
  return (option.props ?? {}) as ReturnType<MenuNodeProps>;
};

// 刷新私人漫游
const handleRefreshFM = async (e: Event) => {
  e.stopPropagation();
  await songManager.refreshPersonalFM();
  // 刷新后如果处于私人漫游模式，则重新播放
  if (statusStore.personalFmMode && musicStore.personalFMSong?.id) {
    player.playSong();
  }
};

// 菜单内容
const menuOptions = computed<MenuOption[] | MenuGroupOption[]>(() => {
  return settingStore.useOnlineService
    ? [
        {
          key: "home",
          link: "home",
          label: "为我推荐",
          icon: renderIcon("Home", {
            style: {
              transform: "translateY(-1px)",
            },
          }),
        },
        {
          key: "discover",
          link: "discover",
          label: "发现音乐",
          show: !settingStore.sidebarHide.hideDiscover,
          icon: renderIcon("Discover", {
            style: {
              transform: "translateY(-1px)",
            },
          }),
        },
        {
          key: "personal-fm",
          label: () =>
            h("div", { class: "user-liked roaming-label" }, [
              h(NText, null, () => "私人漫游"),
              h(NButton, {
                type: "tertiary",
                round: true,
                strong: true,
                secondary: true,
                renderIcon: renderIcon("Refresh"),
                onClick: handleRefreshFM,
              }),
            ]),
          show: isLogin() !== 0 && !settingStore.sidebarHide.hidePersonalFM,
          icon: renderIcon("Radio", {
            style: {
              transform: "translateY(-1px)",
            },
          }),
        },
        {
          key: "radio-hot",
          link: "radio-hot",
          label: "播客电台",
          show: !settingStore.sidebarHide.hideRadioHot,
          icon: renderIcon("Record", {
            style: {
              transform: "translateY(-1px)",
            },
          }),
        },
        {
          key: "divider",
          type: "divider",
        },
        {
          key: "like-songs",
          label: () =>
            h("div", { class: "user-liked" }, [
              h(NText, null, () => "我喜欢的音乐"),
              !settingStore.sidebarHide.hideHeartbeatMode
                ? h(NButton, {
                    type: statusStore.shuffleMode === "heartbeat" ? "primary" : "default",
                    round: true,
                    strong: true,
                    secondary: true,
                    renderIcon: renderIcon("HeartBit"),
                    onClick: (event: Event) => {
                      event.stopPropagation();
                      openHeartMode();
                    },
                  })
                : null,
            ]),
          icon: renderIcon("Favorite"),
        },
        {
          key: "like",
          link: "like",
          label: "我的收藏",
          show: !settingStore.sidebarHide.hideLike,
          icon: renderIcon("Star"),
        },
        {
          key: "cloud",
          link: "cloud",
          label: "我的云盘",
          show: isLogin() === 1 && !settingStore.sidebarHide.hideCloud,
          icon: renderIcon("Cloud"),
        },
        {
          key: "download",
          label: () =>
            h(
              NBadge,
              {
                show: dataStore.downloadingSongs.length > 0,
                value: dataStore.downloadingSongs.length,
                offset: [22, 13],
              },
              () => "下载管理",
            ),
          show: statusStore.isDeveloperMode && isElectron && !settingStore.sidebarHide.hideDownload,
          icon: renderIcon("Download"),
        },
        {
          key: "streaming",
          link: "streaming",
          label: "流媒体",
          show: settingStore.streamingEnabled,
          icon: renderIcon("Stream"),
        },
        {
          key: "local",
          link: "local",
          label: "本地歌曲",
          show: isElectron && !settingStore.sidebarHide.hideLocal,
          icon: renderIcon("FolderMusic"),
        },
        {
          key: "history",
          link: "history",
          label: "最近播放",
          show: !settingStore.sidebarHide.hideHistory,
          icon: renderIcon("History"),
        },
        {
          key: "divider-two",
          type: "divider",
        },
        {
          key: "user-playlists",
          show: !settingStore.sidebarHide.hideUserPlaylists,
          icon: statusStore.menuCollapsed ? renderIcon("PlaylistAdd") : undefined,
          label: () =>
            h("div", { class: "user-list" }, [
              h(NText, { depth: 3 }, () =>
                statusStore.playlistMode === "online" ? "创建的歌单" : "本地歌单",
              ),
              h(
                NPopselect,
                {
                  options: [
                    { label: "在线歌单", value: "online" },
                    { label: "本地歌单", value: "local" },
                  ],
                  value: statusStore.playlistMode,
                  trigger: "click",
                  onUpdateValue: (value: "online" | "local") => {
                    statusStore.playlistMode = value;
                  },
                },
                () =>
                  h(NButton, {
                    type: "tertiary",
                    round: true,
                    strong: true,
                    secondary: true,
                    renderIcon: renderIcon("Menu"),
                    onClick: (e: Event) => e.stopPropagation(),
                  }),
              ),
              h(NButton, {
                type: "tertiary",
                round: true,
                strong: true,
                secondary: true,
                renderIcon: renderIcon("Add"),
                onclick: (event: Event) => {
                  event.stopPropagation();
                  openCreatePlaylist(statusStore.playlistMode === "local");
                },
              }),
            ]),
          children:
            statusStore.playlistMode === "online"
              ? [...createPlaylist.value]
              : [...localPlaylistMenu.value],
        },
        // 收藏的歌单
        {
          key: "liked-playlists",
          show: !settingStore.sidebarHide.hideLikedPlaylists,
          icon: statusStore.menuCollapsed ? renderIcon("PlaylistAddCheck") : undefined,
          label: () =>
            h(
              "div",
              { class: "user-list" },
              h(NText, { depth: 3 }, () => ["收藏的歌单"]),
            ),
          children: [...likedPlaylist.value],
        },
      ]
    : [
        {
          key: "local",
          link: "local",
          label: "音乐库",
          show: isElectron,
          icon: renderIcon("FolderMusic"),
        },
        {
          key: "local-albums",
          link: "local-albums",
          label: "专辑",
          show:
            isElectron &&
            (localStore.localSongs?.length > 0 || settingStore.localFilesPath?.length > 0),
          icon: renderIcon("Album"),
        },
        {
          key: "local-artists",
          link: "local-artists",
          label: "艺术家",
          show:
            isElectron &&
            (localStore.localSongs?.length > 0 || settingStore.localFilesPath?.length > 0),
          icon: renderIcon("Person"),
        },
        {
          key: "divider",
          type: "divider",
          show: localPlaylistMenu.value.length > 0,
        },
        // 本地歌单
        {
          key: "local-playlists",
          show: localPlaylistMenu.value.length > 0,
          icon: statusStore.menuCollapsed ? renderIcon("PlaylistAdd") : undefined,
          label: () =>
            h("div", { class: "user-list" }, [
              h(NText, { depth: 3 }, () => "本地歌单"),
              h(NButton, {
                type: "tertiary",
                round: true,
                strong: true,
                secondary: true,
                renderIcon: renderIcon("Add"),
                onclick: (event: Event) => {
                  event.stopPropagation();
                  openCreatePlaylist(true);
                },
              }),
            ]),
          children: [...localPlaylistMenu.value],
        },
      ];
});

// 生成歌单列表
const clearHoveredPlaylist = (key: string) => {
  if (playlistDragState.hoveredKey === key) playlistDragState.hoveredKey = null;
};

let clearHoveredTimer: number | null = null;

const scheduleClearHoveredPlaylist = (key: string) => {
  if (clearHoveredTimer !== null) window.clearTimeout(clearHoveredTimer);
  clearHoveredTimer = window.setTimeout(() => {
    clearHoveredTimer = null;
    clearHoveredPlaylist(key);
  }, 200);
};

const handlePlaylistDragOver = (event: DragEvent, key: string, canAccept: () => boolean) => {
  if (!canAccept()) return;
  event.preventDefault();
  event.stopPropagation();
  if (clearHoveredTimer !== null) {
    window.clearTimeout(clearHoveredTimer);
    clearHoveredTimer = null;
  }
  if (playlistDragState.hoveredKey !== key) playlistDragState.hoveredKey = key;
};

const handlePlaylistDragLeave = (event: DragEvent, key: string) => {
  const current = event.currentTarget as HTMLElement | null;
  if (!current) return;
  if (event.relatedTarget instanceof Node && current.contains(event.relatedTarget)) return;
  const rect = current.getBoundingClientRect();
  if (
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  ) {
    return;
  }
  // 跨到相邻菜单项或经过内部子元素时，延迟 200ms 再清理旧状态
  scheduleClearHoveredPlaylist(key);
};

const showDelayedAddMessage = (key: string, isLocal: boolean) => {
  let messageTimer: number | null = null;
  let loadingMessage: ReturnType<typeof window.$message.loading> | null = null;
  messageTimer = window.setTimeout(() => {
    loadingMessage = window.$message.loading(
      isLocal ? "正在添加歌曲至本地歌单" : "正在添加歌曲至歌单",
      { duration: 0 },
    );
  }, 1000);
  return {
    done: () => {
      if (messageTimer !== null) window.clearTimeout(messageTimer);
      loadingMessage?.destroy();
      clearHoveredPlaylist(key);
    },
  };
};

const addDraggedSongToOnlinePlaylist = async (
  playlistId: number | string,
  playlistName: string,
  key: string,
) => {
  const song = playlistDragState.song;
  if (!song || !canDropToOnlinePlaylist()) return;
  const delayedMessage = showDelayedAddMessage(key, false);
  try {
    const result = await playlistTracks(Number(playlistId), [Number(song.id)]);
    if (result.status === 200 && result.body?.code === 200) {
      window.$message.success(`已添加到歌单 "${playlistName}"`);
      await updateUserLikePlaylist();
    } else {
      window.$message.error(result.body?.message || result.message || "添加失败，请重试");
    }
  } catch (error) {
    window.$message.error("添加失败，请重试");
  } finally {
    delayedMessage.done();
  }
};

const addDraggedSongToLocalPlaylist = async (
  playlistId: number | string,
  playlistName: string,
  key: string,
) => {
  const song = playlistDragState.song;
  if (!song || !canDropToLocalPlaylist()) return;
  const delayedMessage = showDelayedAddMessage(key, true);
  try {
    const result = await localStore.addSongsToLocalPlaylist(Number(playlistId), [String(song.id)]);
    if (result.success) {
      if (result.addedCount > 0) {
        window.$message.success(`已添加到歌单 "${playlistName}"`);
      } else {
        window.$message.info("所选歌曲已在歌单中");
      }
    } else {
      window.$message.error("添加失败，歌单不存在");
    }
  } catch (error) {
    window.$message.error("添加失败，请重试");
  } finally {
    delayedMessage.done();
  }
};

const renderPlaylist = (playlist: CoverType[], showCover: boolean, droppable = false) => {
  if (!isLogin()) return [];
  const dragActive = playlistDragState.active;
  const dragHoveredKey = playlistDragState.hoveredKey;
  return playlist.map((playlist) => {
    const dropKey = `online:${playlist.id}`;
    const canAccept = () => droppable && canDropToOnlinePlaylist();
    const active = dragActive && droppable && canAccept();
    const hovered = active && dragHoveredKey === dropKey;
    return {
      key: playlist.id,
      props: {
        class: {
          "playlist-drop-target": active,
          "playlist-drop-ready": hovered,
        },
        onDragover: (event: DragEvent) => handlePlaylistDragOver(event, dropKey, canAccept),
        onDragleave: (event: DragEvent) => handlePlaylistDragLeave(event, dropKey),
        onDrop: (event: DragEvent) => {
          if (!canAccept()) return;
          event.preventDefault();
          event.stopPropagation();
          void addDraggedSongToOnlinePlaylist(playlist.id, playlist.name, dropKey);
        },
      },
      label: () =>
        h("div", { class: showCover ? "pl-cover" : "playlist-text-label" }, [
          ...(showCover
            ? [
                h("span", { class: "playlist-cover-box" }, [
                  h("img", {
                    class: "playlist-cover-image",
                    src: playlist.coverSize?.s || playlist.cover || "/images/album.jpg?asset",
                    alt: "",
                    draggable: false,
                    loading: "eager",
                    onError: (event: Event) => {
                      const img = event.currentTarget as HTMLImageElement;
                      if (img.getAttribute("src") !== "/images/album.jpg?asset") {
                        img.setAttribute("src", "/images/album.jpg?asset");
                      }
                    },
                  }),
                  ...(hovered
                    ? [
                        h("span", { class: "playlist-drop-check" }, [
                          h(SvgIcon, { name: "Add", size: 20 }),
                        ]),
                      ]
                    : []),
                ]),
              ]
            : []),
          h(NEllipsis, null, () => playlist.name),
        ]),
      icon: showCover ? undefined : renderIcon("PlayList"),
    };
  });
};

// 创建的歌单
const createPlaylist = computed<MenuOption[]>(() => {
  const userId = dataStore.userData.userId;
  const list = dataStore.userLikeData.playlists
    .filter((playlist) => playlist?.userId === userId)
    .slice(1);
  return renderPlaylist(list, settingStore.menuShowCover, true);
});

// 收藏的歌单
const likedPlaylist = computed<MenuOption[]>(() => {
  const userId = dataStore.userData.userId;
  const list = dataStore.userLikeData.playlists.filter((playlist) => playlist?.userId !== userId);
  return renderPlaylist(list, settingStore.menuShowCover);
});

// 本地歌单菜单
const localPlaylistMenu = computed<MenuOption[]>(() => {
  const playlists = localStore.localPlaylists;
  if (!playlists || playlists.length === 0) return [];
  const dragActive = playlistDragState.active;
  const dragHoveredKey = playlistDragState.hoveredKey;
  return playlists.map((playlist) => {
    const dropKey = `local:${playlist.id}`;
    const canAccept = () => canDropToLocalPlaylist();
    const active = dragActive && canAccept();
    const hovered = active && dragHoveredKey === dropKey;
    return {
      key: `local-${playlist.id}`,
      props: {
        class: {
          "playlist-drop-target": active,
          "playlist-drop-ready": hovered,
        },
        onDragover: (event: DragEvent) => handlePlaylistDragOver(event, dropKey, canAccept),
        onDragleave: (event: DragEvent) => handlePlaylistDragLeave(event, dropKey),
        onDrop: (event: DragEvent) => {
          if (!canAccept()) return;
          event.preventDefault();
          event.stopPropagation();
          void addDraggedSongToLocalPlaylist(playlist.id, playlist.name, dropKey);
        },
      },
      label: () =>
        h("div", { class: settingStore.menuShowCover ? "pl-cover" : "playlist-text-label" }, [
          ...(settingStore.menuShowCover
            ? [
                h("span", { class: "playlist-cover-box" }, [
                  h("img", {
                    class: "playlist-cover-image",
                    src: playlist.cover || "/images/album.jpg?asset",
                    alt: "",
                    draggable: false,
                    loading: "eager",
                    onError: (event: Event) => {
                      const img = event.currentTarget as HTMLImageElement;
                      if (img.getAttribute("src") !== "/images/album.jpg?asset") {
                        img.setAttribute("src", "/images/album.jpg?asset");
                      }
                    },
                  }),
                  ...(hovered
                    ? [
                        h("span", { class: "playlist-drop-check" }, [
                          h(SvgIcon, { name: "Add", size: 20 }),
                        ]),
                      ]
                    : []),
                ]),
              ]
            : []),
          h(NEllipsis, null, () => playlist.name),
        ]),
      icon: settingStore.menuShowCover ? undefined : renderIcon("PlayList"),
    };
  });
});

// 渲染菜单路由
const renderMenuLabel = (option: MenuOption) => {
  // 路由链接
  if ("link" in option) {
    return h(RouterLink, { to: { name: option.link as string } }, () => option.label as string);
  }
  return typeof option.label === "function" ? option.label() : (option.label as string);
};

// 菜单项更改
const menuUpdate = (key: string, item: MenuOption) => {
  emit("menu-click", key);
  // 私人漫游
  if (key === "personal-fm") {
    if (!musicStore.personalFMSong?.id) {
      window.$message.error("开启私人漫游出错，请重试");
      return;
    }
    if (statusStore.personalFmMode) {
      player.play();
    } else {
      // 更改播放模式
      statusStore.personalFmMode = true;
      statusStore.shuffleMode = "off";
      player.playSong();
    }
    statusStore.showFullPlayer = true;
    window.$message.info("已开启私人漫游", { icon: renderIcon("Radio") });
    return;
  }
  if (typeof key === "number") {
    router.push({
      name: "playlist",
      query: { id: item.key },
    });
  } else if (typeof key === "string" && key.startsWith("local-")) {
    // 检查是否为本地歌单（16位数字ID）
    const localId = key.replace("local-", "");
    const isLocalPlaylist = localStore.isLocalPlaylist(localId);
    if (isLocalPlaylist) {
      router.push({
        name: "playlist",
        query: { id: localId },
      });
    }
  } else {
    switch (key) {
      case "like-songs":
        router.push({
          name: "like-songs",
        });
        break;
      // 下载管理
      case "download":
        router.push({
          name:
            dataStore.downloadingSongs.length > 0 ? "download-downloading" : "download-downloaded",
        });
        break;
      default:
        break;
    }
  }
};

// 选中菜单项
const checkMenuItem = () => {
  // 当前路由名称
  let routerName =
    (router.currentRoute.value.matched?.[0]?.name as string) ||
    (router.currentRoute.value?.name as string);
  if (!routerName) return;
  // 处理路由名称
  const prefixMap = [
    { prefix: "discover-", name: "discover" },
    // 本地模式下不合并 local- 前缀的路由
    { prefix: "local-", name: "local", skipInLocalMode: true },
    { prefix: "like-", name: "like", exclude: "like-songs" },
    { prefix: "download-", name: "download" },
    { prefix: "streaming-", name: "streaming" },
  ];
  for (const item of prefixMap) {
    if (item.skipInLocalMode && !settingStore.useOnlineService) continue;
    if (routerName.startsWith(item.prefix) && (!item.exclude || routerName !== item.exclude)) {
      routerName = item.name;
      break;
    }
  }
  // 显示菜单
  menuRef.value?.showOption(routerName);
  // 本地模式下处理
  if (!settingStore.useOnlineService) {
    if (routerName === "local-songs" || routerName === "local-folders") {
      routerName = "local";
    }
  }
  // 高亮菜单
  switch (routerName) {
    case "playlist": {
      // 获取歌单 id
      const playlistId = Number(router.currentRoute.value.query.id || 0);
      // 是否处于用户歌单
      const isUserPlaylist = dataStore.userLikeData.playlists.some(
        (playlist) => playlist?.id === playlistId,
      );
      // 是否为本地歌单
      const isLocalPlaylist = localStore.isLocalPlaylist(playlistId);
      if (!playlistId) menuActiveKey.value = "home";
      if (isUserPlaylist) {
        menuActiveKey.value = Number(playlistId);
        menuRef.value?.showOption(playlistId);
      } else if (isLocalPlaylist) {
        menuActiveKey.value = `local-${playlistId}`;
        menuRef.value?.showOption(`local-${playlistId}`);
      } else {
        menuActiveKey.value = "home";
      }
      break;
    }
    default:
      menuActiveKey.value = routerName;
      break;
  }
};

// 开启心动模式
const openHeartMode = debounce(() => player.toggleShuffle("heartbeat"), 1000, {
  leading: true,
  trailing: false,
});

// 本地模式下自动展开本地歌单
onMounted(() => {
  if (!settingStore.useOnlineService && localPlaylistMenu.value.length > 0) {
    if (!settingStore.menuExpandedKeys.includes("local-playlists")) {
      settingStore.menuExpandedKeys.push("local-playlists");
    }
  }
});

// 监听路由
watch(
  () => [router.currentRoute.value, dataStore.userLikeData.playlists],
  () => checkMenuItem(),
);
</script>

<style lang="scss" scoped>
.n-menu {
  padding-bottom: 14px;
  :deep(.n-menu-item),
  :deep(.n-submenu),
  :deep(.n-menu-item-group-title) {
    margin-top: 0;
  }
  :deep(.n-menu-item) {
    .n-menu-item-content {
      &::before {
        border-left: none;
        transition: background-color 0.3s var(--n-bezier);
      }
      &.n-menu-item-content--selected {
        .n-text {
          color: var(--primary-hex);
        }
      }
    }
  }
}
</style>

<style lang="scss">
.user-liked {
  display: flex;
  align-items: center;
  justify-content: space-between;
  .n-button {
    margin-left: 12px;
    --n-height: 30px;
    --n-padding: 0 16px;
    --n-icon-size: 20px;
  }
}
.user-list {
  display: flex;
  align-items: center;
  gap: 8px;
  .n-text {
    font-size: 0.93em;
  }
  .n-button {
    --n-height: 22px;
    --n-padding: 0 12px;
    --n-icon-size: 12px;
  }
}
.pl-cover {
  display: flex;
  align-items: center;
  .playlist-cover-box {
    position: relative;
    display: inline-flex;
    flex: 0 0 27px;
    width: 27px;
    height: 27px;
    min-width: 27px;
    margin-right: 10px;
    overflow: hidden;
    border-radius: var(--ui-radius-small);
  }
  .playlist-cover-image {
    display: block;
    object-fit: cover;
    width: 100%;
    height: 100%;
  }
}
.playlist-text-label {
  display: flex;
  align-items: center;
  position: relative;
}
.playlist-drop-target {
  transition: color var(--ui-hover-duration) ease;
}
.playlist-drop-ready {
  > .n-menu-item-content,
  .n-menu-item-content {
    transition-duration: var(--ui-hover-enter-duration) !important;
    transition-delay: 0s !important;
    &::before {
      background-color: var(--n-item-color-hover) !important;
      transition-duration: var(--ui-hover-enter-duration) !important;
      transition-delay: 0s !important;
    }
  }
}
.playlist-drop-ready .playlist-cover-box::after {
  position: absolute;
  inset: 0;
  z-index: 1;
  content: "";
  pointer-events: none;
  background-color: #494949;
}
html[data-theme="light"] body .playlist-drop-ready .playlist-cover-box::after {
  background-color: #c8c8c8;
}
.n-menu-item-content.playlist-drop-ready {
  transition-duration: var(--ui-hover-enter-duration) !important;
  &::before {
    background-color: var(--n-item-color-hover) !important;
    transition-duration: var(--ui-hover-enter-duration) !important;
  }
}
.playlist-drop-check {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  pointer-events: none;
  svg {
    stroke: currentColor;
    stroke-width: 0.8px;
    transform: scale(1.08);
  }
}
.roaming-label {
  .n-button {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s;
  }
  &:hover {
    .n-button {
      opacity: 1;
      pointer-events: auto;
    }
  }
}
html body .sider-all .n-menu .n-icon,
html body .sider-all .n-menu .n-menu-item-content-header,
html body .sider-all .n-menu .n-menu-item-group-title {
  color: var(--ui-text-normal);
}
</style>
