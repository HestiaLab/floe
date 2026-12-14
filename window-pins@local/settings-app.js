import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

import {APP_ID, APP_NAME} from './appearance.js';
import {SettingsPage} from './settingsPage.js';

GLib.set_application_name(APP_NAME);
const app = new Adw.Application({application_id: APP_ID});
app.connect('activate', () => {
    if (app.active_window) {
        app.active_window.present();
        return;
    }

    const directory = Gio.File.new_for_uri(import.meta.url).get_parent();
    const [, bytes] = directory.get_child('metadata.json').load_contents(null);
    const metadata = JSON.parse(new TextDecoder().decode(bytes));
    const schemas = Gio.SettingsSchemaSource.new_from_directory(
        directory.get_child('schemas').get_path(), Gio.SettingsSchemaSource.get_default(), false);
    const settings = new Gio.Settings({settings_schema: schemas.lookup(metadata['settings-schema'], false)});
    const window = new Adw.ApplicationWindow({application: app});
    const toolbar = new Adw.ToolbarView();
    const stack = new Adw.ViewStack();
    const switcher = new Adw.ViewSwitcher({stack, policy: Adw.ViewSwitcherPolicy.WIDE});
    const header = new Adw.HeaderBar({title_widget: switcher});
    header.pack_start(new Gtk.Image({
        icon_name: APP_ID,
        pixel_size: 24,
        accessible_role: Gtk.AccessibleRole.PRESENTATION,
    }));
    toolbar.add_top_bar(header);
    window.set_content(toolbar);

    toolbar.set_content(stack);
    new SettingsPage().fill(window, settings, metadata, (page, name) =>
        stack.add_titled_with_icon(page, name, page.title, page.icon_name));
    window.present();
});

app.run(ARGV);
