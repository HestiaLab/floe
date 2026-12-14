#!/bin/sh
set -eu

uuid=window-pins@local

# 应用菜单从当前用户的桌面会话启动，系统安装本身不会启用扩展。
if ! gnome-extensions enable "$uuid"; then
    if command -v notify-send >/dev/null 2>&1; then
        notify-send 'Floe' '请注销并重新登录，让 GNOME Shell 识别已安装的扩展。'
    fi
    exit 1
fi

bindir=$(dirname "$(readlink -f "$0")")
exec gjs -m "$bindir/../share/gnome-shell/extensions/$uuid/settings-app.js" "$@"
