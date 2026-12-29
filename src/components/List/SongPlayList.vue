<!-- 播放列表 -->
<template>
  <n-drawer
    v-model:show="statusStore.playListShow"
    :class="{
      'full-player': statusStore.showFullPlayer,
      'borderless-queue': useBorderless && !statusStore.showFullPlayer,
    }"
    :auto-focus="false"
    display-directive="show"
    id="main-playlist"
    style="width: var(--ui-queue-width)"
  >
    <n-drawer-content :native-scrollbar="false" closable>
      <template #header>
        <div class="playlist-header">
          <n-text class="name">播放队列</n-text>
          <n-text class="count" depth="3"> {{ dataStore.playList.length }} 首歌曲 </n-text>
        </div>
      </template>
      <Transition name="fade" mode="out-in">
        <!-- 播放列表 -->
        <VirtualScroll
          v-if="dataStore.playList.length"
          ref="playListRef"
          :item-height="SONG_ITEM_HEIGHT"
          :item-fixed="true"
          :items="playListData"
          :default-scroll-index="statusStore.playIndex"
          class="playlist-list"
          :class="{ 'is-dragging-global': isDragging }"
          :style="{ maxHeight: queueListHeight }"
          :height="queueListHeight"
        >
          <template #default="{ item: songData, index }">
            <div class="song-node">
              <div
                v-if="
                  isDragging && dropIndicator.index === index && dropIndicator.position === 'top'
                "
                class="drop-line line-top"
              ></div>
              <div
                v-if="
                  isDragging && dropIndicator.index === index && dropIndicator.position === 'bottom'
                "
                class="drop-line line-bottom"
              ></div>

              <div
                :key="songData.key"
                :class="[
                  'song-item',
                  { on: statusStore.playIndex === index },
                  { 'is-dragging': isDragging && draggedIndex === index },
                  { removing: removingKeys.includes(songData.key) },
                ]"
                v-debounce="
                  () => {
                    player.togglePlayIndex(index, true);
                    statusStore.playListShow = false;
                  }
                "
              >
                <!-- 拖拽手柄 -->
                <div
                  class="drag-handle"
                  @mousedown="handlePointerDown($event, index, songData.name || '未知曲目')"
                  @touchstart.passive="
                    handlePointerDown($event, index, songData.name || '未知曲目')
                  "
                  @click.stop
                >
                  <SvgIcon :size="20" name="Menu" />
                </div>

                <!-- 序号 -->
                <div class="index">
                  <n-text
                    v-if="statusStore.playIndex !== index"
                    :class="['num', { big: index + 1 > 9999 }]"
                    depth="3"
                  >
                    {{ index + 1 }}
                  </n-text>
                  <SvgIcon v-else :size="20" name="Music" />
                </div>
                <!-- 信息 -->
                <div class="data">
                  <n-text class="name text-hidden">{{ songData.name || "未知曲目" }}</n-text>
                  <div v-if="Array.isArray(songData?.artists)" class="artists">
                    <n-text v-for="ar in songData.artists" :key="ar.id" depth="3" class="ar">
                      {{ settingStore.hideBracketedContent ? removeBrackets(ar.name) : ar.name }}
                    </n-text>
                  </div>
                  <div v-else-if="songData.type === 'radio'" class="artists">
                    <n-text class="ar" depth="3"> 播客电台 </n-text>
                  </div>
                  <div v-else class="artists">
                    <n-text class="ar" depth="3">
                      {{
                        settingStore.hideBracketedContent
                          ? removeBrackets(songData?.artists)
                          : songData?.artists || "未知艺术家"
                      }}
                    </n-text>
                  </div>
                </div>
                <!-- 移除 -->
                <div class="remove" @click.stop="handleRemoveSong(songData)">
                  <SvgIcon :size="20" name="Delete" />
                </div>
              </div>
            </div>
          </template>
        </VirtualScroll>
        <n-empty
          v-else
          description="播放列表暂无歌曲，快去添加吧"
          class="tip"
          size="large"
          style="margin-top: 60px"
        />
      </Transition>
      <template #footer>
        <n-grid :cols="2" x-gap="16" class="playlist-menu">
          <n-gi>
            <n-button :focusable="false" size="large" strong secondary @click="cleanPlayList">
              <template #icon>
                <SvgIcon name="DeleteSweep" />
              </template>
              清空列表
            </n-button>
          </n-gi>
          <n-gi>
            <n-button
              :focusable="false"
              size="large"
              strong
              secondary
              @click="scrollToItem(statusStore.playIndex)"
            >
              <template #icon>
                <SvgIcon name="Location" />
              </template>
              当前播放
            </n-button>
          </n-gi>
        </n-grid>
      </template>

      <Teleport to="body">
        <Transition name="fade">
          <div
            v-if="isDragging && dragLabelData"
            class="drag-label"
            :class="{
              'full-player-drag-label': statusStore.showFullPlayer,
            }"
            :style="{
              top: `${dragLabelPosition.top}px`,
              left: `${dragLabelPosition.left}px`,
            }"
          >
            <n-text class="drag-label-name">{{ dragLabelData.name || "未知曲目" }}</n-text>
          </div>
        </Transition>
      </Teleport>
    </n-drawer-content>
  </n-drawer>
