<!-- 通用列表详情 -->
<template>
  <div class="list-detail small">
    <Transition name="fade">
      <div v-if="detailData" class="detail">
        <div class="cover" v-if="!settingStore.hiddenCovers.list" data-hand-cursor>
          <n-image
            :src="detailData.coverSize?.m || detailData.cover"
            :previewed-img-props="{ style: { borderRadius: '8px' } }"
            :preview-src="detailData.cover"
            :renderToolbar="renderToolbar"
            show-toolbar-tooltip
            class="cover-img"
            @load="coverLoaded"
          >
            <template #placeholder>
              <div class="cover-loading">
                <img src="/images/album.jpg?asset" class="loading-img" alt="loading-img" />
              </div>
            </template>
          </n-image>
          <!-- 封面背板 -->
          <n-image
            class="cover-shadow"
            preview-disabled
            :src="detailData.coverSize?.m || detailData.cover"
          />
          <!-- 遮罩 -->
          <div v-if="config.showCoverMask" class="cover-mask" />
          <!-- 播放量 -->
          <div v-if="config.showPlayCount && detailData.playCount" class="play-count">
            <SvgIcon name="Play" />
            <span class="num">{{ formatNumber(detailData.playCount || 0) }}</span>
          </div>
        </div>
        <div class="data">
          <div class="heading">
            <n-h2 class="name text-hidden">
              <n-ellipsis
                v-if="config.titleType === 'ellipsis'"
                :line-clamp="1"
                :tooltip="{ placement: 'bottom' }"
              >
                {{ titleText }}
              </n-ellipsis>
              <template v-else>
                {{ titleText }}
                <!-- 隐私歌单 -->
                <n-popover v-if="detailData?.privacy === 10" :show-arrow="false" placement="right">
                  <template #trigger>
                    <SvgIcon :depth="3" name="EyeLock" size="22" />
                  </template>
                  <n-text>隐私歌单</n-text>
                </n-popover>
              </template>
            </n-h2>
            <!-- 标题右侧信息 -->
            <div class="inline-meta">
              <!-- 艺术家/创建者 -->
              <div
                v-if="
                  (config.showArtist || config.showCreator) &&
                  settingStore.playlistPageElements.creator
                "
                class="item"
              >
                <SvgIcon name="Person" :depth="3" />
                <div
                  v-if="config.showArtist && Array.isArray(detailData.artists)"
                  class="artists text-hidden"
                >
                  <n-text
                    v-for="(ar, arIndex) in detailData.artists"
                    :key="arIndex"
                    class="ar"
                    data-hand-cursor
                    @click="openJumpArtist(detailData.artists, ar.id)"
                  >
                    {{
                      settingStore.hideBracketedContent
                        ? removeBrackets(ar.name)
                        : ar.name || "未知艺术家"
                    }}
                  </n-text>
                </div>
                <div
                  v-else-if="config.showArtist"
                  class="artists text-hidden"
                  data-hand-cursor
                  @click="openJumpArtist(detailData.artists || '')"
                >
                  <n-text class="ar">
                    {{
                      settingStore.hideBracketedContent
                        ? removeBrackets(
                            typeof detailData.artists === "string" ? detailData.artists : undefined,
                          )
                        : detailData.artists || "未知艺术家"
                    }}
                  </n-text>
                </div>
                <n-text v-else-if="config.showCreator">
                  {{ detailData.creator?.name || "未知用户名" }}
                </n-text>
              </div>
              <!-- 更新时间 -->
              <div
                v-if="detailData.updateTime && settingStore.playlistPageElements.time"
                class="item"
              >
                <SvgIcon name="Update" :depth="3" />
                <n-text>{{ formatTimestamp(detailData.updateTime) }}</n-text>
              </div>
              <!-- 创建时间 -->
              <div
                v-else-if="detailData.createTime && settingStore.playlistPageElements.time"
                class="item"
              >
                <SvgIcon name="Time" :depth="3" />
                <n-text>{{ formatTimestamp(detailData.createTime) }}</n-text>
              </div>
            </div>
          </div>
          <n-flex class="menu" justify="space-between">
            <n-flex class="left" align="flex-end">
              <!-- 播放按钮 -->
              <n-button
                :focusable="false"
                :disabled="loading"
                :loading="loading"
                type="primary"
                class="play-all-button"
                strong
                secondary
                round
                @click="handlePlayAll"
              >
                <template #icon>
                  <SvgIcon name="Play" />
                </template>
                {{ playButtonText }}
              </n-button>
              <!-- 自定义按钮插槽 -->
              <slot name="action-buttons" :detail-data="detailData" />
              <!-- 更多操作 -->
              <n-dropdown
                v-if="moreOptions?.length"
                :options="moreOptions"
                trigger="click"
                placement="bottom-start"
              >
                <n-button :focusable="false" class="more" circle strong secondary>
                  <template #icon>
                    <SvgIcon name="List" />
                  </template>
                </n-button>
              </n-dropdown>
            </n-flex>
            <n-flex class="right" :align="config.searchAlign || 'center'">
              <!-- 模糊搜索 -->
              <n-input
                v-if="showSearch && listData?.length"
                :value="searchValue"
                :input-props="{ autocomplete: 'off' }"
                class="search"
                placeholder="模糊搜索"
                clearable
                round
                @update:value="handleSearch"
              >
                <template #prefix>
                  <SvgIcon name="Search" />
                </template>
              </n-input>
              <!-- 查看评论 -->
              <n-tabs
                v-if="!hideCommentTab"
                v-model:value="currentTab"
                class="tabs"
                type="segment"
                @update:value="handleTabChange"
              >
                <n-tab name="songs">
                  歌曲
                  <n-text v-if="detailData?.count" class="count" depth="3">
                    {{ detailData?.count }}
                  </n-text>
                </n-tab>
                <n-tab name="comments">
                  评论
                  <n-text v-if="detailData?.commentCount" class="count" depth="3">
                    {{ formatCommentCount(detailData.commentCount) }}
                  </n-text>
                </n-tab>
              </n-tabs>
            </n-flex>
          </n-flex>
        </div>
      </div>
      <div v-else class="detail">
        <n-skeleton class="cover" />
        <div class="data">
          <n-skeleton :repeat="2" text />
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import type { CoverType, SongType } from "@/types/main";
import type { DropdownOption } from "naive-ui";
import { coverLoaded, formatNumber } from "@/utils/helper";
import { removeBrackets, formatCommentCount } from "@/utils/format";
import { renderToolbar } from "@/utils/meta";
import { formatTimestamp } from "@/utils/time";
import { openJumpArtist } from "@/utils/modal";
import { useSettingStore } from "@/stores";

