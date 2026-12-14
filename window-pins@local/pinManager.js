import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {ICON_COLOR_KEY, iconStyle} from './appearance.js';

const BADGE_OFFSET = 6;

const UNPINNABLE_TYPES = [
    Meta.WindowType.DESKTOP,
    Meta.WindowType.DOCK,
    Meta.WindowType.SPLASHSCREEN,
];

export const PinManager = GObject.registerClass({
    Signals: {'changed': {}},
}, class PinManager extends GObject.Object {
    _init(settings, policy, icon) {
        super._init();
        this._settings = settings;
        this._policy = policy;
        this._icon = icon;
        this._tracked = new Map();
        this._ownPins = new Set();
        this._displayIds = [];
        this._settingsIds = [];
        this._changedSource = 0;
    }

    enable() {
        this._displayIds.push(global.display.connect('window-created', (_display, window) => {
            this._track(window);
            this._autoPin(window);
            this._queueChanged();
        }));

        this._settingsIds.push(this._settings.connect('changed::show-badges', () => {
            this._showBadges = this._settings.get_boolean('show-badges');
            for (const window of this._tracked.keys())
                this._syncBadge(window);
        }));
        this._settingsIds.push(this._settings.connect(`changed::${ICON_COLOR_KEY}`, () => {
            this._badgeStyle = iconStyle(this._settings, true);
            for (const entry of this._tracked.values())
                entry.badge?.set_style(this._badgeStyle);
        }));
        for (const key of ['auto-pin-rules', 'saved-pins', 'persist-pins']) {
            this._settingsIds.push(this._settings.connect(`changed::${key}`, () => {
                if (!this._policy.is_writing_saved())
                    this._autoPinAll();
            }));
        }

        this._showBadges = this._settings.get_boolean('show-badges');
        this._badgeStyle = iconStyle(this._settings, true);
        for (const window of this._listWindows())
            this._track(window);
        this._autoPinAll();
    }

    disable() {
        for (const id of this._displayIds)
            global.display.disconnect(id);
        for (const id of this._settingsIds)
            this._settings.disconnect(id);
        this._displayIds = [];
        this._settingsIds = [];

        if (this._changedSource) {
            GLib.source_remove(this._changedSource);
            this._changedSource = 0;
        }

        for (const window of this._tracked.keys())
            this._untrack(window);
        for (const window of this._ownPins) {
            if (window.is_above())
                window.unmake_above();
        }
        this._ownPins.clear();
    }

    pin(window, {record = true} = {}) {
        if (!this._canPin(window))
            return false;

        this._track(window);
        if (!window.is_above()) {
            window.make_above();
            if (!window.is_above()) {
                console.warn(`window-pins: 合成器拒绝了置顶请求：${this._describe(window)}`);
                return false;
            }
            this._ownPins.add(window);
        }

        if (record)
            this._policy.record_pin(window.get_id(),
                window.get_wm_class() ?? '', window.get_title() ?? '');
        return true;
    }

    unpin(window, {record = true} = {}) {
        return this._unpin(window, record);
    }

    toggle(window) {
        if (!window)
            return false;
        if (window.is_above())
            this.unpin(window);
        else
            this.pin(window);
        return window.is_above();
    }

    pinFocused() {
        return this.pin(this.getFocusedWindow());
    }

    unpinFocused() {
        return this.unpin(this.getFocusedWindow());
    }

    toggleFocused() {
        return this.toggle(this.getFocusedWindow());
    }

    pinById(id) {
        return this.pin(this.findById(id));
    }

    unpinById(id) {
        return this.unpin(this.findById(id));
    }

    unpinAll() {
        const windows = this._listWindows().filter(window => window.is_above());
        let count = 0;
        for (const window of windows) {
            if (this._unpin(window, false))
                count++;
        }
        this._policy.clear_saved();
        return count;
    }

    getFocusedWindow() {
        return global.display.get_focus_window() ?? null;
    }

    findById(id) {
        const wanted = Number(id);
        return this._listWindows().find(window => window.get_id() === wanted) ?? null;
    }

    listWindows() {
        return this._windowInfo(this._listWindows());
    }

    listPinned() {
        return this._windowInfo(this._listWindows().filter(window => window.is_above()));
    }

    _windowInfo(windows) {
        const focused = this.getFocusedWindow();
        return windows.map(window => ({
            id: window.get_id(),
            title: window.get_title() ?? '',
            wmClass: window.get_wm_class() ?? '',
            pinned: window.is_above(),
            focused: window === focused,
        }));
    }

    addRule(rule) {
        return this._policy.add_rule(rule);
    }

    removeRule(rule) {
        return this._policy.remove_rule(rule);
    }

    listRules() {
        return {
            rules: this._settings.get_strv('auto-pin-rules'),
            saved: this._settings.get_strv('saved-pins'),
            persist: this._settings.get_boolean('persist-pins'),
        };
    }

    _unpin(window, record) {
        if (!window)
            return false;

        const wasAbove = window.is_above();
        if (wasAbove)
            window.unmake_above();
        if (window.is_above())
            return false;
        if (record)
            this._policy.record_unpin(window.get_id(),
                window.get_wm_class() ?? '', window.get_title() ?? '');
        return wasAbove;
    }

    _canPin(window) {
        if (!window || window.is_override_redirect())
            return false;
        return !UNPINNABLE_TYPES.includes(window.get_window_type());
    }

    _listWindows() {
        return global.get_window_actors()
            .map(actor => actor.get_meta_window())
            .filter(window => window != null);
    }

    _track(window) {
        if (this._tracked.has(window))
            return;

        const entry = {badge: null, ids: []};
        this._tracked.set(window, entry);
        entry.ids.push(window.connect('unmanaged', () => {
            this._untrack(window);
            this._policy.forget_window(window.get_id());
            this._ownPins.delete(window);
            this._queueChanged();
        }));
        entry.ids.push(window.connect('notify::above', () => {
            if (!window.is_above())
                this._ownPins.delete(window);
            this._syncBadge(window);
            this._queueChanged();
        }));
        entry.ids.push(window.connect('notify::title', () => {
            this._autoPin(window);
            this._queueChanged();
        }));
        entry.ids.push(window.connect('notify::wm-class', () => {
            this._autoPin(window);
            this._queueChanged();
        }));
        entry.ids.push(window.connect('notify::mapped', () => this._syncBadge(window)));
        entry.ids.push(window.connect('position-changed', () => this._syncBadge(window)));
        entry.ids.push(window.connect('size-changed', () => this._syncBadge(window)));
        this._syncBadge(window);
    }

    _untrack(window) {
        const entry = this._tracked.get(window);
        this._tracked.delete(window);
        for (const id of entry.ids)
            window.disconnect(id);
        entry.badge?.destroy();
    }

    _queueChanged() {
        if (this._changedSource)
            return;
        this._changedSource = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._changedSource = 0;
            this.emit('changed');
            return GLib.SOURCE_REMOVE;
        });
    }

    _autoPin(window) {
        if (!this._canPin(window))
            return;

        const wmClass = window.get_wm_class() ?? '';
        const title = window.get_title() ?? '';
        if (!window.is_above() && this._policy.should_pin(wmClass, title))
            this.pin(window, {record: false});
        if (window.is_above())
            this._policy.observe_pin(window.get_id(), wmClass, title);
    }

    _autoPinAll() {
        for (const window of this._tracked.keys())
            this._autoPin(window);
    }

    _syncBadge(window) {
        const entry = this._tracked.get(window);
        if (!entry)
            return;

        if (!this._showBadges || !window.is_above()) {
            entry.badge?.destroy();
            entry.badge = null;
            return;
        }

        const actor = window.get_compositor_private();
        if (!actor || actor.is_destroyed())
            return;

        if (!entry.badge) {
            entry.badge = new St.Icon({
                gicon: this._icon,
                style_class: 'window-pins-badge',
                style: this._badgeStyle,
                icon_size: 16,
                reactive: false,
            });
            entry.badge.connect('destroy', () => {
                entry.badge = null;
            });
            actor.add_child(entry.badge);
        }

        // 窗口 actor 的几何是 buffer rect，标题栏属于 frame rect
        const frame = window.get_frame_rect();
        const buffer = window.get_buffer_rect();
        entry.badge.set_position(
            frame.x - buffer.x + BADGE_OFFSET,
            frame.y - buffer.y + BADGE_OFFSET);
    }

    _describe(window) {
        return `${window.get_wm_class() ?? '?'} | ${window.get_title() ?? ''}`;
    }
});
