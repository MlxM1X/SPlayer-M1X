use windows::{
    Win32::{
        Foundation::{HWND, RECT},
        UI::WindowsAndMessaging::{
            FindWindowExW, GW_CHILD, GW_HWNDNEXT, GetWindow, GetWindowRect, IsWindow,
            IsWindowVisible, MoveWindow, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOSIZE,
            SWP_NOZORDER, SetWindowPos,
        },
    },
    core::{PCWSTR, w},
};

use crate::{
    GAP,
    strategy::{
        AvailableSpace, ExtraLayoutInfo, LayoutParams, Rect, SystemType, TaskbarLayout,
        TaskbarStrategy,
    },
    utils::{find_taskbar_hwnd, read_system_uses_light_theme},
};

/// 同位置允许的像素误差，避免重复移动第三方窗口
const WIDGET_MOVE_TOLERANCE: i32 = 2;

#[derive(Debug, Clone, Copy)]
struct TaskbarWidget {
    hwnd: HWND,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[derive(Debug, Clone, Copy)]
struct DisplacedWidget {
    hwnd: HWND,
    x: i32,
    y: i32,
}

#[derive(Debug, PartialEq, Eq)]
struct AxisPlan {
    tasklist_size: i32,
    lyric_start: i32,
    widget_positions: Vec<i32>,
}

/// 计算一条轴上的分配：只压缩任务列表，给歌词和其他任务栏窗口依次留位
fn plan_axis(
    total: i32,
    offset: i32,
    tasklist_size: i32,
    lyric_size: i32,
    widget_sizes: &[i32],
) -> Option<AxisPlan> {
    let required = GAP + lyric_size + widget_sizes.iter().map(|size| GAP + size).sum::<i32>();
    let mut tasklist_size = tasklist_size;
    let mut tasklist_end = offset + tasklist_size;

    // 已有第三方窗口占用时，以任务列表当前宽度为基准继续让位，而不是回退它
    if total - tasklist_end < required {
        tasklist_size -= required - (total - tasklist_end);
        if tasklist_size < 0 {
            return None;
        }
        tasklist_end = offset + tasklist_size;
    }

    let lyric_start = tasklist_end + GAP;
    let mut cursor = lyric_start + lyric_size;
    let mut widget_positions = Vec::with_capacity(widget_sizes.len());
    for size in widget_sizes {
        cursor += GAP;
        widget_positions.push(cursor);
        cursor += size;
    }

    Some(AxisPlan {
        tasklist_size,
        lyric_start,
        widget_positions,
    })
}

#[allow(clippy::struct_field_names)]
pub struct LegacyStrategy {
    h_taskbar: HWND,
    h_rebar: HWND,
    h_tasklist: HWND,
    displaced_widgets: Vec<DisplacedWidget>,
}

impl LegacyStrategy {
    pub fn new() -> Self {
        Self {
            h_taskbar: HWND::default(),
            h_rebar: HWND::default(),
            h_tasklist: HWND::default(),
            displaced_widgets: Vec::new(),
        }
    }

    unsafe fn find_child_window(
        parent: HWND,
        class_name: PCWSTR,
        fallback: Option<PCWSTR>,
    ) -> HWND {
        let hwnd =
            unsafe { FindWindowExW(Some(parent), None, class_name, None).unwrap_or_default() };
        if hwnd.0.is_null()
            && let Some(fb) = fallback
        {
            return unsafe { FindWindowExW(Some(parent), None, fb, None).unwrap_or_default() };
        }
        hwnd
    }

    /// 收集 ReBar 中位于任务列表右侧（或下方）的其他任务栏窗口
    fn collect_taskbar_widgets(
        &self,
        rc_rebar: RECT,
        rc_tasklist: RECT,
        is_vertical: bool,
    ) -> Vec<TaskbarWidget> {
        let mut widgets = Vec::new();
        let mut child = unsafe { GetWindow(self.h_rebar, GW_CHILD).unwrap_or_default() };

        while !child.0.is_null() {
            let next = unsafe { GetWindow(child, GW_HWNDNEXT).unwrap_or_default() };
            let visible = unsafe { IsWindowVisible(child).as_bool() };

            if child != self.h_tasklist && visible {
                let mut rc = RECT::default();
                let _ = unsafe { GetWindowRect(child, &raw mut rc) };
                let width = rc.right - rc.left;
                let height = rc.bottom - rc.top;

                if width > 0 && height > 0 {
                    let x = rc.left - rc_rebar.left;
                    let y = rc.top - rc_rebar.top;
                    let tasklist_right = rc_tasklist.right - rc_rebar.left;
                    let tasklist_bottom = rc_tasklist.bottom - rc_rebar.top;
                    let after_tasklist = if is_vertical {
                        y + height > tasklist_bottom
                    } else {
                        x + width > tasklist_right
                    };

                    if after_tasklist {
                        widgets.push(TaskbarWidget {
                            hwnd: child,
                            x,
                            y,
                            width,
                            height,
                        });
                    }
                }
            }

            child = next;
        }

        // 保持第三方控件原本的先后顺序
        widgets.sort_by_key(|widget| if is_vertical { widget.y } else { widget.x });
        widgets
    }