interface ListDetailConfig {
  // 标题类型
  titleType?: "ellipsis" | "normal";
  // 显示项
  showCoverMask?: boolean;
  showPlayCount?: boolean;
  showArtist?: boolean;
  showCreator?: boolean;
  showCount?: boolean;
  // 搜索框对齐方式
  searchAlign?: "center" | "flex-end";
}

interface Props {
  detailData: CoverType | null;
  listData: SongType[];
  loading: boolean;
  listScrolling: boolean;
  searchValue: string;
  showSearch?: boolean;
  hideCommentTab?: boolean;
  config: ListDetailConfig;
  titleText?: string;
  playButtonText?: string;
  moreOptions?: DropdownOption[];
}

const props = withDefaults(defineProps<Props>(), {
  showSearch: true,
  hideCommentTab: false,
  titleText: "",
  playButtonText: "播放",
  moreOptions: () => [],
});

const emit = defineEmits<{
  "update:searchValue": [value: string];
  "play-all": [];
  "tab-change": [value: "songs" | "comments"];
}>();

const settingStore = useSettingStore();

// 当前 tab
const currentTab = ref<"songs" | "comments">("songs");

// 切换资源时重置 tab
watch(
  () => props.detailData?.id,
  () => {
    currentTab.value = "songs";
  },
);

// 标题文本
const titleText = computed(() => {
  if (props.titleText) return props.titleText;
  return props.detailData?.name || "未知";
});

// 处理播放全部
const handlePlayAll = () => {
  emit("play-all");
};

// 处理搜索
const handleSearch = (val: string) => {
  if ((!val || !val.trim()) && !props.searchValue) return;
  emit("update:searchValue", val);
};

// 处理 tab 切换
const handleTabChange = (value: "songs" | "comments") => {
  currentTab.value = value;
  emit("tab-change", value);
};
</script>

