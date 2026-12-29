<template>
  <div id="app-layout">
    <!-- 背景图 -->
    <div
      v-if="
        (statusStore.themeBackgroundMode === 'image' ||
          statusStore.themeBackgroundMode === 'video') &&
        statusStore.backgroundImageUrl
      "
      class="background-container"
    >
      <div
        v-if="statusStore.themeBackgroundMode === 'image'"
        class="background-image"
        :style="{
          backgroundImage: `url(${statusStore.backgroundImageUrl})`,
          transform: `scale(${statusStore.backgroundConfig.scale})`,
          filter: `blur(${statusStore.backgroundConfig.blur}px)`,
        }"
      />
      <video
        v-else-if="statusStore.themeBackgroundMode === 'video'"
        class="background-image"
        :src="statusStore.backgroundImageUrl"
        autoplay
        loop
        muted
        :style="{
          objectFit: 'cover',
          transform: `scale(${statusStore.backgroundConfig.scale})`,
          filter: `blur(${statusStore.backgroundConfig.blur}px)`,
        }"
        @loadeddata="markMainWindowBackgroundReady"
        @error="markMainWindowBackgroundReady"
      />
      <div
        class="background-mask"
        :style="{
          backgroundColor: `rgba(0, 0, 0, ${statusStore.backgroundConfig.maskOpacity / 100})`,
        }"
      />
    </div>
    <!-- 主框架 -->
    <n-layout
      id="main"
      :class="{
        'show-player': musicStore.isHasPlayer && statusStore.showPlayBar,
        'show-full-player': statusStore.showFullPlayer,
      }"
      has-sider
    >
      <!-- 侧边栏 -->
      <n-layout-sider
        v-if="isDesktop"
        id="main-sider"
        :style="{
          height:
            musicStore.isHasPlayer && statusStore.showPlayBar
              ? 'calc(100vh - var(--ui-player-height))'
              : '100vh',
        }"
        :content-style="{
          overflow: 'hidden',
          height: '100%',
          padding: '0',
        }"
        :native-scrollbar="false"
        :collapsed="statusStore.menuCollapsed"
        :collapsed-width="scaled(64)"
        :width="scaled(240)"
        collapse-mode="width"
        show-trigger="bar"
        bordered
        @collapse="statusStore.menuCollapsed = true"
        @expand="statusStore.menuCollapsed = false"
      >
        <Sider />
      </n-layout-sider>
      <n-layout id="main-layout">
        <!-- 导航栏 -->
        <Nav id="main-header" />
        <n-layout
          ref="contentRef"
          id="main-content"
          :native-scrollbar="false"
          :style="{
            '--layout-height': contentHeight,
          }"
          :content-style="{
            display: 'grid',
            gridTemplateRows: '1fr',
            minHeight: '100%',
            padding: `0 ${scaled(isMobile ? 16 : 24)}px`,
          }"
          position="absolute"
          embedded
        >
          <!-- 路由页面 -->
          <RouterView v-slot="{ Component }">
            <Transition
              :name="`router-${settingStore.routeAnimation}`"
              mode="out-in"
              @enter="handleRouteEnter"
              @before-leave="captureZoomOrigin"
              @after-enter="resetZoomOrigin"
              @after-leave="handleRouteAfterLeave"
            >
              <KeepAlive v-if="settingStore.useKeepAlive" :max="20" :exclude="['layout']">
                <component :is="Component" class="router-view" />
              </KeepAlive>
              <component v-else :is="Component" class="router-view" />
            </Transition>
          </RouterView>
          <!-- 回顶 -->
          <n-back-top :right="scaled(40)" :bottom="scaled(120)">
            <SvgIcon :size="22" name="Up" />
          </n-back-top>
        </n-layout>
      </n-layout>
    </n-layout>
    <!-- 播放列表 -->
    <SongPlayList />
    <!-- 全局播放器 -->
    <MainPlayer />
    <!-- 全屏播放器 -->
    <PlayerProvider>
      <FullPlayer />
    </PlayerProvider>
  </div>
</template>

<script setup lang="ts">
import { captureZoomOrigin, resetZoomOrigin } from "@/composables/useZoomTransitionOrigin";
import { restoreMainRouteScroll } from "@/utils/routeScrollMemory";
import { useMusicStore, useStatusStore, useSettingStore, useDataStore } from "@/stores";
import { useBlobURLManager } from "@/core/resource/BlobURLManager";
import { isElectron } from "@/utils/env";
import { useMobile } from "@/composables/useMobile";
import { useInit } from "@/composables/useInit";
import { UI_TUNING } from "@/types/shared/ui";
import { markMainWindowBackgroundReady } from "@/utils/mainWindowBoot";

const scaled = (value: number) => Math.round(value * UI_TUNING.scale);

const musicStore = useMusicStore();
const statusStore = useStatusStore();
const settingStore = useSettingStore();
const dataStore = useDataStore();

