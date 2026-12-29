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
  /** 大尺寸封面圆角（px） */
  radiusExtraLarge: 32,
  /** 细线指示器圆角（px） */
  radiusIndicator: 2,
  /** 胶囊、圆形按钮与搜索框的完全圆角 */
  radiusRound: 999,
  /** 可滚动列表为右侧滚动条预留的额外空隙（px） */
  scrollbarGutter: 10,
  /** 悬停淡出/滑条与封面悬停动画时长（秒） */
  hoverDuration: 0.15,
  /** 悬停进入立即响应，仅移出时淡出 */
  hoverEnterDuration: 0,
  /** 全屏播放器上滑/流动入场动画时长（秒） */
  fullPlayerEnterDuration: 0.5,
  /** 歌曲列表：行高、左侧封面尺寸（px）、标题与下一行的间距（px） */
  songRowHeight: 70,
  songCoverSize: 44,
  songInfoGap: 4,
  /** 播放队列行高比例（相对主歌曲列表），以及队列歌名/歌手间距的微调量（px） */
  queueRowHeightRatio: 2 / 3,
  queueInfoGapAdjust: -3,
  /** 播放队列抽屉宽度（普通模式与全屏模式共用） */
  playQueueWidth: 370,
  /** 右键/下拉菜单项高度比例（相对缩放后的默认高度） */
  contextMenuItemHeightRatio: 0.75,
  /** 右键菜单项在缩放后的高度上额外增加的像素 */
  contextMenuItemExtraHeight: 3,
  /** 播放进度条悬停时加宽量，以及圆圈同步放大量（px） */
  sliderHoverExpand: 4,
  sliderHandleHoverExpand: 4,
  /** 全屏播放队列背景黑色遮罩不透明度（原0.55降低10%） */
  fullQueueBackgroundOpacity: 0.495,
  /** 关闭按钮实际按钮区域缩放倍数（叉号大小不变，悬停底色随之变大） */
  closeButtonHitScale: 4 / 3,
  /** 顶栏搜索框与账户胶囊按钮共用的高度（px） */
  accountCapsuleHeight: 34,
  /** 阻塞窗口关闭后，主窗口模糊出场的淡出时长（秒） */
  blockedBlurExitDuration: 0.25,
  /** 独立设置窗口：以主窗口为基准的默认尺寸与最小尺寸（px；比例 0.75 即当前 75vh） */
  settingsWindow: {
    maxWidth: 1024,
    widthMargin: 40,
    defaultHeight: 590,
    minWidth: 520,
    minHeight: 590,
  },
  /** 设置窗口的背景预模糊缓存：低分辨率生成一次，之后直接显示缓存位图 */
  settingsBackgroundPreview: {
    maxSide: 480,
    blurPx: 16,
  },
} as const;
