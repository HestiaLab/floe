import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {APP_NAME, ICON_COLOR_KEY, iconStyle} from './appearance.js';

export const Indicator = GObject.registerClass(
class Indicator extends PanelMenu.Button {
    _init(pinManager, settings, icon, openWindows, openPreferences, quit) {
        super._init(0.5, APP_NAME);
        this._pins = pinManager;
        this._settings = settings;
        this.menu.actor.add_style_class_name('window-pins-popup');

        const content = new St.BoxLayout({style_class: 'window-pins-panel-content'});
        this._icon = new St.Icon({
            gicon: icon,
            style_class: 'window-pins-panel-icon',
            icon_size: 18,
            y_align: Clutter.ActorAlign.CENTER,
            style: iconStyle(this._settings),
        });
        content.add_child(this._icon);
        this._count = new St.Label({
            style_class: 'window-pins-count',
            y_align: Clutter.ActorAlign.CENTER,
        });
        content.add_child(this._count);
        this.add_child(content);

        this.menu.addAction('置顶窗口…', openWindows, 'view-list-symbolic');
        this.menu.addAction('设置…', openPreferences, 'preferences-system-symbolic');
        this.menu.addAction('退出 Floe', quit, 'application-exit-symbolic');

        // Shell 退出时可能直接销毁顶栏容器，信号随指示器自动解绑。
        this._pins.connectObject('changed', () => this.refresh(), this);
        this._settings.connectObject(`changed::${ICON_COLOR_KEY}`,
            () => this._icon.set_style(iconStyle(this._settings)), this);

        this.refresh();
    }

    refresh() {
        const count = this._pins.listPinned().length;
        this._count.text = count > 0 ? `${count}` : '';
        this._count.visible = count > 0;
        this.accessible_name = count > 0 ? `${APP_NAME}，${count} 个窗口已置顶` : APP_NAME;
    }
});
