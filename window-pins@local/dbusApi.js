export const DBUS_NAME = 'org.gnome.Shell.Extensions.WindowPins';
export const DBUS_PATH = '/org/gnome/Shell/Extensions/WindowPins';

export const DBUS_XML = `
<node>
  <interface name="${DBUS_NAME}">
    <method name="List">
      <arg name="windows" type="s" direction="out"/>
    </method>
    <method name="PinFocused">
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="UnpinFocused">
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="ToggleFocused">
      <arg name="pinned" type="b" direction="out"/>
    </method>
    <method name="PinById">
      <arg name="id" type="t" direction="in"/>
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="UnpinById">
      <arg name="id" type="t" direction="in"/>
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="UnpinAll">
      <arg name="count" type="u" direction="out"/>
    </method>
    <method name="Pick">
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="OpenPreferences">
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="Quit">
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="AddRule">
      <arg name="rule" type="s" direction="in"/>
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="RemoveRule">
      <arg name="rule" type="s" direction="in"/>
      <arg name="ok" type="b" direction="out"/>
    </method>
    <method name="ListRules">
      <arg name="json" type="s" direction="out"/>
    </method>
    <signal name="Changed"/>
  </interface>
</node>`;

export class DBusApi {
    constructor(pinManager, picker, openPreferences, quit) {
        this._pins = pinManager;
        this._picker = picker;
        this._openPreferences = openPreferences;
        this._quit = quit;
    }

    List() {
        return JSON.stringify(this._pins.listWindows());
    }

    PinFocused() {
        return this._pins.pinFocused();
    }

    UnpinFocused() {
        return this._pins.unpinFocused();
    }

    ToggleFocused() {
        return this._pins.toggleFocused();
    }

    PinById(id) {
        return this._pins.pinById(id);
    }

    UnpinById(id) {
        return this._pins.unpinById(id);
    }

    UnpinAll() {
        return this._pins.unpinAll();
    }

    Pick() {
        return this._picker.start();
    }

    OpenPreferences() {
        this._openPreferences();
        return true;
    }

    Quit() {
        return this._quit();
    }

    AddRule(rule) {
        return this._pins.addRule(rule);
    }

    RemoveRule(rule) {
        return this._pins.removeRule(rule);
    }

    ListRules() {
        return JSON.stringify(this._pins.listRules());
    }
}
