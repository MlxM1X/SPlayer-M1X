<!-- 侧边栏 -->
<template>
  <div class="sider-all">
    <!-- Logo -->
    <div :class="['logo', { collapsed: statusStore.menuCollapsed }]" @click="router.push('/')">
      <Logo />
      <n-text>SPlayer</n-text>
    </div>
    <n-scrollbar
      :style="{
        maxHeight: `calc(100vh - ${Math.round((musicStore.isHasPlayer && statusStore.showPlayBar ? 150 : 70) * UI_TUNING.scale)}px)`,
      }"
    >
      <Menu />
    </n-scrollbar>
  </div>
</template>

<script setup lang="ts">
import { useStatusStore, useMusicStore } from "@/stores";
import { UI_TUNING } from "@/types/shared/ui";

const router = useRouter();
const musicStore = useMusicStore();
const statusStore = useStatusStore();
</script>

<style lang="scss" scoped>
.sider-all {
  display: flex;
  flex-direction: column;
  .logo {
    display: flex;
    align-items: center;
    justify-content: center;
    height: var(--ui-nav-height);
    padding: 0 1rem;
    transition: filter 0.3s;
    will-change: filter;
    cursor: default;
    .n-text {
      width: calc(90px * var(--ui-scale));
      font-size: calc(22px * var(--ui-scale));
      font-family: "logo";
      margin-left: 8px;
      margin-top: 2px;
      line-height: calc(40px * var(--ui-scale));
      overflow: hidden;
      transition:
        width 0.3s,
        opacity 0.3s,
        margin 0.3s;
    }
    &.collapsed {
      .n-text {
        width: 0;
        opacity: 0;
        margin-left: 0;
      }
    }
    &:hover {
      filter: brightness(1.4);
    }
  }
}
</style>
