# Floe

[English](README.en.md)

把窗口固定在其他窗口上方。支持 **GNOME Shell 50 / Wayland**，可操作原生 Wayland 和 XWayland 窗口。

## 安装与卸载

从 GitHub Releases 下载与系统架构匹配的 `.deb`。在安装包所在目录执行：

```bash
sudo apt install ./floe_0.0.2_amd64.deb
```

更新时换成新版文件名。安装或更新后注销并重新登录，再从应用菜单打开 **Floe**。

运行 `sudo apt remove floe` 卸载。快捷键和规则会保留，如需删除，请在卸载前[清空设置](#清空设置)。

## 使用

| 操作 | 方法 |
| --- | --- |
| 点选窗口 | 按 `Super+Alt+P`，左键点窗口切换置顶。按 `Esc` 或右键退出点选 |
| 切换当前窗口置顶 | 按 `Super+Alt+O` |
| 查看已置顶窗口 | 顶栏菜单 → **置顶窗口**，可点选置顶、逐个取消或全部取消 |
| 更改快捷键、颜色、徽标和恢复选项 | 顶栏菜单 → **设置**，或运行 `pins settings` |
| 退出 Floe | 顶栏菜单 → **退出 Floe**，或运行 `pins quit` |

用 `pins --help` 查看全部命令。

在 **设置** 中开启 **记住置顶**，可在重新登录时恢复手动置顶。也可以为应用设置自动置顶规则：

```bash
pins windows
pins rules add 'firefox|文档'
```

规则格式为 `wmclass[|标题片段]`，两部分都不区分大小写。省略标题时匹配该应用的所有窗口。

GNOME 的全屏、概览和锁屏仍可能覆盖置顶窗口。桌面和面板等系统窗口不支持置顶。

## 开发

构建依赖包括 C11 编译器、CMake、Ninja、pkg-config、`libglib2.0-dev`、`libjson-glib-dev` 和 `gir1.2-glib-2.0-dev`。打包另需 `dpkg-dev`。

```bash
cmake --preset ninja-debug
cmake --build --preset ninja-debug
ctest --preset ninja-debug --output-on-failure
```

生成 `.deb`：

```bash
cmake --preset deb
cmake --build --preset deb
cpack --config build/deb/CPackConfig.cmake -B build/packages
```

安装包输出到 `build/packages/`。关于页和安装包共用 `metadata.json` 中的版本号。[项目结构与架构](docs/adr/0001-c-core-and-shell.md)

### 发布安装包

打开 [GitHub Actions 工作流](.github/workflows/release-deb.yml) 手动运行，可在运行记录的 **Artifacts** 下载安装包。

将与 `metadata.json` 版本一致的标签（如 `v0.0.2`）推送到 GitHub，工作流会在测试通过后将 amd64 安装包发布到 **Releases**。

## 清空设置

用当前桌面用户在卸载前运行 `floe-reset-settings`。在项目目录也可运行 `./scripts/reset-settings.sh`。

这会删除当前用户的置顶规则和恢复记录，并将快捷键、图标颜色等设置恢复为默认值。

采用 [GPL-3.0](LICENSE) 许可证。
