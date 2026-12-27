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
import { renderIcon, copyData, getClipboardData } from "@/utils/helper";
import { useStatusStore } from "@/stores";
import { useManualDropdown } from "@/composables/useManualDropdown";

const emit = defineEmits<{
  // 直接搜索
  toSearch: [value: string];
}>();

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
const openDropdown = async (e: MouseEvent) => {
  try {
    e.preventDefault();
    const x = e.clientX;
    const y = e.clientY;
    // 当前状态
    const ClipboardData = await getClipboardData();
    // 生成菜单
    open({
      x,
      y,
      prepare: () => {
        dropdownOptions.value = [
          {
            key: "copy",
            label: "复制搜索框内容",
            show: !!statusStore.searchInputValue,
            props: {
              onClick: () => copyData(statusStore.searchInputValue),
            },
            icon: renderIcon("Copy"),
          },
          {
            key: "paste",
            label: "粘贴至搜索框",
            show: !!ClipboardData,
            props: {
              onClick: () => (statusStore.searchInputValue += ClipboardData),
            },
            icon: renderIcon("Paste"),
          },
          {
            key: "paste-search",
            label: "粘贴并搜索",
            show: !!ClipboardData,
            props: {
              onClick: () => {
                statusStore.searchInputValue = ClipboardData as string;
                emit("toSearch", statusStore.searchInputValue);
              },
            },
            icon: renderIcon("Search"),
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
