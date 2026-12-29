<!-- 歌曲列表 - 虚拟列表 -->
<template>
  <Transition name="fade">
    <div
      v-if="!isEmpty(listData)"
      ref="songListRef"
      class="song-list"
      @dragover="handleNativeListDragOver"
      @dragleave="handleNativeListDragLeave"
      @drop="handleNativeListDrop"
    >
      <Transition name="fade">
        <div
          :key="listKey"
          :style="{
            height: height === 'auto' ? 'auto' : `${height || songListHeight}px`,
            transition: disableHeightTransition ? 'transform 0.3s, opacity 0.3s' : undefined,
          }"
          class="virtual-list-wrapper"
        >
          <!-- 悬浮顶栏 -->
          <div class="list-header song-card sticky-header">
            <n-text class="num">#</n-text>
            <n-popover
              v-if="!disabledSort"
              trigger="click"
              placement="bottom-start"
              :show-arrow="false"
              style="padding: 0"
            >
              <template #trigger>
                <div class="title has-sort">
                  <n-text>标题</n-text>
                  <n-text v-if="statusStore.listSortField !== 'default'" class="sort" depth="3">
                    {{ sortFieldOptions[statusStore.listSortField].name }}
                  </n-text>
                </div>
              </template>
              <div class="sort-menu">
                <div class="group">
                  <div class="label">排序字段</div>
                  <n-radio-group
                    v-model:value="statusStore.listSortField"
                    name="sortField"
                    @update:value="(val) => handleSortFieldChange(val)"
                  >
                    <n-flex :vertical="true" :size="0">
                      <n-radio v-for="(option, key) in sortFieldOptions" :key="key" :value="key">
                        {{ option.name }}
                      </n-radio>
                    </n-flex>
                  </n-radio-group>
                </div>
                <n-divider vertical style="height: auto; margin: 0 12px" />
                <div class="group">
                  <div class="label">排序方式</div>
                  <n-radio-group
                    v-model:value="statusStore.listSortOrder"
                    name="sortOrder"
                    @update:value="(val) => handleSortOrderChange(val)"
                  >
                    <n-flex :vertical="true" :size="0">
                      <n-radio v-for="(option, key) in sortOrderOptions" :key="key" :value="key">
                        {{ option.name }}
                      </n-radio>
                    </n-flex>
                  </n-radio-group>
                </div>
              </div>
            </n-popover>
            <n-text v-else class="title">标题</n-text>
            <n-text
              v-if="
                type !== 'radio' && !hiddenAlbum && !isSmallScreen && settingStore.showSongAlbum
              "
              class="album"
            >
              专辑
            </n-text>
            <n-text v-if="type !== 'radio' && settingStore.showSongOperations" class="actions">
              操作
            </n-text>
            <n-text v-if="type === 'radio' && !isSmallScreen" class="meta date">更新日期</n-text>
            <n-text v-if="type === 'radio' && !isSmallScreen" class="meta">播放量</n-text>
            <n-text v-if="!isSmallScreen && settingStore.showSongDuration" class="meta">
              时长
            </n-text>
            <n-text v-if="data?.[0].size && !hiddenSize && !isSmallScreen" class="meta size">
              大小
            </n-text>
          </div>
          <!-- 虚拟列表 -->
          <VirtualScroll
            ref="listRef"
            :item-height="SONG_ITEM_HEIGHT"
            :item-fixed="true"
            :items="virtualListItems"
            :height="`calc(100% - 40px)`"
            :padding-bottom="80"
            @scroll="onScroll"
          >
            <template #default="{ item, index }">
              <div v-if="item.type === 'song'" class="song-node">
                <!-- 拖拽放置指示线 -->
                <div
                  v-if="
                    isNativeDraggingList &&
                    draggable &&
                    dropIndicator.index === index &&
                    dropIndicator.position === 'top'
                  "
                  class="drop-line line-top"
                />
                <div
                  v-if="
                    isNativeDraggingList &&
                    draggable &&
                    dropIndicator.index === index &&
                    dropIndicator.position === 'bottom'
                  "
                  class="drop-line line-bottom"
                />
                <SongCard
                  :song="item.data"
                  :index="index"
                  :hiddenCover="hiddenCover || settingStore.hiddenCovers.list"
                  :hiddenAlbum="hiddenAlbum"
                  :hiddenSize="hiddenSize"
                  :dragListId="dragListId"
                  @click.stop="handleSongClick(item.data)"
                  @dblclick.stop="handleSongPlay(item.data)"
                  @contextmenu.stop="handleShowMenu($event, item.data, index)"
                  @show-menu="handleShowMenu($event, item.data, index)"
                />
              </div>
              <!-- 加载更多 -->
              <div v-else-if="item.type === 'footer'" class="load-more">
                <n-flex v-if="loadMore && loading">
                  <n-spin size="small" />
                  <n-text>{{ loadingText || "努力加载中" }}</n-text>
                </n-flex>
                <n-divider v-else dashed> 没有更多啦 ~ </n-divider>
              </div>
            </template>
          </VirtualScroll>
        </div>
      </Transition>
      <!-- 右键菜单 -->
      <SongListMenu
        ref="songListMenuRef"
        :hiddenCover="hiddenCover || settingStore.hiddenCovers.list"
        @removeSong="removeSong"
      />
      <MobileSongMenu ref="mobileSongMenuRef" @removeSong="removeSong" />
      <!-- 列表操作 -->
      <Teleport to="body">
        <Transition name="fade" mode="out-in">
          <div v-if="floatToolShow" class="list-menu">
            <n-float-button-group position="relative">
              <n-float-button :class="{ hidden: scrollTop <= 100 }" width="42" @click="scrollToTop">
                <SvgIcon :size="22" name="Up" />
              </n-float-button>
              <n-float-button v-if="hasPlaySong >= 0" width="42" @click="scrollToCurrentSong">
                <SvgIcon :size="22" name="Location" />
              </n-float-button>
            </n-float-button-group>
          </div>
        </Transition>
      </Teleport>
    </div>
    <!-- 列表加载 - 骨架屏 -->
    <div v-else-if="loading" class="song-list loading">
      <n-skeleton :repeat="10" text />
    </div>
    <!-- 空列表 -->
    <n-empty v-else description="列表光秃秃的，啥都没有哦" size="large" class="song-list empty" />
  </Transition>
