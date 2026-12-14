# Floe 的 C 核心与 GNOME Shell 扩展

## 设计

GNOME Shell 提供 Wayland 窗口对象及顶栏接口。Floe 用 JavaScript 扩展接入 Shell，由 C11 核心处理自动置顶规则和恢复记录。

| 路径 | 职责 |
| --- | --- |
| `src/window-pins/policy.c` | 规则匹配和置顶记录，供扩展通过 GObject Introspection 调用 |
| `src/main.c`、`src/window-pins/client.c` | C 版 `pins` 命令，通过会话 D-Bus 控制扩展 |
| `window-pins@local/extension.js`、`pinManager.js` | 加载核心，监听窗口事件并调用 Mutter 置顶 |
| `window-pins@local/picker.js`、`indicator.js` | 点选模式和顶栏菜单 |
| `window-pins@local/settings-app.js`、`settingsPage.js`、`pinnedWindows.js` | GTK / libadwaita 的设置和置顶窗口 |
| `window-pins@local/schemas/` | GSettings 的键和默认值 |
| `scripts/floe.sh`、`cmake/Packaging.cmake` | 应用启动器和 Debian 打包 |

升级沿用同一扩展标识、GSettings 架构和 D-Bus 接口。扩展和 C 共享库都由 GNOME Shell 加载，更新代码后需要重新登录。

纯 C 规则测试可在无图形会话的环境中运行。运行命令见[构建与测试](../../README.md#开发)。