</template>

<script setup lang="ts">
import VirtualScroll from "@/components/UI/VirtualScroll.vue";
import { usePlayerController } from "@/core/player/PlayerController";
import { useDataStore, useSettingStore, useStatusStore, useMusicStore } from "@/stores";
import { removeBrackets } from "@/utils/format";
import { useDragSort } from "@/composables/List/useDragSort";
import { UI_TUNING } from "@/types/shared/ui";
import { isElectron } from "@/utils/env";

const dataStore = useDataStore();
const statusStore = useStatusStore();
const settingStore = useSettingStore();
const musicStore = useMusicStore();
const player = usePlayerController();
const SONG_ITEM_HEIGHT = Math.round(UI_TUNING.songRowHeight * UI_TUNING.queueRowHeightRatio);
const useBorderless = ref(false);
const queueListHeight = computed(() =>
  useBorderless.value && !statusStore.showFullPlayer
    ? "calc(100vh - 160px)"
    : "calc(100vh - 142px)",
);

const playListRef = ref<InstanceType<typeof VirtualScroll> | null>(null);
const removingKeys = ref<Array<string | number>>([]);
const removeTimers = new Map<string | number, number>();

onMounted(async () => {
  if (!isElectron) return;
  const windowConfig = await window.api.store.get("window");
  useBorderless.value = windowConfig?.useBorderless ?? true;
});

// 播放列表数据
const playListData = computed(() => {
  return dataStore.playList.map((item) => {
    return {
      ...item,
      key: item.id,
    };
  });
});

// 滚动至指定元素
const scrollToItem = (index: number) => {
  playListRef.value?.scrollToIndex(index);
};

// 每首歌只在首次显示队列时对齐一次，之后保留用户滚动位置
const currentQueueTrackKey = computed(
  () => `${statusStore.playIndex}:${musicStore.playSong?.id ?? ""}`,
);
let anchoredQueueTrackKey: string | null = null;

watch(currentQueueTrackKey, () => {
  anchoredQueueTrackKey = null;
});

watch([() => statusStore.playListShow, currentQueueTrackKey], async ([show, trackKey]) => {
  if (
    !show ||
    anchoredQueueTrackKey === trackKey ||
    !dataStore.playList.length ||
    statusStore.playIndex < 0 ||
    statusStore.playIndex >= dataStore.playList.length
  ) {
    return;
  }
  await nextTick();
  if (
    !statusStore.playListShow ||
    anchoredQueueTrackKey === trackKey ||
    currentQueueTrackKey.value !== trackKey
  ) {
    return;
  }
  scrollToItem(statusStore.playIndex);
  anchoredQueueTrackKey = trackKey;
});