</template>

<script setup lang="ts">
import { SongType, SortField, SortOrder } from "@/types/main";
import { useMusicStore, useStatusStore, useSettingStore } from "@/stores";
import { isEmpty } from "lodash-es";
import { sortFieldOptions, sortOrderOptions } from "@/utils/meta";
import { usePlayerController } from "@/core/player/PlayerController";
import { useMobile } from "@/composables/useMobile";
import {
  createPlaylistDragListId,
  endPlaylistDrag,
  playlistDragState,
} from "@/composables/usePlaylistDrag";
import { UI_TUNING } from "@/types/shared/ui";
import SongListMenu from "@/components/Menu/SongListMenu.vue";
import MobileSongMenu from "@/components/Menu/MobileSongMenu.vue";
import VirtualScroll from "@/components/UI/VirtualScroll.vue";

const props = withDefaults(
  defineProps<{
    /** 列表数据 */
    data: SongType[];
    /** 列表类型 */
    type?: "song" | "radio";
    /** 列表高度 */
    height?: number | "auto";
    /** 是否加载 */
    loading?: boolean;
    /** 加载更多 */
    loadMore?: boolean;
    /** 加载文本 */
    loadingText?: string;
    /** 隐藏专辑 */
    hiddenAlbum?: boolean;
    /** 隐藏封面 */
    hiddenCover?: boolean;
    /** 隐藏大小 */
    hiddenSize?: boolean;
    /** 隐藏滚动条 */
    hiddenScrollbar?: boolean;
    /** 禁用排序 */
    disabledSort?: boolean;
    /** 播放歌单 ID */
    playListId?: number;
    /** 是否为每日推荐 */
    isDailyRecommend?: boolean;
    /** 双击播放操作 */
    doubleClickAction?: "all" | "add";
    /** 列表版本 */
    listVersion?: string | number;
    /** 禁用高度过渡动画 */
    disableHeightTransition?: boolean;
    /** 是否可拖拽排序 */
    draggable?: boolean;
  }>(),
  {
    type: "song",
    loadingText: "努力加载中...",
    playListId: 0,
    isDailyRecommend: false,
    listVersion: 0,
  },
);

