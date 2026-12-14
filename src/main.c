#include "window-pins/client.h"

#include <locale.h>
#include <stdio.h>
#include <string.h>

typedef struct {
    const char *command;
    const char *rule_action;
    const char *rule;
    const char *id;
    gboolean as_json;
} Arguments;

static void print_help(void) {
    puts("Floe · GNOME 窗口置顶\n"
         "用法：pins <命令> [选项]\n"
         "\n"
         "  status                     查看扩展状态和置顶数量\n"
         "  list | windows [--json]    列出置顶窗口或所有窗口\n"
         "  pin | unpin | toggle [--id N]  操作指定窗口，默认焦点窗口\n"
         "  pick                       进入点选模式\n"
         "  unpin-all                  取消全部置顶\n"
         "  settings                   打开设置窗口\n"
         "  quit                       退出 Floe\n"
         "  rules [list] [--json]      查看规则和恢复记录\n"
         "  rules add | remove <规则>  管理规则，格式为 wmclass[|标题片段]");
}

static gboolean parse_error(GError **error, const char *message) {
    g_set_error_literal(error, G_OPTION_ERROR, G_OPTION_ERROR_BAD_VALUE, message);
    return FALSE;
}

static gboolean is_command(const Arguments *args, const char *command) {
    return g_strcmp0(args->command, command) == 0;
}

static gboolean is_window_action(const Arguments *args) {
    return is_command(args, "pin") || is_command(args, "unpin") || is_command(args, "toggle");
}

static gboolean parse_arguments(int argc, char **argv, Arguments *args, GError **error) {
    args->command = argc > 1 ? argv[1] : NULL;
    if (!args->command)
        return parse_error(error, "请提供命令，运行 pins --help 查看用法");

    gboolean rules = is_command(args, "rules");
    gboolean accepts_json = rules || is_command(args, "list") || is_command(args, "windows");
    gboolean accepts_id = is_window_action(args);
    if (!accepts_json && !accepts_id && !is_command(args, "status") && !is_command(args, "pick") &&
        !is_command(args, "unpin-all") && !is_command(args, "settings") &&
        !is_command(args, "quit"))
        return parse_error(error, "未知命令，运行 pins --help 查看用法");

    gboolean options = TRUE;
    for (int i = 2; i < argc; i++) {
        const char *arg = argv[i];
        if (options && g_str_equal(arg, "--")) {
            options = FALSE;
        } else if (options && accepts_json && g_str_equal(arg, "--json")) {
            args->as_json = TRUE;
        } else if (options && accepts_id && g_str_equal(arg, "--id") && i + 1 < argc) {
            args->id = argv[++i];
        } else if (options && accepts_id && g_str_has_prefix(arg, "--id=")) {
            args->id = arg + strlen("--id=");
        } else if (rules && (!options || *arg != '-') && !args->rule_action) {
            args->rule_action = arg;
        } else if (rules && (!options || *arg != '-') && !args->rule) {
            args->rule = arg;
        } else {
            return parse_error(error, "参数无效，运行 pins --help 查看用法");
        }
    }

    if (args->id) {
        guint64 id;
        if (!g_ascii_string_to_unsigned(args->id, 10, 0, G_MAXINT64, &id, NULL))
            return parse_error(error, "窗口 ID 必须是有效的非负整数");
    }

    if (!rules)
        return TRUE;

    if (!args->rule_action)
        args->rule_action = "list";
    if (g_str_equal(args->rule_action, "list"))
        return !args->rule || parse_error(error, "rules list 不接受额外参数");
    if (!g_str_equal(args->rule_action, "add") && !g_str_equal(args->rule_action, "remove"))
        return parse_error(error, "规则操作必须是 list、add 或 remove");
    return (args->rule && *args->rule) || parse_error(error, "请提供规则，格式为 wmclass[|标题]");
}

static gboolean invalid_reply(GError **error) {
    g_set_error_literal(error, G_IO_ERROR, G_IO_ERROR_INVALID_DATA, "扩展返回了无法识别的数据");
    return FALSE;
}

static const char *label(JsonObject *window) {
    const char *title = json_object_get_string_member_with_default(window, "title", "");
    if (*title)
        return title;
    return json_object_get_string_member_with_default(window, "wmClass", "");
}

static gboolean pinned(JsonObject *window) {
    return json_object_get_boolean_member_with_default(window, "pinned", FALSE);
}

