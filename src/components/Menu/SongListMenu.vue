<template>
  <n-dropdown
    :x="dropdownX"
    :y="dropdownY"
    :show="dropdownShow"
    :options="dropdownOptions"
    class="song-list-menu"
    placement="bottom-start"
    trigger="manual"
    size="large"
    @select="dropdownShow = false"
    @clickoutside="dropdownShow = false"
    @before-leave="handleDropdownBeforeLeave"
    @after-leave="handleDropdownAfterLeave"
  />
</template>

<script setup lang="ts">
import type { SongType } from "@/types/main";
import { NFlex, NText, type DropdownOption } from "naive-ui";
import { getPlayerInfoObj } from "@/utils/format";
import { useSongMenu } from "@/composables/useSongMenu";
import { useManualDropdown } from "@/composables/useManualDropdown";

const props = defineProps<{ hiddenCover?: boolean }>();
const emit = defineEmits<{ removeSong: [index: number[]] }>();

const { getMenuOptions } = useSongMenu();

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
const openDropdown = (
  e: MouseEvent,
  _data: SongType[],
  song: SongType,
  index: number,
  playListId?: number,
  isDailyRecommend: boolean = false,
) => {
  try {
    e.preventDefault();
    // 当前歌曲信息
    const songData = getPlayerInfoObj(song);
    const sourceCover = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLImageElement>(
      ".s-image img.cover",
    );
    const coverSrc =
      sourceCover?.currentSrc ||
      sourceCover?.src ||
      song.coverSize?.s ||
      song.cover ||
      "/images/song.jpg?asset";
    // 生成基础菜单选项
    const baseOptions = getMenuOptions(
      song,
      index,
      playListId || 0,
      isDailyRecommend,
      (event, args) => emit(event, args),
    );
    // 头部信息
    const headerOption: DropdownOption = {
      key: "data",
      type: "render",
      render: () =>
        h(
          NFlex,
          {
            align: "center",
            wrap: false,
            class: "song-list-card",
            justify: props.hiddenCover ? "center" : undefined,
          },
          {
            default: () => {
              const list = [
                h(
                  NFlex,
                  {
                    vertical: true,
                    size: 0,
                    align: props.hiddenCover ? "center" : undefined,
                  },
                  {
                    default: () => [
                      h(
                        NText,
                        { class: "text-hidden", depth: 1 },
                        { default: () => songData?.name },
                      ),
                      h(
                        NText,
                        { depth: 3, class: "text-hidden", style: { fontSize: "12px" } },
                        { default: () => songData?.artist },
                      ),
                    ],
                  },
                ),
              ];
              if (!props.hiddenCover) {
                list.unshift(
                  h("img", {
                    src: coverSrc,
                    class: "song-list-card-cover",
                    alt: "",
                    draggable: false,
                  }),
                );
              }
              return list;
            },
          },
        ),
    };
    open({
      x: e.clientX,
      y: e.clientY,
      prepare: () => {
        dropdownOptions.value = [
          headerOption,
          { key: "header-line", type: "divider" },
          ...baseOptions,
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

<style lang="scss">
.delete-mata {
  display: flex;
}
.song-list-card {
  width: 100%;
  max-width: 180px;
  padding: 4px 10px;
  .song-list-card-cover {
    display: block;
    object-fit: cover;
    border-radius: var(--ui-radius-small);
    overflow: hidden;
    width: 40px;
    height: 40px;
    min-width: 40px;
  }
}
</style>
