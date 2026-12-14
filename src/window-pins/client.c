#include "client.h"

#define BUS_NAME "org.gnome.Shell.Extensions.WindowPins"
#define OBJECT_PATH "/org/gnome/Shell/Extensions/WindowPins"

GVariant *window_pins_call(const char *method, GVariant *parameters, const GVariantType *reply_type,
                           GError **error) {
    /* 即使会话总线连接失败，也释放调用方传来的浮动参数。 */
    g_autoptr(GVariant) owned_parameters = parameters ? g_variant_ref_sink(parameters) : NULL;
    g_autoptr(GDBusConnection) connection = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, error);
    if (!connection)
        return NULL;

    return g_dbus_connection_call_sync(connection, BUS_NAME, OBJECT_PATH, BUS_NAME, method,
                                       owned_parameters, reply_type, G_DBUS_CALL_FLAGS_NONE, 5000,
                                       NULL, error);
}

JsonNode *window_pins_query(const char *method, GError **error) {
    g_autoptr(GVariant) reply = window_pins_call(method, NULL, G_VARIANT_TYPE("(s)"), error);
    if (!reply)
        return NULL;

    const char *text = NULL;
    g_variant_get(reply, "(&s)", &text);
    g_autoptr(JsonParser) parser = json_parser_new();
    if (!json_parser_load_from_data(parser, text, -1, error))
        return NULL;

    return json_parser_steal_root(parser);
}