static void print_json(JsonNode *data) {
    g_autoptr(JsonGenerator) generator = json_generator_new();
    json_generator_set_pretty(generator, TRUE);
    json_generator_set_root(generator, data);
    g_autofree char *text = json_generator_to_data(generator, NULL);
    puts(text);
}

static gboolean list_windows(const Arguments *args, JsonArray *windows) {
    guint total = json_array_get_length(windows);
    guint count = 0;
    g_autoptr(JsonBuilder) selected = json_builder_new();
    if (args->as_json)
        json_builder_begin_array(selected);

    for (guint i = 0; i < total; i++) {
        JsonObject *window = json_array_get_object_element(windows, i);
        gboolean above = pinned(window);
        if (above)
            count++;
        if (is_command(args, "status") || (is_command(args, "list") && !above))
            continue;

        if (args->as_json) {
            json_builder_add_value(selected, json_node_copy(json_array_get_element(windows, i)));
            continue;
        }

        const char *wm_class = json_object_get_string_member_with_default(window, "wmClass", "");
        gint64 id = json_object_get_int_member(window, "id");
        gboolean focused = json_object_get_boolean_member_with_default(window, "focused", FALSE);
        g_autofree char *fallback = g_strdup_printf("#%" G_GINT64_FORMAT, id);
        g_print("%12" G_GINT64_FORMAT "  %-24s %s  %s%s\n", id, *wm_class ? wm_class : "-",
                *label(window) ? label(window) : fallback, above ? "置顶" : "    ",
                focused ? " 焦点" : "");
    }

    if (args->as_json) {
        json_builder_end_array(selected);
        g_autoptr(JsonNode) result = json_builder_get_root(selected);
        print_json(result);
    } else if (is_command(args, "status")) {
        g_print("扩展运行中：%u 个窗口，已置顶 %u 个\n", total, count);
    }
    return TRUE;
}

static JsonObject *find_window(const Arguments *args, JsonArray *windows, GError **error) {
    gint64 id = args->id ? g_ascii_strtoll(args->id, NULL, 10) : 0;
    for (guint i = 0; i < json_array_get_length(windows); i++) {
        JsonObject *window = json_array_get_object_element(windows, i);
        if (args->id ? json_object_get_int_member(window, "id") == id
                     : json_object_get_boolean_member_with_default(window, "focused", FALSE))
            return window;
    }

    if (args->id)
        g_set_error(error, G_IO_ERROR, G_IO_ERROR_NOT_FOUND, "找不到 ID 为 %s 的窗口", args->id);
    else
        g_set_error_literal(error, G_IO_ERROR, G_IO_ERROR_NOT_FOUND, "当前没有焦点窗口");
    return NULL;
}

static gboolean change_pin(const Arguments *args, JsonArray *windows, GError **error) {
    JsonObject *window = find_window(args, windows, error);
    if (!window)
        return FALSE;

    gboolean above = pinned(window);
    gboolean make_above = is_command(args, "pin") || (is_command(args, "toggle") && !above);
    gint64 id = json_object_get_int_member(window, "id");
    g_autofree char *fallback = g_strdup_printf("#%" G_GINT64_FORMAT, id);
    const char *name = *label(window) ? label(window) : fallback;
    if (make_above && above) {
        g_print("已经置顶：%s\n", name);
        return TRUE;
    }

    const char *method = make_above ? "PinById" : "UnpinById";
    g_autoptr(GVariant) reply =
        window_pins_call(method, g_variant_new("(t)", (guint64)id), G_VARIANT_TYPE("(b)"), error);
    if (!reply)
        return FALSE;

    gboolean changed = FALSE;
    g_variant_get(reply, "(b)", &changed);
    if (changed) {
        g_print("%s：%s\n", make_above ? "已置顶" : "已取消置顶", name);
        return TRUE;
    }
    if (!make_above && !above) {
        g_print("该窗口未置顶：%s\n", name);
        return TRUE;
    }

    g_set_error(error, G_IO_ERROR, G_IO_ERROR_FAILED, "%s失败：%s",
                make_above ? "置顶" : "取消置顶", name);
    return FALSE;
}

static void print_rules(JsonArray *values, const char *heading, const char *suffix) {
    guint length = json_array_get_length(values);
    g_print("%s（%u 条%s）：\n", heading, length, suffix);
    for (guint i = 0; i < length; i++)
        g_print("  %s\n", json_array_get_string_element(values, i));
}