    fn remember_widget(&mut self, widget: &TaskbarWidget) {
        if !self
            .displaced_widgets
            .iter()
            .any(|item| item.hwnd == widget.hwnd)
        {
            self.displaced_widgets.push(DisplacedWidget {
                hwnd: widget.hwnd,
                x: widget.x,
                y: widget.y,
            });
        }
    }

    fn empty_layout() -> TaskbarLayout {
        TaskbarLayout {
            space: AvailableSpace {
                left: Rect::default(),
                right: Rect::default(),
            },
            extra: ExtraLayoutInfo {
                system_type: SystemType::Win10,
                is_centered: false,
                is_light: read_system_uses_light_theme(),
            },
        }
    }
}

impl TaskbarStrategy for LegacyStrategy {
    fn init(&mut self) -> bool {
        if let Some(hwnd) = find_taskbar_hwnd() {
            self.h_taskbar = hwnd;
            debug!("找到 Shell_TrayWnd");
        } else {
            return false;
        }

        unsafe {
            self.h_rebar =
                Self::find_child_window(self.h_taskbar, w!("ReBarWindow32"), Some(w!("WorkerW")));

            if self.h_rebar.0.is_null() {
                error!("未能找到 ReBarWindow32");
                return false;
            }

            self.h_tasklist = Self::find_child_window(
                self.h_rebar,
                w!("MSTaskSwWClass"),
                Some(w!("MSTaskListWClass")),
            );

            if self.h_tasklist.0.is_null() {
                error!("未能找到 MSTaskSwWClass/MSTaskListWClass");
                return false;
            }
        }

        debug!("Win10 策略初始化成功");
        true
    }

    fn embed_window(&self, child_wnd: HWND) -> bool {
        super::embed_child_window(child_wnd, self.h_taskbar)
    }

    #[allow(clippy::too_many_lines)]
    fn update_layout(&mut self, params: LayoutParams) -> Option<TaskbarLayout> {
        if self.h_rebar.0.is_null() || self.h_tasklist.0.is_null() {
            return None;
        }

        unsafe {
            let mut rc_rebar = RECT::default();
            let _ = GetWindowRect(self.h_rebar, &raw mut rc_rebar);

            let mut rc_taskbar = RECT::default();
            let _ = GetWindowRect(self.h_taskbar, &raw mut rc_taskbar);

            let mut rc_tasklist = RECT::default();
            let _ = GetWindowRect(self.h_tasklist, &raw mut rc_tasklist);

            let rebar_w = rc_rebar.right - rc_rebar.left;
            let rebar_h = rc_rebar.bottom - rc_rebar.top;
            let is_vertical = rebar_h > rebar_w;
            let widgets = self.collect_taskbar_widgets(rc_rebar, rc_tasklist, is_vertical);

            if is_vertical {
                let offset_y = rc_tasklist.top - rc_rebar.top;
                let tasklist_height = rc_tasklist.bottom - rc_tasklist.top;
                let widget_heights: Vec<i32> = widgets.iter().map(|widget| widget.height).collect();
                let Some(plan) = plan_axis(
                    rebar_h,
                    offset_y,
                    tasklist_height,
                    params.lyric_width,
                    &widget_heights,
                ) else {
                    return Some(Self::empty_layout());
                };

                if plan.tasklist_size != tasklist_height {
                    let _ = MoveWindow(
                        self.h_tasklist,
                        0,
                        offset_y,
                        rebar_w,
                        plan.tasklist_size,
                        true,
                    );
                }

                for (widget, &cursor_y) in widgets.iter().zip(&plan.widget_positions) {
                    if (widget.y - cursor_y).abs() > WIDGET_MOVE_TOLERANCE {
                        self.remember_widget(widget);
                        let _ = SetWindowPos(
                            widget.hwnd,
                            None,
                            widget.x,
                            cursor_y,
                            0,
                            0,
                            SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
                        );
                    }
                }

                let lyric_space = Rect {
                    x: rc_rebar.left - rc_taskbar.left,
                    y: (rc_rebar.top - rc_taskbar.top) + plan.lyric_start,
                    width: rebar_w,
                    height: params.lyric_width,
                };

                Some(TaskbarLayout {
                    space: AvailableSpace {
                        left: Rect::default(),
                        right: lyric_space,
                    },
                    extra: ExtraLayoutInfo {
                        system_type: SystemType::Win10,
                        is_centered: false,
                        is_light: read_system_uses_light_theme(),
                    },
                })
            } else {
                let offset_x = rc_tasklist.left - rc_rebar.left;
                let tasklist_width = rc_tasklist.right - rc_tasklist.left;
                let widget_widths: Vec<i32> = widgets.iter().map(|widget| widget.width).collect();
                let Some(plan) = plan_axis(
                    rebar_w,
                    offset_x,
                    tasklist_width,
                    params.lyric_width,
                    &widget_widths,
                ) else {
                    return Some(Self::empty_layout());
                };

                if plan.tasklist_size != tasklist_width {
                    let _ = MoveWindow(
                        self.h_tasklist,
                        offset_x,
                        0,
                        plan.tasklist_size,
                        rebar_h,
                        true,
                    );
                }

                for (widget, &cursor_x) in widgets.iter().zip(&plan.widget_positions) {
                    if (widget.x - cursor_x).abs() > WIDGET_MOVE_TOLERANCE {
                        self.remember_widget(widget);
                        let _ = SetWindowPos(
                            widget.hwnd,
                            None,
                            cursor_x,
                            widget.y,
                            0,
                            0,
                            SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
                        );
                    }
                }

                trace!("Win10 布局计算完成");

                let lyric_space = Rect {
                    x: (rc_rebar.left - rc_taskbar.left) + plan.lyric_start,
                    y: rc_rebar.top - rc_taskbar.top,
                    width: params.lyric_width,
                    height: rebar_h,
                };

                Some(TaskbarLayout {
                    space: AvailableSpace {
                        left: Rect::default(),
                        right: lyric_space,
                    },
                    extra: ExtraLayoutInfo {
                        system_type: SystemType::Win10,
                        is_centered: false,
                        is_light: read_system_uses_light_theme(),
                    },
                })
            }
        }
    }

