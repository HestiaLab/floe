import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {APP_NAME, ICON_COLOR_KEY, iconStyle} from './appearance.js';

const CURSOR_SIZE = 24;

export class Picker {
    constructor(pinManager, settings, icon) {
        this._pins = pinManager;
        this._settings = settings;
        this._icon = icon;
        this._overlay = null;
        this._cursor = null;
        this._grab = null;
        this._rect = null;
    }

    get active() {
        return this._overlay !== null;
    }

    start() {
        if (this._overlay)
            return false;

        const rect = this._stageRect();
        const overlay = new St.Widget({reactive: true, can_focus: true});
        overlay.set_position(rect.x, rect.y);
        overlay.set_size(rect.width, rect.height);

        const cursor = new St.Icon({
            gicon: this._icon,
            icon_size: CURSOR_SIZE,
            style_class: 'window-pins-cursor',
            style: iconStyle(this._settings),
            reactive: false,
        });
        overlay.add_child(cursor);
        this._settings.connectObject(`changed::${ICON_COLOR_KEY}`,
            () => cursor.set_style(iconStyle(this._settings)), overlay);

        overlay.connect('motion-event', (_actor, event) => {
            const [x, y] = event.get_coords();
            this._moveCursor(x, y);
            return Clutter.EVENT_STOP;
        });
        overlay.connect('button-press-event', (_actor, event) => this._onButton(event));
        overlay.connect('key-press-event', (_actor, event) => this._onKey(event));

        Main.uiGroup.add_child(overlay);
        overlay.set_cursor_type(Clutter.CursorType.NONE);

        this._rect = rect;
        this._overlay = overlay;
        this._cursor = cursor;
        this._grab = Main.pushModal(overlay, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        Main.layoutManager.connectObject('monitors-changed', () => this.stop(), overlay);
        overlay.connect('destroy', () => {
            this._grab = null;
            this._overlay = null;
            this._cursor = null;
            this._rect = null;
        });
        const [pointerX, pointerY] = global.get_pointer();
        this._moveCursor(pointerX, pointerY);
        return true;
    }

    stop() {
        if (!this._overlay)
            return;

        Main.popModal(this._grab);
        this._overlay.destroy();
    }

    _moveCursor(x, y) {
        this._cursor.set_position(
            x - this._rect.x - CURSOR_SIZE / 2,
            y - this._rect.y - CURSOR_SIZE / 2);
    }

    _stageRect() {
        let left = 0;
        let top = 0;
        let right = 0;
        let bottom = 0;
        for (const monitor of Main.layoutManager.monitors) {
            left = Math.min(left, monitor.x);
            top = Math.min(top, monitor.y);
            right = Math.max(right, monitor.x + monitor.width);
            bottom = Math.max(bottom, monitor.y + monitor.height);
        }
        return {x: left, y: top, width: right - left, height: bottom - top};
    }

    _onButton(event) {
        const button = event.get_button();
        if (button === Clutter.BUTTON_PRIMARY) {
            const [x, y] = event.get_coords();
            const window = this._windowAt(x, y);
            if (window) {
                const wasPinned = window.is_above();
                this.stop();
                if (this._pins.toggle(window) === wasPinned) {
                    const action = wasPinned ? '取消置顶' : '置顶';
                    Main.notify(APP_NAME,
                        `无法${action}「${window.get_title() || window.get_wm_class() || ''}」`);
                }
            }
            return Clutter.EVENT_STOP;
        }

        if (button === Clutter.BUTTON_SECONDARY || button === Clutter.BUTTON_MIDDLE)
            this.stop();
        return Clutter.EVENT_STOP;
    }

    _onKey(event) {
        if (event.get_key_symbol() === Clutter.KEY_Escape) {
            this.stop();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _windowAt(x, y) {
        // 临时隐藏自己的覆盖层，否则 get_actor_at_pos 只会命中它自己
        this._overlay.hide();
        let actor;
        try {
            actor = global.stage.get_actor_at_pos(Clutter.PickMode.ALL, x, y);
        } finally {
            this._overlay.show();
        }

        while (actor && typeof actor.get_meta_window !== 'function')
            actor = actor.get_parent();
        return actor?.get_meta_window() ?? null;
    }
}
