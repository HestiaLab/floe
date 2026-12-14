export const APP_ID = 'org.floe.WindowPins';
export const APP_NAME = 'Floe';
export const ICON_COLOR_KEY = 'icon-color';

export function iconStyle(settings, withBackground = false) {
    const color = settings.get_string(ICON_COLOR_KEY);
    // 只将受支持的色值写入 Shell 样式。
    if (!/^#[\da-f]{6}$/i.test(color))
        return null;
    if (!withBackground)
        return `color: ${color};`;

    const channels = color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255);
    const [red, green, blue] = channels.map(value => value <= 0.04045
        ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    const background = luminance > 0.179 ? '#171b22' : '#ffffff';
    return `color: ${color}; background-color: ${background};`;
}
