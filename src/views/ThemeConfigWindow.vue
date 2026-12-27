<template>
  <div class="theme-config-window">
    <div class="theme-config-content">
      <ThemeConfig />
    </div>
  </div>
</template>

<script setup lang="ts">
import ThemeConfig from "@/components/Modal/ThemeConfig.vue";
</script>

<style lang="scss">
.theme-config-window {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;

  .theme-config-content {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 0;
    padding: 20px 30px 24px;
    overflow: hidden;

    > .n-scrollbar {
      width: 100%;
      height: 100%;
      max-height: none !important;
    }

    .config-section {
      gap: 6px !important;
    }
  }
}
</style>