    fn restore(&mut self) {
        for widget in self.displaced_widgets.drain(..) {
            if unsafe { IsWindow(Some(widget.hwnd)).as_bool() } {
                let _ = unsafe {
                    SetWindowPos(
                        widget.hwnd,
                        None,
                        widget.x,
                        widget.y,
                        0,
                        0,
                        SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
                    )
                };
            }
        }

        if self.h_rebar.0.is_null() || self.h_tasklist.0.is_null() {
            return;
        }

        unsafe {
            let mut rc_rebar = RECT::default();
            let _ = GetWindowRect(self.h_rebar, &raw mut rc_rebar);

            let mut rc_tasklist = RECT::default();
            let _ = GetWindowRect(self.h_tasklist, &raw mut rc_tasklist);

            let rebar_w = rc_rebar.right - rc_rebar.left;
            let rebar_h = rc_rebar.bottom - rc_rebar.top;
            let is_vertical = rebar_h > rebar_w;

            if is_vertical {
                let offset_y = rc_tasklist.top - rc_rebar.top;
                let current_height = rc_tasklist.bottom - rc_tasklist.top;
                let original_height = rebar_h - offset_y;
                if current_height != original_height {
                    let _ = MoveWindow(
                        self.h_tasklist,
                        0,
                        offset_y,
                        rc_tasklist.right - rc_tasklist.left,
                        original_height,
                        true,
                    );
                }
            } else {
                let offset_x = rc_tasklist.left - rc_rebar.left;
                let current_width = rc_tasklist.right - rc_tasklist.left;
                let original_width = rebar_w - offset_x;
                if current_width != original_width {
                    let _ = MoveWindow(
                        self.h_tasklist,
                        offset_x,
                        0,
                        original_width,
                        rc_tasklist.bottom - rc_tasklist.top,
                        true,
                    );
                }
            }
        }
    }
}

impl Drop for LegacyStrategy {
    fn drop(&mut self) {
        self.restore();
    }
}

#[cfg(test)]
mod tests {
    use super::plan_axis;

    #[test]
    fn reserves_space_after_full_tasklist() {
        let plan = plan_axis(1400, 0, 1400, 400, &[]).unwrap();
        assert_eq!(plan.tasklist_size, 990);
        assert_eq!(plan.lyric_start, 1000);
        assert_eq!(plan.widget_positions, Vec::<i32>::new());
    }

    #[test]
    fn traffic_monitor_reserves_its_own_band_first() {
        let plan = plan_axis(1400, 0, 1240, 400, &[160]).unwrap();
        assert_eq!(plan.tasklist_size, 820);
        assert_eq!(plan.lyric_start, 830);
        assert_eq!(plan.widget_positions, vec![1240]);
    }

    #[test]
    fn repositions_widget_after_monitor_shrinks_tasklist() {
        let plan = plan_axis(1400, 0, 660, 400, &[160]).unwrap();
        assert_eq!(plan.tasklist_size, 660);
        assert_eq!(plan.lyric_start, 670);
        assert_eq!(plan.widget_positions, vec![1080]);
        // 再次计算保持不动，避免监听移动事件后抖动
        let again = plan_axis(1400, 0, 660, 400, &[160]).unwrap();
        assert_eq!(again, plan);
    }

    #[test]
    fn follows_tasklist_offset_and_keeps_widget_order() {
        let plan = plan_axis(1400, 40, 1360, 400, &[120, 80]).unwrap();
        assert_eq!(plan.tasklist_size, 730);
        assert_eq!(plan.lyric_start, 780);
        assert_eq!(plan.widget_positions, vec![1190, 1320]);
    }

    #[test]
    fn hides_when_even_collapsed_tasklist_cannot_free_space() {
        assert!(plan_axis(300, 0, 300, 400, &[]).is_none());
        assert!(plan_axis(1400, 0, 1400, 1600, &[]).is_none());
    }
}
