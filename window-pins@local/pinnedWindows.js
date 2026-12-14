import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

import {DBUS_NAME, DBUS_PATH} from './dbusApi.js';

Gio._promisify(Gio.DBusProxy.prototype, 'call');

export class PinnedWindows {
    constructor(window) {
        this._window = window;
        this._request = new Gio.Cancellable();
        this._rows = [];
        this._refreshId = 0;
        this._proxy = Gio.DBusProxy.new_sync(Gio.DBus.session,
            Gio.DBusProxyFlags.DO_NOT_LOAD_PROPERTIES | Gio.DBusProxyFlags.DO_NOT_AUTO_START,
            null, DBUS_NAME, DBUS_PATH, DBUS_NAME, this._request);

        const page = new Adw.PreferencesPage();
        const actions = new Adw.PreferencesGroup({title: '置顶操作'});
        const pickRow = new Adw.ActionRow({title: '点选置顶', subtitle: '点击窗口切换置顶状态'});
        const pick = new Gtk.Button({label: '开始点选', valign: Gtk.Align.CENTER});
        pick.connect('clicked', () => this._pick());
        pickRow.add_suffix(pick);
        pickRow.set_activatable_widget(pick);
        actions.add(pickRow);
        this._pickButton = pick;
        page.add(actions);

        this._list = new Adw.PreferencesGroup({title: '已置顶窗口'});
        this._unpinAll = new Gtk.Button({
            label: '全部取消置顶',
            valign: Gtk.Align.CENTER,
            sensitive: false,
        });
        this._unpinAll.connect('clicked', () => this._unpin('UnpinAll'));
        this._list.set_header_suffix(this._unpinAll);
        page.add(this._list);

        this.content = new Adw.ToastOverlay({child: page});
        this._render([], '正在读取置顶窗口…');

        const changed = this._proxy.connect('g-signal', (_proxy, _sender, signal) => {
            if (signal === 'Changed')
                this._refresh();
        });
        const owner = this._proxy.connect('notify::g-name-owner', () => {
            if (this._proxy.g_name_owner)
                this._refresh();
            else
                window.close();
        });
        window.connect('close-request', () => {
            this._request.cancel();
            this._proxy.disconnect(changed);
            this._proxy.disconnect(owner);
            return false;
        });
        this._refresh();
    }

    async _call(method, parameters = null) {
        const reply = await this._proxy.call(method, parameters, Gio.DBusCallFlags.NONE,
            5000, this._request);
        return reply.deepUnpack()[0];
    }

    async _refresh() {
        // 快速改名或取消多个窗口时，只应用最新一次读取的结果。
        const refreshId = ++this._refreshId;
        try {
            const windows = JSON.parse(await this._call('List')).filter(info => info.pinned);
            if (!this._request.is_cancelled() && refreshId === this._refreshId)
                this._render(windows);
        } catch {
            if (!this._request.is_cancelled() && refreshId === this._refreshId)
                this._render([], '无法读取置顶窗口，请确认 Floe 已启用');
        }
    }

    _render(windows, emptyTitle = '暂无置顶窗口') {
        for (const row of this._rows.splice(0))
            this._list.remove(row);

        if (!windows.length) {
            const row = new Adw.ActionRow({title: emptyTitle});
            this._list.add(row);
            this._rows.push(row);
        }

        for (const {id, title, wmClass} of windows) {
            const row = new Adw.ActionRow({
                title: title || wmClass || `#${id}`,
                title_lines: 1,
                use_markup: false,
            });
            const unpin = new Gtk.Button({label: '取消置顶', valign: Gtk.Align.CENTER});
            unpin.connect('clicked', () => this._unpin('UnpinById', new GLib.Variant('(t)', [id])));
            row.add_suffix(unpin);
            this._list.add(row);
            this._rows.push(row);
        }
        this._unpinAll.set_sensitive(windows.length > 0);
    }

    async _unpin(method, parameters = null) {
        try {
            const result = await this._call(method, parameters);
            if (result === false)
                this._showError('无法取消置顶');
            if (!this._request.is_cancelled())
                this._refresh();
        } catch {
            this._showError('无法取消置顶');
        }
    }

    async _pick() {
        this._pickButton.set_sensitive(false);
        try {
            if (await this._call('Pick')) {
                if (!this._request.is_cancelled())
                    this._window.close();
                return;
            }
            this._showError('点选模式已开启');
        } catch {
            this._showError('无法开启点选模式');
        }
        if (!this._request.is_cancelled())
            this._pickButton.set_sensitive(true);
    }

    _showError(title) {
        if (!this._request.is_cancelled())
            this.content.add_toast(new Adw.Toast({title}));
    }
}
