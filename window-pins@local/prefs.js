import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SettingsPage} from './settingsPage.js';

export default class FloePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        new SettingsPage().fill(window, this.getSettings(), this.metadata, page => window.add(page));
    }
}
