import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {APP_NAME, ICON_COLOR_KEY, iconStyle} from './appearance.js';

export const Indicator = GObject.registerClass(
class Indicator extends PanelMenu.Button {
    _init(pinManager, picker, settings, icon, openPreferences, quit) {
        super._init(0.5, APP_NAME);
        this._pins = pinManager;
        this._picker = picker;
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

        const pickItem = new PopupMenu.PopupMenuItem('点选置顶（点击窗口）');
        this.menu.addMenuItem(pickItem);
        pickItem.connect('activate', () => this._picker.start());

        const toggleItem = new PopupMenu.PopupMenuItem('置顶 / 取消当前窗口');
        toggleItem.connect('activate', () => this._pins.toggleFocused());
        this.menu.addMenuItem(toggleItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._pinnedSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._pinnedSection);

        this._unpinAllItem = new PopupMenu.PopupMenuItem('全部取消置顶');
        this._unpinAllItem.connect('activate', () => this._pins.unpinAll());
        this.menu.addMenuItem(this._unpinAllItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._badgeItem = this._addSwitch('显示置顶徽标', 'show-badges');
        this._persistItem = this._addSwitch('记住置顶（重新登录后恢复）', 'persist-pins');

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('设置…', openPreferences, 'preferences-system-symbolic');
        this.menu.addAction('退出 Floe', quit, 'application-exit-symbolic');

        // Shell 退出时可能直接销毁顶栏容器，信号随指示器自动解绑。
        this._pins.connectObject('changed', () => this.refresh(), this);
        this._settings.connectObject(
            'changed::show-badges',
            () => this._badgeItem.setToggleState(this._settings.get_boolean('show-badges')),
            'changed::persist-pins',
            () => this._persistItem.setToggleState(this._settings.get_boolean('persist-pins')),
            `changed::${ICON_COLOR_KEY}`,
            () => this._icon.set_style(iconStyle(this._settings)),
            this);

        this.refresh();
    }

    refresh() {
        const pinned = this._pins.listPinned();
        this._count.text = pinned.length > 0 ? `${pinned.length}` : '';
        this._count.visible = pinned.length > 0;

        this.accessible_name = pinned.length > 0
            ? `${APP_NAME}，${pinned.length} 个窗口已置顶` : APP_NAME;

        const items = pinned.map(info => [info.id, info.title || info.wmClass || `#${info.id}`]);
        const rows = JSON.stringify(items);
        if (rows === this._rows)
            return;
        this._rows = rows;

        this._pinnedSection.removeAll();
        if (pinned.length === 0) {
            this._pinnedSection.addMenuItem(
                new PopupMenu.PopupMenuItem('暂无置顶窗口', {reactive: false}));
        } else {
            for (const [id, label] of items) {
                const item = new PopupMenu.PopupMenuItem(label);
                item.label.clutter_text.set_single_line_mode(true);
                item.label.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
                item.connect('activate', () => this._pins.unpinById(id));
                this._pinnedSection.addMenuItem(item);
            }
        }
        this._unpinAllItem.setSensitive(pinned.length > 0);
    }

    _addSwitch(label, key) {
        const item = new PopupMenu.PopupSwitchMenuItem(label, this._settings.get_boolean(key));
        item.connect('toggled', (_item, state) => this._settings.set_boolean(key, state));
        this.menu.addMenuItem(item);
        return item;
    }
});
