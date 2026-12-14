import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

import {APP_ID, APP_NAME, ICON_COLOR_KEY} from './appearance.js';
import {SHORTCUTS, conflictingShortcut, shortcutFromKey, shortcutLabel} from './shortcuts.js';

export function loadExtensionMetadata(directory) {
    const [, bytes] = directory.get_child('metadata.json').load_contents(null);
    return JSON.parse(new TextDecoder().decode(bytes));
}

export class SettingsPage {
    fill(window, settings, metadata, addPage) {
        const {uuid, 'version-name': version} = metadata;
        window.set_title(`${APP_NAME} 设置`);
        window.set_default_size(520, 440);
        window.set_icon_name(APP_ID);

        const page = new Adw.PreferencesPage({title: '设置', icon_name: 'preferences-system-symbolic'});
        const shortcuts = new Adw.PreferencesGroup({
            title: '快捷键',
            description: '使用 Ctrl、Alt 或 Super 组合键，也可以直接使用功能键。',
        });
        const appearance = new Adw.PreferencesGroup({title: '外观'});
        const badges = new Adw.SwitchRow({
            title: '显示徽标',
            subtitle: '在已置顶窗口上显示 Floe 徽标',
        });
        appearance.add(badges);
        settings.bind('show-badges', badges, 'active', Gio.SettingsBindFlags.DEFAULT);

        const behavior = new Adw.PreferencesGroup({title: '置顶行为'});
        const remember = new Adw.SwitchRow({
            title: '记住置顶',
            subtitle: '重新登录后恢复手动置顶的窗口',
        });
        behavior.add(remember);
        settings.bind('persist-pins', remember, 'active', Gio.SettingsBindFlags.DEFAULT);
        const subscriptions = [];

        for (const {key, title} of SHORTCUTS) {
            const row = new Adw.ActionRow({title});
            const edit = new Gtk.Button({
                label: '修改…',
                valign: Gtk.Align.CENTER,
                css_classes: ['flat'],
            });
            const update = () => {
                row.set_subtitle(shortcutLabel(settings.get_strv(key)));
                edit.set_sensitive(settings.is_writable(key));
            };
            row.add_suffix(edit);
            row.set_activatable_widget(edit);
            edit.connect('clicked', () => this._recordShortcut(window, settings, key, title));
            subscriptions.push(settings.connect(`changed::${key}`, update));
            subscriptions.push(settings.connect(`writable-changed::${key}`, update));
            update();
            shortcuts.add(row);
        }

        this._addColorRow(appearance, settings, subscriptions);
        page.add(shortcuts);
        page.add(appearance);
        page.add(behavior);
        addPage(page, 'settings');

        const about = new Adw.PreferencesPage({title: '关于', icon_name: 'help-about-symbolic'});
        const details = new Adw.PreferencesGroup({title: APP_NAME});
        for (const [title, value] of [
            ['版本号', typeof version === 'string' && version ? version : '未知'],
            ['作者', 'HestiaLab/wubing7755'],
        ]) {
            const row = new Adw.ActionRow({title});
            row.add_suffix(new Gtk.Label({label: value, selectable: true, valign: Gtk.Align.CENTER}));
            details.add(row);
        }
        const feedback = new Adw.ActionRow({title: '反馈'});
        const issueLink = new Gtk.LinkButton({
            label: '在 GitHub 提交反馈',
            uri: 'https://github.com/HestiaLab/floe/issues/new',
            valign: Gtk.Align.CENTER,
        });
        feedback.add_suffix(issueLink);
        feedback.set_activatable_widget(issueLink);
        details.add(feedback);
        about.add(details);
        addPage(about, 'about');

        const shellSettings = new Gio.Settings({schema_id: 'org.gnome.shell'});
        const isDisabled = () => shellSettings.get_strv('disabled-extensions').includes(uuid);
        let wasDisabled = isDisabled();
        // 退出扩展时也关闭已打开的设置窗口。扩展禁用时仍可从扩展管理器打开设置。
        const disabledId = shellSettings.connect('changed::disabled-extensions', () => {
            const disabled = isDisabled();
            const justDisabled = disabled && !wasDisabled;
            wasDisabled = disabled;
            if (justDisabled)
                window.close();
        });
        window.connect('close-request', () => {
            shellSettings.disconnect(disabledId);
            for (const id of subscriptions.splice(0))
                settings.disconnect(id);
            return false;
        });
    }

