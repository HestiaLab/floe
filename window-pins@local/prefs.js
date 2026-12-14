import GdkWayland from 'gi://GdkWayland?version=4.0';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {APP_ID} from './appearance.js';
import {SettingsPage, loadExtensionMetadata} from './settingsPage.js';

export default class FloePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // GTK 在显示窗口时设置默认应用 ID，因此在 map 后指定 Floe 的 Dock 图标。
        window.connect_after('map', () => {
            const surface = window.get_surface();
            if (surface instanceof GdkWayland.WaylandToplevel)
                surface.set_application_id(APP_ID);
        });

        // 扩展管理器经 D-Bus 传递的元数据可能不包含 version-name。
        const metadata = loadExtensionMetadata(this.dir);
        new SettingsPage().fill(window, this.getSettings(), metadata, page => window.add(page));
    }
}
