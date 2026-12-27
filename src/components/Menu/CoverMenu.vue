<template>
  <n-dropdown
    :x="dropdownX"
    :y="dropdownY"
    :show="dropdownShow"
    :options="dropdownOptions"
    class="search-inp-menu"
    placement="bottom-start"
    trigger="manual"
    @select="dropdownShow = false"
    @clickoutside="dropdownShow = false"
    @before-leave="handleDropdownBeforeLeave"
    @after-leave="handleDropdownAfterLeave"
  >
  </n-dropdown>
</template>

<script setup lang="ts">
import type { DropdownOption } from "naive-ui";
import type { CoverType } from "@/types/main";
import { renderIcon, copyData, getShareUrl } from "@/utils/helper";
import { useMusicStore, useStatusStore } from "@/stores";
import { useManualDropdown } from "@/composables/useManualDropdown";

const emit = defineEmits<{
  // 直接搜索
  toPlay: [item: CoverType];
}>();

const router = useRouter();
const musicStore = useMusicStore();
const statusStore = useStatusStore();

// 右键菜单数据
const dropdownOptions = ref<DropdownOption[]>([]);
const {
  show: dropdownShow,
  x: dropdownX,
  y: dropdownY,
  open,
  beforeLeave: handleDropdownBeforeLeave,
  afterLeave: handleDropdownAfterLeave,
} = useManualDropdown();
// 开启右键菜单
const openDropdown = async (
  e: MouseEvent,
  item: CoverType,
  type: "playlist" | "album" | "video" | "radio",
) => {
  try {
    e.preventDefault();
    // 生成菜单
    open({
      x: e.clientX,
      y: e.clientY,
      prepare: () => {
        dropdownOptions.value = [
          {
            key: "open",
            label: "查看详情",
            props: {
              onClick: () =>
                router.push({
                  name: type,
                  query: { id: item.id },
                }),
            },
            icon: renderIcon("Eye"),
          },
          {
            key: "play",
            label: "播放",
            show: musicStore.playPlaylistId !== item.id || !statusStore.playStatus,
            props: {
              onClick: () => emit("toPlay", item),
            },
            icon: renderIcon("Play"),
          },
          {
            key: "pause",
            label: "暂停",
            show: musicStore.playPlaylistId === item.id && statusStore.playStatus,
            props: {
              onClick: () => emit("toPlay", item),
            },
            icon: renderIcon("Pause"),
          },
          {
            key: "line",
            type: "divider",
          },
          {
            key: "code-name",
            label: `复制${type === "playlist" ? "歌单" : type === "album" ? "专辑" : type === "video" ? "视频" : "电台"}名称`,
            props: {
              onClick: () => copyData(item.name),
            },
            icon: renderIcon("Copy", { size: 18 }),
          },
          {
            key: "code-id",
            label: `复制${type === "playlist" ? "歌单" : type === "album" ? "专辑" : type === "video" ? "视频" : "电台"} ID`,
            props: {
              onClick: () => copyData(item.id),
            },
            icon: renderIcon("Copy", { size: 18 }),
          },
          {
            key: "share",
            label: `分享${type === "playlist" ? "歌单" : type === "album" ? "专辑" : type === "video" ? "视频" : "电台"}链接`,
            show: item.id !== 0 && item.id?.toString().length < 16,
            props: {
              onClick: () => copyData(getShareUrl(type, item.id), "已复制分享链接到剪贴板"),
            },
            icon: renderIcon("Share", { size: 18 }),
          },
        ];
      },
    });
  } catch (error) {
    console.error("右键菜单出现异常：", error);
    window.$message.error("右键菜单出现异常");
  }
};

defineExpose({ openDropdown });
</script>