// 清空播放列表
const cleanPlayList = () => {
  window.$dialog.warning({
    title: "清空播放列表",
    content: "确认清空全部播放列表吗？",
    positiveText: "确认",
    negativeText: "取消",
    onPositiveClick: () => {
      player.cleanPlayList();
      window.$message.success("播放列表已清空");
    },
  });
};

// 先播放行离场动画，再真正从播放队列移除
const handleRemoveSong = (songData: { key: string | number }) => {
  const key = songData.key;
  if (removingKeys.value.includes(key)) return;
  removingKeys.value = [...removingKeys.value, key];
  const timer = window.setTimeout(() => {
    const currentIndex = playListData.value.findIndex((item) => item.key === key);
    if (currentIndex >= 0) player.removeSongIndex(currentIndex);
    removingKeys.value = removingKeys.value.filter((item) => item !== key);
    removeTimers.delete(key);
  }, 200);
  removeTimers.set(key, timer);
};

const {
  isDragging,
  draggedIndex,
  dropIndicator,
  dragLabelData,
  dragLabelPosition,
  handlePointerDown,
} = useDragSort({
  virtualScrollRef: playListRef,
  itemCount: computed(() => dataStore.playList.length),
  onReorder: (from, to) => player.moveSong(from, to),
  paddingTop: 16,
  triggerMode: "handle",
});

onBeforeUnmount(() => {
  removeTimers.forEach((timer) => clearTimeout(timer));
  removeTimers.clear();
});
</script>

<style lang="scss" scoped>
.playlist-header {
  display: flex;
  flex-direction: column;
  .count {
    margin-top: 8px;
    font-size: calc(12px * var(--ui-scale));
  }
}
.playlist-list {
  height: 100%;
  padding: 16px;

  &.is-dragging-global {
    cursor: grabbing;

    * {
      cursor: grabbing;
    }

    .song-item {
      pointer-events: none;
    }
  }

  .song-node {
    position: relative;
    padding: 0;

    .drop-line {
      position: absolute;
      left: 0;
      right: 0;
      height: 2px;
      background-color: var(--primary-hex);
      border-radius: var(--ui-radius-indicator);
      z-index: 10;
      pointer-events: none;

      &.line-top {
        top: 0;
      }
      &.line-bottom {
        bottom: 0;
      }
    }
  }

  .song-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-direction: row;
    height: var(--ui-queue-row-height);
    min-height: var(--ui-queue-row-height);
    overflow: hidden;
    border-radius: var(--ui-radius-small);
    margin-bottom: 0;
    padding: 0 12px;
    border: 1px solid transparent;
    background-color: transparent;
    cursor: default;
    transition:
      transform 0.3s,
      border-color 0.3s,
      background-color 0.3s,
      opacity 0.2s;

    &.is-dragging {
      opacity: 0.3;
      transform: scale(0.95);
      border-color: transparent;
    }
    &.removing {
      pointer-events: none;
      animation: queue-item-out 0.2s ease forwards;
    }

    .drag-handle {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 100%;
      cursor: grab;
      color: rgba(var(--text-color), 0.3);
      transition: color 0.3s;
      margin-right: 4px;

      &:hover {
        color: var(--ui-hover-text);
      }
      &:active {
        cursor: grabbing;
      }
    }
    .index {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      min-width: 36px;
      margin-right: 8px;
      .num {
        &.big {
          font-size: calc(12px * var(--ui-scale));
        }
      }
    }
    .data {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      width: 100%;
      height: 100%;
      padding: 0;
      .artists {
        margin-top: var(--ui-queue-info-gap-adjust);
        display: -webkit-box;
        line-clamp: 1;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 1;
        overflow: hidden;
        word-break: break-all;
        .ar {
          font-size: calc(12px * var(--ui-scale));
          display: inline-flex;
          &::after {
            content: "/";
            margin: 0 4px;
          }
          &:last-child {
            &::after {
              display: none;
            }
          }
        }
      }
    }
    .remove {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 8px;
      border-radius: var(--ui-radius-small);
      transition: background-color 0.3s;
      cursor: default;
      .n-icon {
        color: var(--ui-text-normal);
      }
      &:hover {
        background-color: var(--ui-hover-remove);
      }
    }
    &.on {
      border-color: transparent;
      background-color: var(--ui-hover-playing-card);
    }
    &:not(.on):hover {
      background-color: var(--ui-hover-card);
    }
  }
}