const emit = defineEmits<{
  // 触底
  reachBottom: [e: Event];
  // 滚动
  scroll: [e: Event];
  // 删除歌曲
  removeSong: [id: number[]];
  // 拖拽重排序
  reorder: [fromIndex: number, toIndex: number];
}>();

const SONG_ITEM_HEIGHT = UI_TUNING.songRowHeight;

const musicStore = useMusicStore();
const statusStore = useStatusStore();
const settingStore = useSettingStore();
const player = usePlayerController();
const { isSmallScreen } = useMobile();

// 列表元素
const listRef = ref<InstanceType<typeof VirtualScroll> | null>(null);
const songListRef = ref<HTMLElement | null>(null);

const dragListId = createPlaylistDragListId();
const dropIndicator = reactive({ index: -1, position: "none" as "none" | "top" | "bottom" });

const isNativeDraggingList = computed(
  () =>
    props.draggable && playlistDragState.active && playlistDragState.sourceListId === dragListId,
);

const clearDropIndicator = () => {
  dropIndicator.index = -1;
  dropIndicator.position = "none";
};

const getNativeDropGap = (clientY: number): number | null => {
  const virtualList = listRef.value;
  if (!virtualList) return null;
  const rect = virtualList.wrapperRef?.getBoundingClientRect();
  if (!rect) return null;
  const scrollTop = virtualList.getScrollTop() || 0;
  const offset = clientY - rect.top + scrollTop;
  const dropInfo = virtualList.getDropInfoByOffset(offset);
  const gap = dropInfo.index + (dropInfo.position === "bottom" ? 1 : 0);
  return Math.max(0, Math.min(gap, listData.value.length));
};

const handleNativeListDragOver = (event: DragEvent) => {
  if (!playlistDragState.active) return;
  event.preventDefault();
  event.stopPropagation();
  if (!isNativeDraggingList.value) {
    clearDropIndicator();
    return;
  }
  const gap = getNativeDropGap(event.clientY);
  const fromIndex = playlistDragState.sourceIndex;
  if (gap === null || fromIndex < 0 || gap === fromIndex || gap === fromIndex + 1) {
    clearDropIndicator();
    return;
  }
  if (gap >= listData.value.length) {
    dropIndicator.index = listData.value.length - 1;
    dropIndicator.position = "bottom";
  } else {
    dropIndicator.index = gap;
    dropIndicator.position = "top";
  }
};

const handleNativeListDragLeave = (event: DragEvent) => {
  const current = event.currentTarget as HTMLElement | null;
  if (current?.contains(event.relatedTarget as Node | null)) return;
  clearDropIndicator();
};

const handleNativeListDrop = (event: DragEvent) => {
  if (!playlistDragState.active) return;
  event.preventDefault();
  event.stopPropagation();
  if (!isNativeDraggingList.value) {
    clearDropIndicator();
    endPlaylistDrag();
    return;
  }
  const gap = getNativeDropGap(event.clientY);
  const fromIndex = playlistDragState.sourceIndex;
  clearDropIndicator();
  if (gap !== null && fromIndex >= 0 && gap !== fromIndex && gap !== fromIndex + 1) {
    const toIndex = gap > fromIndex ? gap - 1 : gap;
    emit("reorder", fromIndex, Math.max(0, Math.min(toIndex, listData.value.length - 1)));
  }
  endPlaylistDrag();
};

watch(
  () => playlistDragState.active,
  (active) => {
    if (!active) clearDropIndicator();
  },
);

// 处理移动端单击播放
const handleSongClick = (song: SongType) => {
  if (isSmallScreen.value) {
    handleSongPlay(song);
  }
};

