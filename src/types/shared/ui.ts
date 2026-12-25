/**
 * 可手动微调的 UI 参数。
 * 修改后保存，开发模式会热更新；`pnpm build` 时会带入构建。
 * 这里只放视觉调节值，不放业务数据。
 */
export const UI_TUNING = {
  /** 全站控件密度（0.9 表示约缩小 10%；圆角不随它缩放） */
  scale: 0.9,
  /** 大/小控件的统一圆角（px；胶囊型按钮不受影响） */
  radiusLarge: 8,
  radiusSmall: 4,
  /** 有底色按钮的悬停背景；边框/纯图标按钮使用侧栏同款白色 9% */
  hoverFilled: "rgba(255, 255, 255, 0.16)",
  hoverGhost: "rgba(255, 255, 255, 0.09)",
  /** 歌曲卡片/队列行的悬停背景 */
  hoverCard: "rgba(255, 255, 255, 0.1)",
  /** 悬停淡出/滑条与封面悬停动画时长（秒） */
  hoverDuration: 0.15,
  /** 全屏播放器上滑/流动入场动画时长（秒） */
  fullPlayerEnterDuration: 0.5,
  /** 歌曲列表：行高、左侧封面尺寸（px）、标题与下一行的间距（px） */
  songRowHeight: 70,
  songCoverSize: 44,
  songInfoGap: 4,
  /** 播放队列行高比例（相对主歌曲列表），以及队列歌名/歌手间距的微调量（px） */
  queueRowHeightRatio: 2 / 3,
  queueInfoGapAdjust: -3,
  /** 右键/下拉菜单项高度比例（相对缩放后的默认高度） */
  contextMenuItemHeightRatio: 0.75,
  /** 正在播放歌曲卡片的背景不透明度（原 0.28 降低三分之一） */
  playingCardOpacity: 0.187,
  /** 独立设置窗口：以主窗口为基准的默认尺寸与最小尺寸（px；比例 0.75 即当前 75vh） */
  settingsWindow: {
    maxWidth: 1024,
    widthMargin: 40,
    heightRatio: 0.75,
    minWidth: 720,
    minHeight: 480,
  },
  /** 设置窗口的背景预模糊缓存：低分辨率生成一次，之后直接显示缓存位图 */
  settingsBackgroundPreview: {
    maxSide: 480,
    blurPx: 16,
  },
} as const;
