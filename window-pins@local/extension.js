import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import GIRepository from 'gi://GIRepository?version=3.0';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {APP_ID} from './appearance.js';
import {DBusApi, DBUS_NAME, DBUS_PATH, DBUS_XML} from './dbusApi.js';
import {Indicator} from './indicator.js';
import {Picker} from './picker.js';
import {PinManager} from './pinManager.js';

export default class FloeExtension extends Extension {
    enable() {
        try {
            this._enable();
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    _enable() {
        this._keybindings = [];
        this._settings = this.getSettings();
        // GNOME Shell 的扩展入口负责界面，规则和恢复记录由 C 核心处理。
        const repository = GIRepository.Repository.dup_default();
        repository.prepend_search_path(this.path);
        repository.prepend_library_path(this.path);
        const policy = imports.gi.WindowPinsNative.Policy.new(this._settings);
        const icon = Gio.FileIcon.new(this.dir.get_child('window-pins-symbolic.svg'));
        this._pins = new PinManager(this._settings, policy, icon);
        this._picker = new Picker(this._pins, this._settings, icon);
        this._indicator = new Indicator(this._pins, this._settings, icon,
            () => this._openWindow('PinnedWindows'), () => this._openWindow(),
            () => this._requestQuit());
        this._pins.enable();

        Main.panel.addToStatusArea('window-pins', this._indicator, 0, 'right');

        this._addKeybinding('pick-shortcut', () => this._picker.start());
        this._addKeybinding('toggle-shortcut', () => this._pins.toggleFocused());

        this._exportDBus();
    }

    disable() {
        if (this._quitSource) {
            GLib.source_remove(this._quitSource);
            this._quitSource = 0;
        }
        this._unexportDBus();
        for (const key of this._keybindings ?? [])
            Main.wm.removeKeybinding(key);
        this._keybindings = [];
        this._picker?.stop();
        this._indicator?.destroy();
        this._pins?.disable();

        this._indicator = null;
        this._picker = null;
        this._pins = null;
        this._settings = null;
    }

    _openWindow(action = null) {
        // 桌面启动器会传递窗口激活信息，并让 Dock 识别应用。
        const app = GioUnix.DesktopAppInfo.new(`${APP_ID}.desktop`);
        if (app) {
            const context = global.create_app_launch_context(0, -1);
            if (action && app.list_actions().includes(action)) {
                app.launch_action(action, context);
                return;
            }
            if (!action && app.launch([], context))
                return;
        }

        const argv = ['gjs', '-m', this.dir.get_child('settings-app.js').get_path()];
        if (action)
            argv.push('--windows');
        Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
    }

    _requestQuit() {
        if (!this._quitSource) {
            // 等待菜单或 D-Bus 响应完成，再禁用扩展并释放 Shell 资源。
            this._quitSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                this._quitSource = 0;
                Main.extensionManager.disableExtension(this.uuid);
                return GLib.SOURCE_REMOVE;
            });
        }
        return true;
    }

    _addKeybinding(key, callback) {
        Main.wm.addKeybinding(key, this._settings,
            Meta.KeyBindingFlags.IGNORE_AUTOREPEAT, Shell.ActionMode.NORMAL, callback);
        this._keybindings.push(key);
    }

    _exportDBus() {
        const nodeInfo = Gio.DBusNodeInfo.new_for_xml(DBUS_XML);
        const api = new DBusApi(this._pins, this._picker,
            () => this._openWindow(), () => this._requestQuit());

        this._dbusObject = Gio.DBusExportedObject.wrapJSObject(nodeInfo.interfaces[0], api);
        this._dbusObject.export(Gio.DBus.session, DBUS_PATH);
        this._dbusNameId = Gio.DBus.session.own_name(DBUS_NAME,
            Gio.BusNameOwnerFlags.NONE, null, null);
        this._changedId = this._pins.connect('changed',
            () => this._dbusObject.emit_signal('Changed', null));
    }

    _unexportDBus() {
        if (this._changedId) {
            this._pins.disconnect(this._changedId);
            this._changedId = 0;
        }
        this._dbusObject?.unexport();
        this._dbusObject = null;
        if (this._dbusNameId) {
            Gio.DBus.session.unown_name(this._dbusNameId);
            this._dbusNameId = 0;
        }
    }
}