// 处理歌曲播放
const handleSongPlay = (song: SongType) => {
  if (props.doubleClickAction === "add") {
    player.addNextSong(song, true);
  } else {
    player.updatePlayList(listData.value, song, props.playListId);
  }
};

// 列表状态
const scrollTop = ref<number>(0);
const scrollIndex = ref<number>(0);

// 悬浮工具
const floatToolShow = ref<boolean>(true);

// 右键菜单
const songListMenuRef = ref<InstanceType<typeof SongListMenu> | null>(null);
const mobileSongMenuRef = ref<InstanceType<typeof MobileSongMenu> | null>(null);

const handleShowMenu = (e: MouseEvent, song: SongType, index: number) => {
  if (isSmallScreen.value) {
    mobileSongMenuRef.value?.open(song, index, props.playListId, props.isDailyRecommend);
  } else {
    songListMenuRef.value?.openDropdown(
      e,
      listData.value,
      song,
      index,
      props.playListId,
      props.isDailyRecommend,
    );
  }
};

// 列表数据
const listData = computed<SongType[]>(() => {
  if (props.disabledSort) return props.data;
  // 若未启用排序或默认排序
  if (statusStore.listSortField === "default" || statusStore.listSortOrder === "default") {
    return props.data;
  }

  // 创建副本用于排序
  const data = [...props.data];
  const field = statusStore.listSortField;
  const order = statusStore.listSortOrder;
  const isAsc = order === "asc";

  // 使用 Intl.Collator 进行排序，支持数字敏感排序 (numeric: true)
  // 这解决了 1.mp3, 10.mp3, 2.mp3 的问题
  const collator = new Intl.Collator("zh-CN", { numeric: true });

  return data.sort((a, b) => {
    let result = 0;
    switch (field) {
      case "title":
        result = collator.compare(a.name || "", b.name || "");
        break;
      case "artist": {
        const artistA = Array.isArray(a.artists)
          ? a.artists[0]?.name || ""
          : (a.artists as string) || "";
        const artistB = Array.isArray(b.artists)
          ? b.artists[0]?.name || ""
          : (b.artists as string) || "";
        result = collator.compare(artistA, artistB);
        break;
      }
      case "album": {
        const albumA = typeof a.album === "string" ? a.album : a.album?.name || "";
        const albumB = typeof b.album === "string" ? b.album : b.album?.name || "";
        result = collator.compare(albumA, albumB);
        break;
      }
      case "trackNumber":
        // 增加对 undefined/null 的处理，视为 0
        result = (a.trackNumber || 0) - (b.trackNumber || 0);
        break;
      case "filename": {
        const fileNameA = a.path?.split(/[\\/]/).pop() || "";
        const fileNameB = b.path?.split(/[\\/]/).pop() || "";
        result = collator.compare(fileNameA, fileNameB);
        break;
      }
      case "duration":
        result = (a.duration || 0) - (b.duration || 0);
        break;
      case "size":
        result = (a.size || 0) - (b.size || 0);
        break;
      case "createTime":
        result = (a.createTime || 0) - (b.createTime || 0);
        break;
      case "updateTime":
        result = (a.updateTime || 0) - (b.updateTime || 0);
        break;
      default:
        break;
    }
    return isAsc ? result : -result;
  });
});

// 虚拟列表项类型
type VirtualListItem =
  | { type: "song"; data: SongType; key: number }
  | { type: "footer"; data: null; key: string };

// 虚拟列表数据（包含歌曲和 footer）
const virtualListItems = computed<VirtualListItem[]>(() => {
  const items: VirtualListItem[] = listData.value.map((song) => ({
    type: "song" as const,
    data: song,
    key: song.id,
  }));
  // 如果有加载更多，添加 footer
  if (props.loadMore !== undefined) {
    items.push({
      type: "footer" as const,
      data: null,
      key: "footer",
    });
  }
  return items;
});

