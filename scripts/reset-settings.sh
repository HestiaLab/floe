#!/bin/sh
set -eu

case "${1:-}" in
    -h|--help)
        printf '%s\n' '用法：floe-reset-settings' '将当前用户的 Floe 设置恢复为默认值。'
        exit 0
        ;;
esac
if [ "$#" -ne 0 ]; then
    printf '%s\n' '参数无效，请使用 --help 查看用法。' >&2
    exit 2
fi

script_dir=$(dirname "$(readlink -f "$0")")
schema=org.gnome.shell.extensions.window-pins
schema_dir="$script_dir/../share/gnome-shell/extensions/window-pins@local/schemas"

# 从项目目录运行时，使用源码架构，在临时目录编译。
if [ ! -r "$schema_dir/gschemas.compiled" ]; then
    source_dir="$script_dir/../window-pins@local/schemas"
    if [ ! -r "$source_dir/$schema.gschema.xml" ]; then
        printf '%s\n' '找不到 Floe 的设置架构，请检查安装。' >&2
        exit 1
    fi
    schema_dir=$(mktemp -d)
    trap 'rm -rf -- "$schema_dir"' EXIT
    glib-compile-schemas --strict --targetdir="$schema_dir" "$source_dir"
fi

gsettings --schemadir "$schema_dir" reset-recursively "$schema"
printf '%s\n' 'Floe 设置已恢复为默认值。'
