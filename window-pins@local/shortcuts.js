import Gdk from 'gi://Gdk?version=4.0';
import Gtk from 'gi://Gtk?version=4.0';

export const SHORTCUTS = [
    {key: 'pick-shortcut', title: '点选窗口'},
    {key: 'toggle-shortcut', title: '切换焦点窗口置顶'},
];

const GLOBAL_MODIFIERS = Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.ALT_MASK |
    Gdk.ModifierType.SUPER_MASK | Gdk.ModifierType.META_MASK | Gdk.ModifierType.HYPER_MASK;

export function shortcutFromKey(keyval, state) {
    const modifiers = state & Gtk.accelerator_get_default_mod_mask();
    const functionKey = keyval >= Gdk.KEY_F1 && keyval <= Gdk.KEY_F35;
    if (!(modifiers & GLOBAL_MODIFIERS) && !functionKey)
        return null;

    // Mutter 使用不带大小写的键名，Shift 单独保留在修饰键中。
    const key = Gdk.keyval_to_lower(keyval);
    if (!Gtk.accelerator_valid(key, modifiers))
        return null;
    return Gtk.accelerator_name(key, modifiers);
}

export function conflictingShortcut(settings, key, bindings) {
    const canonical = binding => {
        const [valid, keyval, modifiers] = Gtk.accelerator_parse(binding);
        return valid ? Gtk.accelerator_name(Gdk.keyval_to_lower(keyval), modifiers) : binding;
    };
    const requested = new Set(bindings.map(canonical));
    return SHORTCUTS.find(other => other.key !== key &&
        settings.get_strv(other.key).some(binding => requested.has(canonical(binding))));
}

export function shortcutLabel(bindings) {
    const labels = bindings.map(binding => {
        const [valid, keyval, modifiers] = Gtk.accelerator_parse(binding);
        return valid ? Gtk.accelerator_get_label(keyval, modifiers) : binding;
    });
    return labels.join(' / ') || '未设置';
}
