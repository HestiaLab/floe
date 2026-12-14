import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

import {iconStyle} from '../window-pins@local/appearance.js';
import {conflictingShortcut, shortcutFromKey, shortcutLabel} from '../window-pins@local/shortcuts.js';

const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.window-pins'});
const modifiers = Gdk.ModifierType;

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
}

assert(shortcutFromKey(Gdk.KEY_k, 0) === null, '应保留普通输入键');
assert(shortcutFromKey(Gdk.KEY_F8, 0) === 'F8', '应允许功能键');
const binding = shortcutFromKey(Gdk.KEY_K, modifiers.CONTROL_MASK | modifiers.SHIFT_MASK);
const [valid, keyval, mask] = Gtk.accelerator_parse(binding);
assert(valid && keyval === Gdk.KEY_k && (mask & modifiers.SHIFT_MASK), '应保留 Shift 并统一字母大小写');
settings.set_strv('pick-shortcut', [binding]);
assert(conflictingShortcut(settings, 'toggle-shortcut', [binding])?.key === 'pick-shortcut',
    '应拒绝两项操作使用同一个快捷键');
assert(!conflictingShortcut(settings, 'pick-shortcut', [binding]), '应允许保留现有按键');
assert(shortcutLabel([]) === '未设置', '清空后应显示未设置');

assert(iconStyle(settings) === null, '默认应跟随主题');
settings.set_string('icon-color', '#ffffff');
assert(iconStyle(settings, true).includes('background-color: #171b22'), '浅色徽标应使用深色底');
settings.set_string('icon-color', '#101010');
assert(iconStyle(settings, true).includes('background-color: #ffffff'), '深色徽标应使用浅色底');
settings.set_string('icon-color', 'invalid');
assert(iconStyle(settings) === null, '无效颜色应回退到默认样式');