<style lang="scss" scoped>
.list-detail {
  display: flex;
  flex-direction: column;
  .detail {
    position: absolute;
    display: flex;
    height: calc(240px * var(--ui-scale));
    width: 100%;
    padding: 12px 0 24px 0;
    will-change: height, opacity;
    z-index: 1;
    transition:
      height 0.3s,
      opacity 0.3s;
    .cover {
      position: relative;
      display: flex;
      width: auto;
      height: 100%;
      aspect-ratio: 1/1;
      margin-right: 20px;
      border-radius: var(--ui-radius-large);
      transition:
        opacity 0.3s,
        margin 0.3s,
        transform 0.3s;
      :deep(img) {
        width: 100%;
        height: 100%;
        opacity: 0;
        transition: opacity 0.35s ease-in-out;
      }
      .cover-img {
        border-radius: var(--ui-radius-large);
        overflow: hidden;
        z-index: 1;
        transition:
          opacity 0.3s,
          filter 0.3s,
          transform 0.3s;
      }
      .cover-shadow {
        position: absolute;
        top: 6px;
        height: 100%;
        width: 100%;
        filter: blur(12px) opacity(0.6);
        transform: scale(0.92, 0.96);
        z-index: 0;
        background-size: cover;
        aspect-ratio: 1/1;
        :deep(img) {
          opacity: 1;
        }
      }
      .cover-mask {
        position: absolute;
        top: 0;
        left: 0;
        height: 30%;
        width: 100%;
        border-radius: var(--ui-radius-large);
        overflow: hidden;
        z-index: 1;
        background: linear-gradient(rgba(0, 0, 0, 0.3), rgba(0, 0, 0, 0));
        transition: opacity 0.3s;
      }
      .play-count {
        position: absolute;
        display: flex;
        align-items: center;
        top: 10px;
        right: 12px;
        color: #fff;
        font-weight: bold;
        z-index: 2;
        transition: opacity 0.3s;
        .n-icon {
          color: #fff;
          font-size: calc(16px * var(--ui-scale));
          margin-right: 4px;
        }
      }
      &:active {
        transform: scale(0.98);
      }
    }
    .data {
      position: relative;
      display: flex;
      flex-direction: column;
      flex: 1;
      padding-right: 60px;
      :deep(.n-skeleton) {
        margin-bottom: 12px;
        border-radius: var(--ui-radius-large);
        height: 32px;
      }
      .heading {
        display: flex;
        align-items: center;
        gap: 16px;
        min-width: 0;
      }
      .name {
        font-size: calc(30px * var(--ui-scale));
        font-weight: bold;
        margin-bottom: 12px;
        transition:
          font-size 0.3s var(--n-bezier),
          color 0.3s var(--n-bezier);
        .n-icon {
          cursor: default;
          transform: translateY(2px);
        }
      }
      .heading .name {
        flex: 0 1 auto;
        min-width: 0;
        margin-bottom: 0;
      }
      .inline-meta {
        display: flex;
        flex: none;
        align-items: center;
        gap: 12px;
        font-size: calc(13px * var(--ui-scale));
        color: var(--n-text-color-3);
        white-space: nowrap;
        :deep(.n-text) {
          color: inherit;
        }
        .item {
          display: flex;
          align-items: center;
          .n-icon {
            font-size: calc(20px * var(--ui-scale));
            margin-right: 4px;
          }
          .ar {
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
          .artists {
            max-width: 220px;
          }
        }
      }
      .menu {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100%;
        :deep(.n-button) {
          height: calc(40px * var(--ui-scale));
          transition: all 0.3s var(--n-bezier);
        }
        .more {
          width: calc(40px * var(--ui-scale));
        }
        .search {
          height: calc(40px * var(--ui-scale));
          width: calc(130px * var(--ui-scale));
          display: flex;
          align-items: center;
          border-radius: var(--ui-radius-round);
          transition: all 0.3s var(--n-bezier);
          &.n-input--focus {
            width: calc(200px * var(--ui-scale));
          }
        }
        .tabs {
          width: calc(200px * var(--ui-scale));
          --n-tab-border-radius: var(--ui-radius-round) !important;
          :deep(.n-tabs-rail) {
            outline: 1px solid var(--n-tab-color-segment);
          }
          .count {
            line-height: normal;
            font-size: calc(12px * var(--ui-scale));
            margin-left: 2px;
            transform: translateY(-4px);
          }
        }
      }
      @media (max-width: 1200px) {
        .right {
          display: none !important;
        }
      }
      @media (max-width: 768px) {
        .hidden {
          display: none !important;
        }
      }
    }
    @media (max-width: 768px) {
      height: calc(180px * var(--ui-scale));
      .cover {
        margin-right: 12px;
      }
      .data {
        padding-right: 20px;
        .name {
          font-size: calc(22px * var(--ui-scale));
          margin-bottom: 8px;
        }
        .menu {
          :deep(.n-button) {
            height: 34px;
            --n-font-size: calc(13px * var(--ui-scale));
            --n-padding: 0 14px;
            --n-icon-size: 16px;
          }
        }
      }
    }
  }
  &.small {
    .detail {
      height: calc(120px * var(--ui-scale));
      .cover {
        margin-right: 12px;
        .cover-mask,
        .play-count {
          opacity: 0;
        }
      }
      .data {
        .name {
          font-size: calc(22px * var(--ui-scale));
        }
        .menu {
          :deep(.n-button),
          .search,
          .tabs {
            height: calc(32px * var(--ui-scale));
            --n-font-size: calc(13px * var(--ui-scale));
            --n-padding: 0 14px;
            --n-icon-size: 16px;
            --n-tab-font-size: calc(13px * var(--ui-scale));
            --n-tab-padding: 2px 0;
          }
        }
      }
    }
  }
}
</style>
