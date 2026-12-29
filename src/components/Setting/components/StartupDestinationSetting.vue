<template>
  <n-select
    class="set startup-destination-select"
    :value="selectedValue"
    :options="options"
    :fallback-option="fallbackOption"
    :render-label="renderLabel"
    :render-tag="renderTag"
    @update:value="handleSelect"
  />
  <n-modal
    v-model:show="showPlaylistModal"
    preset="card"
    class="startup-playlist-modal"
    :bordered="false"
    style="width: 560px"
    title="选择歌单"
  >
    <div class="startup-playlist-picker">
      <n-scrollbar style="max-height: 65vh">
        <div v-if="loadingPlaylists" class="startup-playlist-loading">
          <n-spin size="small" />
          <n-text depth="3">正在获取...</n-text>
        </div>
        <template v-else>
          <n-list class="startup-playlist-list" :show-divider="false" hoverable clickable>
            <n-list-item
              v-for="item in createdPlaylists"
              :key="item.id"
              class="playlist playlist-picker-item"
              @click="choosePlaylist(item)"
            >
              <template #prefix>
                <n-image
                  :src="item.coverSize?.s || item.cover || '/images/album.jpg?asset'"
                  class="cover"
                  preview-disabled
                  lazy
                />
              </template>
              <n-thing :title="item.name">
                <template #description>
                  <n-text depth="3" class="size">{{ item.count ?? 0 }} 首音乐</n-text>
                </template>
              </n-thing>
            </n-list-item>
            <n-empty
              v-if="!createdPlaylists.length"
              description="暂无创建的歌单"
              style="padding: 24px 0"
            />
          </n-list>
          <n-divider />
          <n-text class="startup-liked-title" depth="3">收藏的歌单</n-text>
          <n-list class="startup-playlist-list" :show-divider="false" hoverable clickable>
            <n-list-item
              v-for="item in likedPlaylists"
              :key="item.id"
              class="playlist playlist-picker-item"
              @click="choosePlaylist(item)"
            >
              <template #prefix>
                <n-image
                  :src="item.coverSize?.s || item.cover || '/images/album.jpg?asset'"
                  class="cover"
                  preview-disabled
                  lazy
                />
              </template>
              <n-thing :title="item.name">
                <template #description>
                  <n-text depth="3" class="size">{{ item.count ?? 0 }} 首音乐</n-text>
                </template>
              </n-thing>
            </n-list-item>
            <n-empty
              v-if="!likedPlaylists.length"
              description="暂无收藏的歌单"
              style="padding: 24px 0"
            />
          </n-list>
        </template>
      </n-scrollbar>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { h } from "vue";
import type { SelectOption } from "naive-ui";
import SvgIcon from "@/components/Global/SvgIcon.vue";
import { useDataStore, useSettingStore } from "@/stores";
import { isLogin, updateUserData, updateUserLikePlaylist } from "@/utils/auth";
import type { CoverType } from "@/types/main";
import {
  MY_PLAYLIST_PARENT_KEY,
  PLAYLIST_DESTINATION_PREFIX,
  STARTUP_PAGE_OPTIONS,
} from "@/utils/startupDestination";

type StartupOption = SelectOption & { icon: string };

const PAGE_ICONS: Record<string, string> = {
  home: "Home",
  discover: "Discover",
  "radio-hot": "Record",
  "like-songs": "Favorite",
  like: "Star",
  cloud: "Cloud",
  local: "FolderMusic",
  history: "History",
};

const settingStore = useSettingStore();
const dataStore = useDataStore();
const showPlaylistModal = ref(false);
const loadingPlaylists = ref(false);
const playlistsLoaded = ref(false);
const MY_PLAYLIST_ICON = "PlayList";

const createdPlaylists = computed(() => {
  const userId = dataStore.userData.userId;
  return dataStore.userLikeData.playlists.filter((playlist) => playlist.userId === userId).slice(1);
});

const likedPlaylists = computed(() => {
  const userId = dataStore.userData.userId;
  return dataStore.userLikeData.playlists.filter((playlist) => playlist.userId !== userId);
});