    _recordShortcut(window, settings, key, title) {
        const dialog = new Adw.AlertDialog({
            heading: title,
            body: '请按下新快捷键。按 Esc 可取消。',
        });
        dialog.add_response('cancel', '取消');
        dialog.set_close_response('cancel');

        const save = bindings => {
            const conflict = conflictingShortcut(settings, key, bindings);
            if (conflict) {
                dialog.set_body(`此组合已用于「${conflict.title}」。请试试其他快捷键。`);
                return false;
            }
            if (!settings.set_strv(key, bindings)) {
                dialog.set_body('无法保存快捷键，请检查系统设置的写入权限。');
                return false;
            }
            dialog.close();
            return true;
        };

        // AlertDialog 会在点击响应按钮后关闭，因此将清除和重置做成独立操作。
        const actions = new Gtk.Box({spacing: 8, halign: Gtk.Align.CENTER});
        const clear = new Gtk.Button({label: '清除'});
        clear.connect('clicked', () => save([]));
        const reset = new Gtk.Button({label: '恢复默认'});
        reset.connect('clicked', () => save(settings.get_default_value(key).deepUnpack()));
        actions.append(clear);
        actions.append(reset);
        dialog.set_extra_child(actions);

        const navigationKeys = new Set([
            Gdk.KEY_Tab, Gdk.KEY_ISO_Left_Tab, Gdk.KEY_Return, Gdk.KEY_KP_Enter, Gdk.KEY_space,
            Gdk.KEY_Left, Gdk.KEY_Right, Gdk.KEY_Up, Gdk.KEY_Down,
        ]);
        const controller = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
        controller.connect('key-pressed', (_controller, keyval, _keycode, state) => {
            if (keyval === Gdk.KEY_Escape) {
                dialog.close();
                return Gdk.EVENT_STOP;
            }
            if (controller.get_current_event()?.is_modifier())
                return Gdk.EVENT_PROPAGATE;

            const binding = shortcutFromKey(keyval, state);
            if (binding) {
                save([binding]);
            } else if (navigationKeys.has(keyval)) {
                return Gdk.EVENT_PROPAGATE;
            } else {
                dialog.set_body('请使用 Ctrl、Alt 或 Super 组合键，或按一个功能键。');
            }
            return Gdk.EVENT_STOP;
        });
        dialog.add_controller(controller);
        dialog.present(window);
    }

    _addColorRow(group, settings, subscriptions) {
        const row = new Adw.ActionRow({title: '图标颜色'});
        const chooser = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({title: '图标颜色', with_alpha: false}),
            valign: Gtk.Align.CENTER,
        });
        const reset = new Gtk.Button({
            label: '恢复主题',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        let updating = false;
        const update = () => {
            const value = settings.get_string(ICON_COLOR_KEY);
            const custom = /^#[\da-f]{6}$/i.test(value);
            const color = new Gdk.RGBA();
            color.parse(custom ? value : '#64d8c8');
            updating = true;
            chooser.set_rgba(color);
            updating = false;
            row.set_subtitle(custom ? value.toUpperCase() : '跟随主题');
            const writable = settings.is_writable(ICON_COLOR_KEY);
            chooser.set_sensitive(writable);
            reset.set_sensitive(writable && value !== '');
        };
        chooser.connect('notify::rgba', () => {
            if (updating)
                return;
            const color = chooser.get_rgba();
            const hex = [color.red, color.green, color.blue]
                .map(channel => Math.round(channel * 255).toString(16).padStart(2, '0')).join('');
            if (!settings.set_string(ICON_COLOR_KEY, `#${hex}`))
                update();
        });
        reset.connect('clicked', () => settings.reset(ICON_COLOR_KEY));
        subscriptions.push(settings.connect(`changed::${ICON_COLOR_KEY}`, update));
        subscriptions.push(settings.connect(`writable-changed::${ICON_COLOR_KEY}`, update));
        update();
        row.add_suffix(chooser);
        row.add_suffix(reset);
        group.add(row);
    }
}