@keyframes queue-item-out {
  0% {
    opacity: 1;
    transform: translateX(0);
  }
  100% {
    opacity: 0;
    transform: translateX(20px);
  }
}
.playlist-menu {
  height: 40px;
  .n-button {
    width: 100%;
    border-radius: var(--ui-radius-small);
  }
}

.drag-label {
  position: fixed;
  z-index: 9999;
  padding: 8px 16px;
  border-radius: var(--ui-radius-round);
  background-color: rgba(var(--primary), 0.15);
  backdrop-filter: blur(8px);
  pointer-events: none;
  transform: translate(12px, 12px);

  max-width: 260px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: calc(14px * var(--ui-scale));
  font-weight: 500;
  color: rgba(var(--text-color), 0.3);

  &.full-player-drag-label {
    background-color: rgba(255, 255, 255, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

<style lang="scss">
#main-playlist {
  --n-border-radius: 0px;
  border-radius: 0 !important;
  &.slide-in-from-right-transition-enter-active {
    transition: transform 0.3s cubic-bezier(0.5, 0.5, 0.2, 1) !important;
  }
  &.slide-in-from-right-transition-leave-active {
    transition: transform 0.3s cubic-bezier(0.5, 0.5, 0.2, 1) !important;
  }
  .n-drawer-header {
    height: 70px;
    padding-top: 25px;
  }
  .n-scrollbar-content {
    padding: 0;
    height: 100%;
  }
  .custom-virtual-list {
    .n-scrollbar-content {
      height: auto;
      padding-right: var(--ui-scrollbar-gutter);
    }
  }
  .n-drawer-footer {
    position: relative;
    height: 72px;
    padding: 16px;
    border-top-color: transparent !important;
    &::before {
      position: absolute;
      top: -2px;
      right: 0;
      left: 0;
      height: 1px;
      content: "";
      pointer-events: none;
      border-top: var(--n-footer-border-top);
    }
  }
  &.full-player {
    --n-color: rgb(var(--main-cover-color));
    --n-close-icon-color: rgba(var(--main-cover-color), 0.58);
    background-color: rgba(0, 0, 0, var(--ui-full-queue-bg-opacity)) !important;
    backdrop-filter: blur(24px);
    -webkit-backdrop-filter: blur(24px);
    box-shadow: none;
    .n-drawer-header,
    .n-drawer-footer {
      border: none;
    }
    .n-drawer-footer::before {
      display: none;
    }
    a,
    span,
    .n-icon {
      color: rgb(var(--main-cover-color));
    }
    .n-button {
      --n-color: rgba(var(--main-cover-color), 0.08);
      --n-color-hover: rgba(var(--main-cover-color), 0.12);
      --n-color-pressed: var(--n-color);
      --n-color-focus: var(--n-color-hover);
    }
    .playlist-list {
      .song-node {
        .drop-line {
          background-color: rgb(var(--main-cover-color));
          &::before {
            background-color: rgb(var(--main-cover-color));
          }
        }
      }
      .song-item {
        &.on {
          background-color: var(--ui-hover-cover-playing);
        }
        .num {
          color: rgba(var(--main-cover-color), 0.52);
        }
      }
    }
  }
}

.n-drawer-container:has(#main-playlist) > .n-drawer-mask {
  backdrop-filter: none !important;
}
</style>
