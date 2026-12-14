import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

import {APP_ID, APP_NAME} from './appearance.js';
import {PinnedWindows} from './pinnedWindows.js';
import {SettingsPage, loadExtensionMetadata} from './settingsPage.js';

GLib.set_application_name(APP_NAME);
const app = new Adw.Application({
    application_id: APP_ID,
    flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE,
});
const windows = new Map();

function openWindow(showPinned) {
    const type = showPinned ? 'pinned' : 'settings';
    const existing = windows.get(type);
    if (existing) {
        existing.present();
        return;
    }

    const window = new Adw.ApplicationWindow({application: app, icon_name: APP_ID});
    const toolbar = new Adw.ToolbarView();
    const header = new Adw.HeaderBar();
    header.pack_start(new Gtk.Image({
        icon_name: APP_ID,
        pixel_size: 24,
        accessible_role: Gtk.AccessibleRole.PRESENTATION,
    }));
    toolbar.add_top_bar(header);
    window.set_content(toolbar);

    if (showPinned) {
        window.set_title(`${APP_NAME} 置顶窗口`);
        window.set_default_size(520, 440);
        toolbar.set_content(new PinnedWindows(window).content);
    } else {
        const directory = Gio.File.new_for_uri(import.meta.url).get_parent();
        const metadata = loadExtensionMetadata(directory);
        const schemas = Gio.SettingsSchemaSource.new_from_directory(
            directory.get_child('schemas').get_path(), Gio.SettingsSchemaSource.get_default(), false);
        const settings = new Gio.Settings({
            settings_schema: schemas.lookup(metadata['settings-schema'], false),
        });
        const stack = new Adw.ViewStack();
        header.set_title_widget(new Adw.ViewSwitcher({stack, policy: Adw.ViewSwitcherPolicy.WIDE}));
        toolbar.set_content(stack);
        new SettingsPage().fill(window, settings, metadata, (page, name) =>
            stack.add_titled_with_icon(page, name, page.title, page.icon_name));
    }

    windows.set(type, window);
    window.connect('close-request', () => {
        windows.delete(type);
        return false;
    });
    window.present();
}

app.add_main_option('windows', 0, GLib.OptionFlags.NONE, GLib.OptionArg.NONE, '打开置顶窗口面板', null);
app.connect('activate', () => openWindow(false));
app.connect('command-line', (_app, commandLine) => {
    openWindow(commandLine.get_options_dict().contains('windows'));
    return 0;
});
app.run([APP_ID, ...ARGV]);
