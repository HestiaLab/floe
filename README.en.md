# Floe

[简体中文](README.md)

Floe keeps selected windows above others on **GNOME Shell 50 with Wayland**. It works with native Wayland and XWayland windows.

## Install and uninstall

Download the `.deb` for your architecture from [GitHub Releases](https://github.com/HestiaLab/floe/releases). Run this command from the download directory:

```bash
sudo apt install ./floe_0.0.2_amd64.deb
```

To update, run the same command with the new filename. After installing or updating, sign out and back in, then open **Floe** from the app menu.

Run `sudo apt remove floe` to uninstall. Your shortcuts and rules are kept. To remove them, [reset your settings](#reset-settings) before uninstalling.

## Use Floe

| Action | How |
| --- | --- |
| Pick a window | Press `Super+Alt+P`, then left-click a window to toggle whether it stays on top. Press `Esc` or right-click to cancel |
| Toggle the focused window | Press `Super+Alt+O` |
| View or unpin windows | Choose **Pinned Windows** in the top-bar menu to pick a window or unpin windows individually or all at once |
| Change shortcuts, appearance, or pin restoration | Open **Settings** in the top-bar menu or run `pins settings` |
| Quit Floe | Choose **Quit Floe** from the top-bar menu or run `pins quit` |

Run `pins --help` for all commands.

Turn on **Remember pinned windows** in **Settings** to restore manually pinned windows at sign-in. To pin matching windows automatically, add a rule:

```bash
pins windows
pins rules add 'firefox|Documentation'
```

Rules use the format `wmclass[|title fragment]`. Both parts are case-insensitive. Omit the title fragment to match all windows belonging to that application.

GNOME's fullscreen windows, Overview, and lock screen can cover pinned windows. GNOME system windows such as the desktop and panels cannot be pinned.

## Development

Build with a C11 compiler, CMake, Ninja, pkg-config, `libglib2.0-dev`, `libjson-glib-dev`, and `gir1.2-glib-2.0-dev`. Building a Debian package also requires `dpkg-dev`.

```bash
cmake --preset ninja-debug
cmake --build --preset ninja-debug
ctest --preset ninja-debug --output-on-failure
```

Build the `.deb` with these commands:

```bash
cmake --preset deb
cmake --build --preset deb
cpack --config build/deb/CPackConfig.cmake -B build/packages
```

The package is written to `build/packages/`. The About tab and the package use the version from `metadata.json`. [Architecture notes (Chinese)](docs/adr/0001-c-core-and-shell.md)

### Publish a package

Run the [GitHub Actions workflow](.github/workflows/release-deb.yml) manually to download a build from the run's **Artifacts** section.

Push a tag that matches the version in `metadata.json`, such as `v0.0.2`. After the tests pass, the workflow publishes the amd64 package to **Releases**.

## Reset settings

Run `floe-reset-settings` as your desktop user before uninstalling. From a source checkout, you can run `./scripts/reset-settings.sh`.

This clears your pinning rules and saved pins and restores the default shortcuts, icon color, and other Floe settings.

Licensed under the [GPL-3.0](LICENSE).