static gboolean run_rules(const Arguments *args, GError **error) {
    if (g_str_equal(args->rule_action, "list")) {
        g_autoptr(JsonNode) data = window_pins_query("ListRules", error);
        if (!data)
            return FALSE;
        if (!JSON_NODE_HOLDS_OBJECT(data))
            return invalid_reply(error);

        JsonObject *object = json_node_get_object(data);
        JsonArray *rules = json_object_get_array_member(object, "rules");
        JsonArray *saved = json_object_get_array_member(object, "saved");
        if (!rules || !saved)
            return invalid_reply(error);

        if (args->as_json) {
            print_json(data);
        } else {
            gboolean persist =
                json_object_get_boolean_member_with_default(object, "persist", FALSE);
            print_rules(rules, "自动置顶规则", "");
            print_rules(saved, "已保存的置顶", persist ? "，跨登录恢复开启" : "，跨登录恢复关闭");
        }
        return TRUE;
    }

    gboolean add = g_str_equal(args->rule_action, "add");
    g_autoptr(GVariant) reply =
        window_pins_call(add ? "AddRule" : "RemoveRule", g_variant_new("(s)", args->rule),
                         G_VARIANT_TYPE("(b)"), error);
    if (!reply)
        return FALSE;

    gboolean ok = FALSE;
    g_variant_get(reply, "(b)", &ok);
    if (ok) {
        g_print("%s规则：%s\n", add ? "已添加" : "已删除", args->rule);
        return TRUE;
    }

    if (add)
        return parse_error(error, "无法添加规则，请检查 wmclass[|标题] 格式和设置写入权限");
    g_set_error(error, G_IO_ERROR, G_IO_ERROR_FAILED, "无法删除规则：%s", args->rule);
    return FALSE;
}

static gboolean run_command(const Arguments *args, GError **error) {
    if (is_command(args, "rules"))
        return run_rules(args, error);
    if (is_command(args, "settings") || is_command(args, "quit")) {
        gboolean quit = is_command(args, "quit");
        const char *method = quit ? "Quit" : "OpenPreferences";
        g_autoptr(GVariant) reply = window_pins_call(method, NULL, G_VARIANT_TYPE("(b)"), error);
        if (!reply)
            return FALSE;

        gboolean ok = FALSE;
        g_variant_get(reply, "(b)", &ok);
        if (!ok) {
            const char *message = quit ? "无法退出 Floe" : "无法打开设置";
            g_set_error_literal(error, G_IO_ERROR, G_IO_ERROR_FAILED, message);
            return FALSE;
        }
        puts(quit ? "正在退出 Floe。" : "正在打开 Floe 设置。");
        return TRUE;
    }

    if (is_command(args, "pick")) {
        g_autoptr(GVariant) reply = window_pins_call("Pick", NULL, G_VARIANT_TYPE("(b)"), error);
        if (!reply)
            return FALSE;
        gboolean started = FALSE;
        g_variant_get(reply, "(b)", &started);
        puts(started ? "已进入点选模式。点击窗口切换置顶，Esc 或右键退出。" : "点选模式已经在运行");
        return TRUE;
    }
    if (is_command(args, "unpin-all")) {
        g_autoptr(GVariant) reply =
            window_pins_call("UnpinAll", NULL, G_VARIANT_TYPE("(u)"), error);
        if (!reply)
            return FALSE;
        guint count = 0;
        g_variant_get(reply, "(u)", &count);
        g_print("已取消 %u 个窗口的置顶\n", count);
        return TRUE;
    }

    g_autoptr(JsonNode) data = window_pins_query("List", error);
    if (!data)
        return FALSE;
    if (!JSON_NODE_HOLDS_ARRAY(data))
        return invalid_reply(error);

    JsonArray *windows = json_node_get_array(data);
    return is_window_action(args) ? change_pin(args, windows, error) : list_windows(args, windows);
}

int main(int argc, char **argv) {
    setlocale(LC_ALL, "");
    for (int i = 1; i < argc && !g_str_equal(argv[i], "--"); i++) {
        if (g_str_equal(argv[i], "--help") || g_str_equal(argv[i], "-h")) {
            print_help();
            return 0;
        }
    }

    Arguments args = {0};
    g_autoptr(GError) error = NULL;
    if (!parse_arguments(argc, argv, &args, &error)) {
        g_printerr("pins：%s\n", error->message);
        return 2;
    }
    if (!run_command(&args, &error)) {
        g_printerr("pins：%s\n", error->message);
        return 1;
    }
    return 0;
}
