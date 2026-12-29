import { reactive } from "vue";
import type { SongType } from "@/types/main";

/** 原生拖放共享状态：由 SongCard 写入，侧栏歌单读取并决定是否接受 */
export const playlistDragState = reactive<{
  active: boolean;
  isLocal: boolean;
  song: SongType | null;
  hoveredKey: string | null;
  sourceListId: number | null;
  sourceIndex: number;
}>({
  active: false,
  isLocal: false,
  song: null,
  hoveredKey: null,
  sourceListId: null,
  sourceIndex: -1,
});

let dragPreview: HTMLElement | null = null;
let dragWatchdog: number | null = null;
let nextListId = 0;

export const createPlaylistDragListId = (): number => ++nextListId;

const clearDragPreview = (): void => {
  dragPreview?.remove();
  dragPreview = null;
};

const clearWatchdog = (): void => {
  if (dragWatchdog !== null) window.clearTimeout(dragWatchdog);
  dragWatchdog = null;
};

/** dragover 会持续触发；长时间没有任何拖放事件则清理残留状态 */
const refreshDragWatchdog = (): void => {
  clearWatchdog();
  if (!playlistDragState.active) return;
  dragWatchdog = window.setTimeout(() => {
    if (playlistDragState.active) endPlaylistDrag();
  }, 1500);
};

export const endPlaylistDrag = (): void => {
  clearWatchdog();
  clearDragPreview();
  playlistDragState.active = false;
  playlistDragState.isLocal = false;
  playlistDragState.song = null;
  playlistDragState.hoveredKey = null;
  playlistDragState.sourceListId = null;
  playlistDragState.sourceIndex = -1;
};

if (typeof window !== "undefined") {
  window.addEventListener("dragend", endPlaylistDrag, true);
  window.addEventListener(
    "drop",
    (event) => {
      if (!playlistDragState.active) return;
      // 全窗口接受拖放只用于保持原生复制光标，具体动作仍由有效目标自行处理
      event.preventDefault();
      window.setTimeout(endPlaylistDrag, 0);
    },
    true,
  );
  window.addEventListener("mouseup", () => window.setTimeout(endPlaylistDrag, 0), true);
  window.addEventListener("dragover", refreshDragWatchdog, true);
  // 拖拽期间整个窗口都接受投放，去掉区域切换时的不可用光标闪烁；具体动作仍由业务 handler 判定
  window.addEventListener(
    "dragover",
    (event: DragEvent) => {
      if (!playlistDragState.active) return;
      event.preventDefault();
      const target = event.target as Element | null;
      // 离开侧栏歌单区域立即清掉绿色/加号悬停，避免拖回列表后仍残留
      if (!target?.closest(".sider-all")) playlistDragState.hoveredKey = null;
    },
    true,
  );
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && playlistDragState.active) endPlaylistDrag();
  });
}

export const startPlaylistDrag = (
  event: DragEvent,
  song: SongType,
  sourceListId: number | null = null,
  sourceIndex = -1,
): void => {
  const target = event.target as HTMLElement | null;
  if (target?.closest("button, .status, .play, .like, .more, .delete-btn, .n-base-close")) {
    event.preventDefault();
    return;
  }
  if (!event.dataTransfer) return;
  endPlaylistDrag();
  const isLocal = Boolean(song.path);
  playlistDragState.active = true;
  playlistDragState.isLocal = isLocal;
  playlistDragState.song = song;
  playlistDragState.sourceListId = sourceListId;
  playlistDragState.sourceIndex = sourceIndex;
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("text/plain", song.name || "未知曲目");
  event.dataTransfer.setData(
    "application/x-splayer-song",
    JSON.stringify({ id: song.id, isLocal }),
  );
  // 开始拖动另一首歌时关闭仍打开的右键菜单
  window.dispatchEvent(new CustomEvent("splayer:close-song-menus"));

  const preview = document.createElement("div");
  preview.className = "playlist-drag-preview";
  const sourceCover = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLImageElement>(
    ".s-image img.cover",
  );
  const cover = document.createElement("img");
  cover.className = "playlist-drag-preview-cover";
  cover.src =
    sourceCover?.currentSrc ||
    sourceCover?.src ||
    song.coverSize?.s ||
    song.cover ||
    "/images/album.jpg?asset";
  cover.alt = "";
  cover.draggable = false;
  const name = document.createElement("div");
  name.className = "playlist-drag-preview-name";
  name.textContent = song.name || "未知曲目";
  preview.append(cover, name);
  document.body.appendChild(preview);
  dragPreview = preview;
  // 封面位于鼠标右侧 30px，垂直方向以封面中心对齐
  event.dataTransfer.setDragImage(preview, -30, 28);
  refreshDragWatchdog();
};

export const canDropToOnlinePlaylist = (): boolean => {
  const id = Number(playlistDragState.song?.id);
  return playlistDragState.active && !playlistDragState.isLocal && Number.isFinite(id) && id !== 0;
};

export const canDropToLocalPlaylist = (): boolean =>
  playlistDragState.active && playlistDragState.isLocal;
