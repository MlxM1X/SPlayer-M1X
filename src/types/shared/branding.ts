/** 应用显示名称 */
export const APP_NAME = "SPlayer-M1X";

/** 应用唯一标识（与 electron-builder.config.ts 保持一致） */
export const APP_ID = "com.morr1x.splayer-m1x";

/** 本改版维护者 */
export const APP_AUTHOR = "Morr1X莫锂";

/** 上游原作者 */
export const ORIGINAL_AUTHOR = "imsyy";

/** 版权声明：保留原作者并注明修改者 */
export const COPYRIGHT_NOTICE = "Copyright © imsyy 2023; Modifications Copyright © 2026 Morr1X莫锂";

/** 本改版仓库 */
export const PROJECT_REPO_URL = "https://github.com/MlxM1X/Splayer-M1X";

/** 上游原项目 */
export const UPSTREAM_REPO_URL = "https://github.com/SPlayer-Dev/SPlayer";

/** 更新源：当前为私有仓库，运行时从环境变量读取 GH_TOKEN 或 GITHUB_TOKEN */
export const UPDATE_REPOSITORY = {
  owner: "MlxM1X",
  repo: "Splayer-M1X",
  private: true,
} as const;