const blobURLManager = useBlobURLManager();
const route = useRoute();

/** 新页进入时只设置缩放锚点，滚动恢复留到离场完全结束后的空白瞬间 */
const handleRouteEnter = (element: Element) => {
  captureZoomOrigin(element);
};

const handleRouteAfterLeave = (element: Element) => {
  resetZoomOrigin(element);
  restoreMainRouteScroll(route.fullPath);
};

const { isDesktop, isMobile } = useMobile();

// 主内容
const contentRef = ref<HTMLElement | null>(null);

// 主内容高度
const { height: contentHeight } = useElementSize(contentRef);

let backgroundLoadTask = 0;

// 等待图片预解码，确保背景首次出现时已可立即绘制
const preloadBackgroundImage = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
};

// 加载背景图，新资源就绪后再原子替换旧资源
const loadBackgroundImage = async (): Promise<boolean> => {
  if (!statusStore.isCustomBackground) return false;
  const task = ++backgroundLoadTask;
  try {
    const blob = await dataStore.getBackgroundImage();
    if (!blob || task !== backgroundLoadTask || !statusStore.isCustomBackground) return false;
    const arrayBuffer = await blob.arrayBuffer();
    if (task !== backgroundLoadTask || !statusStore.isCustomBackground) return false;
    const url = blobURLManager.replaceBlobURL(arrayBuffer, blob.type, "background-image");
    if (!url || task !== backgroundLoadTask || !statusStore.isCustomBackground) return false;
    if (statusStore.themeBackgroundMode === "image") {
      await preloadBackgroundImage(url);
      if (task !== backgroundLoadTask || !statusStore.isCustomBackground) return false;
    }
    statusStore.backgroundImageUrl = url;
    return true;
  } catch (error) {
    console.warn("[Background] 加载背景失败:", error);
    return false;
  }
};

// 释放当前背景 Blob，避免切换图片后残留旧资源
const clearBackgroundImageUrl = () => {
  backgroundLoadTask += 1;
  if (!statusStore.backgroundImageUrl) return;
  blobURLManager.revokeBlobURL("background-image");
  statusStore.backgroundImageUrl = null;
};

// 主题配置变更后实时重载主窗口背景
const refreshBackgroundImage = async () => {
  if (!statusStore.isCustomBackground) {
    clearBackgroundImageUrl();
    return;
  }
  await loadBackgroundImage();
};

// 其他窗口通过持久化状态同步背景模式时立即加载
watch(
  () => statusStore.themeBackgroundMode,
  (mode) => {
    if (mode === "image" || mode === "video") {
      void refreshBackgroundImage();
    } else {
      clearBackgroundImageUrl();
    }
  },
);

const handleBackgroundImageChanged = () => {
  void refreshBackgroundImage();
};

watchEffect(() => {
  statusStore.mainContentHeight = contentHeight.value;
});

// 初始化
useInit();

onMounted(async () => {
  const loaded = await loadBackgroundImage();
  if (statusStore.themeBackgroundMode === "video" && loaded) {
    // 视频模式由 loadeddata/error 事件通知启动就绪
  } else {
    if (loaded && statusStore.themeBackgroundMode === "image") {
      await nextTick();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    markMainWindowBackgroundReady();
  }
  if (isElectron) {
    window.electron.ipcRenderer.on("background-image-changed", handleBackgroundImageChanged);
  }
  if (!isElectron) {
    window.addEventListener("beforeunload", (event) => {
      event.preventDefault();
      // 释放所有 blob URL
      blobURLManager.revokeAllBlobURLs();
      event.returnValue = "";
    });
  }
});

onBeforeUnmount(() => {
  if (isElectron) {
    window.electron.ipcRenderer.removeListener(
      "background-image-changed",
      handleBackgroundImageChanged,
    );
  }
});
</script>

<style lang="scss" scoped>
#app-layout {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
}

.background-container {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  .background-image {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    transform-origin: center center;
  }
  .background-mask {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
  }
}

#main {
  flex: 1;
  height: 100%;
  transition:
    transform 0.3s var(--n-bezier),
    opacity 0.3s var(--n-bezier);
  #main-layout {
    // background-color: rgba(var(--background), 0.58);
    background-color: rgba(var(--background));
  }
  #main-content {
    top: var(--ui-nav-height);
    background-color: transparent;
    transition: bottom 0.3s;
    .router-view {
      position: relative;
      height: 100%;
      &.n-result {
        display: flex;
        flex-direction: column;
        justify-content: center;
      }
    }
  }
  &.show-player {
    #main-content {
      bottom: var(--ui-player-height);
    }
  }
  &.show-full-player {
    opacity: 0;
    transform: scale(0.9);
    #main-header {
      -webkit-app-region: no-drag;
    }
  }
}
</style>
