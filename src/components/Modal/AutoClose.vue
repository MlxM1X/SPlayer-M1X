<template>
  <n-flex :size="20" class="auto-close" align="center" vertical>
    <n-card class="open">
      <n-flex align="center" justify="space-between">
        <n-flex size="small" align="center">
          <SvgIcon name="TimeAuto" size="22" />
          <Transition name="fade" mode="out-in">
            <n-text v-if="!statusStore.autoClose.enable"> 未开启 </n-text>
            <n-text v-else strong>
              {{ convertSecondsToTime(statusStore.autoClose.remainTime) }}
            </n-text>
          </Transition>
        </n-flex>
        <n-switch :value="statusStore.autoClose.enable" @update:value="handleUpdate" />
      </n-flex>
    </n-card>
    <!-- 时间选择 -->
    <n-flex size="large" align="center" justify="center">
      <n-tag
        class="tag-button"
        v-for="(item, index) in [10, 20, 30, 45, 60, 90, 120]"
        :bordered="false"
        :key="index"
        type="primary"
        size="large"
        round
        @click="startAutoClose(item, item * 60)"
      >
        {{ item }}min
      </n-tag>
      <!-- 自定义 -->
      <n-popconfirm
        :negative-text="null"
        :positive-button-props="{
          strong: true,
          secondary: true,
          type: 'primary',
        }"
        :show-icon="false"
        @positive-click="startAutoClose(customTime, customTime * 60)"
      >
        <template #trigger>
          <n-tag :bordered="false" type="primary" size="large" round> 自定义时长 </n-tag>
        </template>
        <n-flex vertical>
          <n-text>自定义时长（分钟）</n-text>
          <n-input-number
            v-model:value="customTime"
            :min="1"
            :max="120"
            placeholder="请输入自定义时长"
          />
        </n-flex>
      </n-popconfirm>
    </n-flex>
    <!-- 是否播放完 -->
    <n-checkbox v-model:checked="statusStore.autoClose.waitSongEnd">
      等待整首歌曲播放完成再停止播放
    </n-checkbox>
  </n-flex>
</template>

<script setup lang="ts">
import { useStatusStore } from "@/stores";
import { convertSecondsToTime } from "@/utils/time";
import { usePlayerController } from "@/core/player/PlayerController";
import type { PopupToolAction } from "@/utils/popupToolActions";

const props = defineProps<{ actionHandler?: (action: PopupToolAction) => void }>();
const player = usePlayerController();
const statusStore = useStatusStore();

// 自定义时长
const customTime = ref(1);

// 启动自动关闭
const startAutoClose = (time: number, remainTime: number) => {
  if (props.actionHandler) {
    props.actionHandler({ type: "autoClose:start", time, remainTime });
  } else {
    player.startAutoCloseTimer(time, remainTime);
  }
};

// 是否开启
const handleUpdate = (value: boolean) => {
  if (value) {
    startAutoClose(statusStore.autoClose.time, statusStore.autoClose.remainTime);
  } else {
    if (props.actionHandler) {
      props.actionHandler({ type: "autoClose:stop" });
    } else {
      player.stopAutoCloseTimer();
    }
  }
};
</script>

<style scoped lang="scss">
.auto-close {
  width: 100%;
  .open {
    width: 100%;
    border-radius: var(--ui-radius-large);
    .n-text {
      font-size: calc(18px * var(--ui-scale));
    }
  }
}
</style>