const options = computed<StartupOption[]>(() => [
  ...STARTUP_PAGE_OPTIONS.map((option) => ({
    ...option,
    icon: PAGE_ICONS[option.value],
  })),
  { label: "我的歌单", value: MY_PLAYLIST_PARENT_KEY, icon: MY_PLAYLIST_ICON },
]);

const selectedPlaylist = computed(() => {
  if (!settingStore.startupDestination?.startsWith(PLAYLIST_DESTINATION_PREFIX)) return null;
  const id = settingStore.startupDestination.slice(PLAYLIST_DESTINATION_PREFIX.length);
  return dataStore.userLikeData.playlists.find((playlist) => String(playlist.id) === id) ?? null;
});

const selectedValue = computed(() => settingStore.startupDestination || "home");

const toSelectedPlaylistOption = (value: string | number): StartupOption => ({
  label: selectedPlaylist.value ? `我的歌单 · ${selectedPlaylist.value.name}` : "我的歌单",
  value: String(value),
  icon: MY_PLAYLIST_ICON,
});

const fallbackOption = (value: string | number): StartupOption =>
  String(value).startsWith(PLAYLIST_DESTINATION_PREFIX)
    ? toSelectedPlaylistOption(value)
    : {
        label: "为我推荐",
        value: "home",
        icon: PAGE_ICONS.home,
      };

const renderOptionContent = (option: StartupOption) =>
  h(
    "span",
    {
      class: "startup-destination-option",
      style: { display: "flex", alignItems: "center", gap: "8px", lineHeight: "1" },
    },
    [
      h(SvgIcon, { name: option.icon || "PlayList", size: 18 }),
      h("span", null, String(option.label ?? "")),
    ],
  );

const renderLabel = (option: SelectOption) => renderOptionContent(option as StartupOption);
const renderTag = ({ option }: { option: SelectOption }) =>
  renderOptionContent(option as StartupOption);

const handleSelect = (value: string | number | Array<string | number> | null) => {
  if (value === MY_PLAYLIST_PARENT_KEY) {
    showPlaylistModal.value = true;
    return;
  }
  if (typeof value === "string") settingStore.startupDestination = value;
};

const choosePlaylist = (playlist: CoverType) => {
  settingStore.startupDestination = `${PLAYLIST_DESTINATION_PREFIX}${playlist.id}`;
  showPlaylistModal.value = false;
};

const loadAccountPlaylists = async () => {
  if (playlistsLoaded.value || loadingPlaylists.value) return;
  if (!isLogin()) {
    playlistsLoaded.value = true;
    return;
  }
  loadingPlaylists.value = true;
  try {
    if (!dataStore.userData.userId) await updateUserData();
    await updateUserLikePlaylist();
    playlistsLoaded.value = true;
  } catch (error) {
    console.error("[StartupDestination] 获取账户歌单失败", error);
  } finally {
    loadingPlaylists.value = false;
  }
};

watch(showPlaylistModal, (open) => {
  if (open) void loadAccountPlaylists();
});
</script>

<style lang="scss" scoped>
.startup-destination-select {
  width: 180px;
}

.startup-destination-option {
  display: flex;
  align-items: center;
  gap: 8px;
  line-height: 1;
}

.startup-playlist-picker {
  margin-top: -8px;
  :deep(.n-scrollbar:has(.n-scrollbar-rail__scrollbar) .n-scrollbar-content) {
    padding-right: var(--ui-scrollbar-gutter, 10px);
  }
}

.startup-playlist-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 160px;
}

.startup-playlist-list {
  :deep(.n-list-item) {
    padding: 6px 8px !important;
  }
  :deep(.n-list-item__prefix) {
    margin-right: 10px;
  }
  :deep(.n-thing-main-header) {
    margin-bottom: -2px !important;
    line-height: 1.2;
  }
  :deep(.n-thing-main-description) {
    line-height: 1.2;
  }
  .cover {
    width: 36px;
    height: 36px;
    border-radius: var(--ui-radius-small);
    overflow: hidden;
  }
}

.startup-liked-title {
  display: block;
  margin: 0 0 8px 4px;
  font-size: 13px;
}

:deep(.startup-playlist-modal .n-card__content) {
  padding-top: 8px;
}
</style>
