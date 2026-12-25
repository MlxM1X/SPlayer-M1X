import request from "@/utils/request";
import { isElectron } from "@/utils/env";

// 获取仓库更新日志
export const updateLog = () => {
  if (isElectron) {
    return window.electron.ipcRenderer.invoke("get-update-logs");
  }
  return request({
    baseURL: "https://api.github.com",
    withCredentials: false,
    url: "/repos/MlxM1X/Splayer-M1X/releases",
    params: { noCookie: true },
  });
};
