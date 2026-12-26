//! 适用于 `SPlayer-M1X` 的工具原生模块
//!
//! 你可以在这里添加代码量不那么多的单个功能，如果代码量非常多，请新开一个原生模块
//!
//! 注意：若使用了针对特点平台的条件编译，必须在这里重新导出一个在全平台下可用的函数，
//! 即使它在其他平台是空操作以防止 JS 端在其他平台编译时找不到对应的函数声明

mod analysis;
mod download;
mod scanner;

pub use analysis::*;
pub use download::*;
use napi_derive::napi;
pub use scanner::scan_music_library;
#[cfg(target_os = "windows")]
use windows::{
  core::w,
  Win32::{
    Foundation::HWND,
    Graphics::Dwm::{
      DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
      DWMWA_TRANSITIONS_FORCEDISABLED, DWMWA_USE_IMMERSIVE_DARK_MODE,
    },
    UI::WindowsAndMessaging::RegisterWindowMessageW,
  },
};

#[napi]
pub fn get_taskbar_created_message_id() -> u32 {
    #[cfg(target_os = "windows")]
    {
        unsafe { RegisterWindowMessageW(w!("TaskbarCreated")) }
    }

    #[cfg(not(target_os = "windows"))]
    {
        0
    }
}

/// 强制设置原生标题栏明暗与标题文字颜色，浅色下文字为深色。
#[napi]
pub fn set_titlebar_theme(hwnd: napi::bindgen_prelude::Buffer, dark: bool) -> bool {
  #[cfg(target_os = "windows")]
  {
    let bytes = hwnd.as_ref();
    if bytes.len() < size_of::<usize>() {
      return false;
    }
    // Electron 返回的 Buffer 里存的是 HWND 指针值，不是指针本身
    let raw = usize::from_ne_bytes(bytes[..size_of::<usize>()].try_into().unwrap());
    let hwnd = HWND(raw as *mut _);
    let mode: i32 = if dark { 1 } else { 0 };
    unsafe {
      // 标题栏整体明暗
      let result = DwmSetWindowAttribute(
        hwnd,
        DWMWA_USE_IMMERSIVE_DARK_MODE,
        &mode as *const i32 as *const core::ffi::c_void,
        size_of::<i32>() as u32,
      );
      if result.is_err() {
        return false;
      }
      // 标题文字颜色：浅色用深灰、深色用白
      let text_color: u32 = if dark { 0x00ffffff } else { 0x00181818 };
      let _ = DwmSetWindowAttribute(
        hwnd,
        DWMWA_TEXT_COLOR,
        &text_color as *const u32 as *const core::ffi::c_void,
        size_of::<u32>() as u32,
      );
      // 标题栏背景与文字保持一致
      let caption_color: u32 = if dark { 0x00181818 } else { 0x00ffffff };
      let _ = DwmSetWindowAttribute(
        hwnd,
        DWMWA_CAPTION_COLOR,
        &caption_color as *const u32 as *const core::ffi::c_void,
        size_of::<u32>() as u32,
      );
    }
    true
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = hwnd;
    let _ = dark;
    false
  }
}

/// 禁用指定窗口的 DWM 过渡动画，用于 Splash 无动画显示
#[napi]
pub fn disable_window_transitions(hwnd: napi::bindgen_prelude::Buffer) -> bool {
  #[cfg(target_os = "windows")]
  {
    let bytes = hwnd.as_ref();
    if bytes.len() < size_of::<usize>() {
      return false;
    }
    let raw = usize::from_ne_bytes(bytes[..size_of::<usize>()].try_into().unwrap());
    let window = HWND(raw as *mut _);
    let disabled: i32 = 1;
    unsafe {
      DwmSetWindowAttribute(
        window,
        DWMWA_TRANSITIONS_FORCEDISABLED,
        &disabled as *const i32 as *const core::ffi::c_void,
        size_of::<i32>() as u32,
      )
      .is_ok()
    }
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = hwnd;
    false
  }
}