// 虚拟列表 key
const listKey = computed(() => {
  // 每日推荐
  if (props.isDailyRecommend) {
    return `daily-${musicStore.dailySongsData.timestamp || 0}`;
  }
  // 使用 playListId 作为主要 key
  if (props.playListId) {
    return `playlist-${props.playListId}-${statusStore.listSortField}-${statusStore.listSortOrder}`;
  }
  // 对于本地音乐和没有特定ID的列表，使用数据的哈希值确保唯一性
  // 这样当数据内容变化时，key会改变，触发虚拟列表重新渲染
  // const dataHash = props.data?.map((song) => song.id).join("-") || "";
  // return `type-${props.type}-${dataHash}`;
  return `list-${props.listVersion}-${props.type}-${statusStore.listSortField}-${statusStore.listSortOrder}`;
});

// 列表是否具有播放歌曲
const hasPlaySong = computed(() => {
  return listData.value.findIndex((item) => item.id === musicStore.playSong.id);
});

// 列表元素高度
const { height: songListHeight, stop: stopCalcHeight } = useElementSize(songListRef);

// 列表滚动
const onScroll = (e: Event) => {
  emit("scroll", e);
  const target = e.target as HTMLElement;
  const top = target.scrollTop;
  scrollTop.value = top;
  scrollIndex.value = Math.floor(top / SONG_ITEM_HEIGHT);

  // 触底检测
  const scrollHeight = target.scrollHeight;
  const clientHeight = target.clientHeight;
  if (scrollHeight - top - clientHeight < 100 && !props.loading && props.loadMore) {
    emit("reachBottom", e);
  }
};

// 滚动到顶部
const scrollToTop = () => {
  listRef.value?.scrollToIndex(0);
};

// 滚动到当前播放歌曲
const scrollToCurrentSong = () => {
  if (hasPlaySong.value < 0) return;
  // 内部滚动
  listRef.value?.scrollToIndex(hasPlaySong.value);
  // 自动高度时回退
  nextTick(() => {
    const el = listRef.value?.contentRef?.querySelector<HTMLElement>(
      `[data-index="${hasPlaySong.value}"]`,
    );
    if (el) el.scrollIntoView({ block: "center" });
  });
};

// 更新列表播放顺序
const updatePlayListOrder = () => {
  // 更新列表
  if (musicStore.playPlaylistId === props.playListId) {
    player.updatePlayList(listData.value, musicStore.playSong, props.playListId, {
      showTip: false,
      play: false,
    });
  }
  // 滚动到当前播放歌曲或顶部
  nextTick(() => {
    if (hasPlaySong.value >= 0) {
      listRef.value?.scrollToIndex(hasPlaySong.value);
    } else {
      listRef.value?.scrollToIndex(0);
    }
  });
};

// 排序更改
const handleSortFieldChange = (val: SortField) => {
  // 单击已选择的字段 -> 切换升降序
  if (statusStore.listSortField === val && val !== "default") {
    statusStore.listSortOrder = statusStore.listSortOrder === "asc" ? "desc" : "asc";
  } else {
    statusStore.listSortField = val;
    // 如果切换到具体的字段且当前顺序是默认，自动切换到降序(对于时间相关)或升序(对于文本)
    if (statusStore.listSortOrder === "default") {
      if (val === "createTime" || val === "updateTime" || val === "duration") {
        statusStore.listSortOrder = "desc";
      } else {
        statusStore.listSortOrder = "asc";
      }
    }
  }
  updatePlayListOrder();
};

const handleSortOrderChange = (val: SortOrder) => {
  statusStore.listSortOrder = val;
  updatePlayListOrder();
};

// 删除指定索引
const removeSong = (id: number[]) => emit("removeSong", id);

// keep-alive 处理
onBeforeRouteLeave(() => {
  floatToolShow.value = false;
});

onActivated(() => {
  floatToolShow.value = true;
  if (props.height === "auto") stopCalcHeight();
  if (scrollIndex.value > 0) {
    nextTick(() => {
      listRef.value?.scrollToIndex(scrollIndex.value);
    });
  }
});

onBeforeUnmount(() => {
  stopCalcHeight();
  floatToolShow.value = false;
});
</script>

<style lang="scss" scoped>
.song-list {
  height: 100%;
  border-radius: var(--ui-radius-large) 0 0 var(--ui-radius-large);
  overflow: hidden;
  // 离场时脱离文档流，避免新旧内容同时存在时布局跳动
  &.fade-leave-active {
    position: absolute;
    left: 0;
    right: 0;
    pointer-events: none;
  }
  // 悬浮顶栏
  .list-header {
    width: 100%;
    height: 40px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    // margin-right: 4px;
    border: 1px solid transparent;
    // background-color: var(--background-hex);
    .n-text {
      opacity: 0.6;
    }
    .num {
      position: relative;
      display: flex;
      justify-content: center;
      align-items: center;
      width: 40px;
      min-width: 40px;
      font-weight: bold;
      margin-right: 12px;
    }
    .title {
      position: relative;
      flex: 1;
      display: flex;
      align-items: center;
      padding: 4px 20px 4px 0;
      cursor: default;
      .sort {
        margin-left: 6px;
        &::after {
          content: " )";
        }
        &::before {
          content: "( ";
        }
      }
      &.has-sort {
        &::after {
          content: "";
          position: absolute;
          opacity: 0;
          top: 0;
          left: -8px;
          width: 100%;
          height: 100%;
          border-radius: var(--ui-radius-small);
          background-color: rgba(var(--primary), 0.08);
          transition: opacity 0.3s;
        }
        &:hover {
          &::after {
            opacity: 1;
          }
        }
      }
    }
    .album {
      flex: 1;
      padding-right: 20px;
    }
    .actions {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
    }
    .meta {
      width: 50px;
      text-align: center;
      &.size {
        width: 60px;
      }
      &.date {
        width: 80px;
      }
    }
  }
  .virtual-list-wrapper {
    height: 100%;
    position: relative;
    transition:
      height 0.3s,
      transform 0.3s,
      opacity 0.3s;
    // 离场时脱离文档流，避免新旧列表同时存在时布局跳动
    &.fade-leave-active {
      position: absolute;
      left: 0;
      right: 0;
      pointer-events: none;
    }
    .sticky-header {
      position: sticky;
      top: 0;
      z-index: 10;
    }
    // 歌曲列表内容为右侧滚动条预留空间，避免滚动条压住歌曲卡片
    :deep(.custom-virtual-list .n-scrollbar-content) {
      padding-right: var(--ui-scrollbar-gutter);
    }
  }
  // 加载更多
  .load-more {
    display: flex;
    flex-direction: row;
    justify-content: center;
    margin: 20px 0 40px;
    .n-spin-body {
      --n-size: 20px;
    }
    .n-divider {
      margin: 0;
      font-size: calc(14px * var(--ui-scale));
      opacity: 0.6;
    }
  }
  // 加载
  &.loading {
    margin-top: 20px;
    :deep(.n-skeleton) {
      height: var(--ui-song-row-height);
      margin-bottom: 0;
      border-radius: var(--ui-radius-small);
    }
  }
  // 空列表
  &.empty {
    margin-top: 60px;
  }
}
.list-menu {
  position: fixed;
  right: 40px;
  bottom: 120px;
  z-index: 10;
  pointer-events: none;
  .n-float-button {
    height: 42px;
    border: 1px solid rgba(var(--primary), 0.28);
    pointer-events: auto;
    transition: opacity 0.3s;
    &.hidden {
      opacity: 0;
      pointer-events: none;
    }
  }
}

// 拖拽排序
.song-node {
  position: relative;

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

.sort-menu {
  display: flex;
  padding: 12px;
  .group {
    display: flex;
    flex-direction: column;
    .label {
      font-size: calc(12px * var(--ui-scale));
      opacity: 0.6;
      margin-bottom: 8px;
      padding-left: 4px;
    }
    .n-radio-group {
      width: 120px;
      .n-radio {
        --n-font-size: calc(13px * var(--ui-scale));
        // 去掉选项之间的 4px 纵向 gap，每项上下各 +2px 保持整列总高度
        padding: 6px 8px;
        border-radius: var(--ui-radius-small);
        transition: background-color var(--ui-hover-duration);
        &:hover {
          background-color: var(--ui-hover-card);
        }
      }
    }
  }
}
</style>
