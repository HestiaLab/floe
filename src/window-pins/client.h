#ifndef WINDOW_PINS_CLIENT_H
#define WINDOW_PINS_CLIENT_H

#include <gio/gio.h>
#include <json-glib/json-glib.h>

GVariant *window_pins_call(const char *method, GVariant *parameters, const GVariantType *reply_type,
                           GError **error);
JsonNode *window_pins_query(const char *method, GError **error);

#endif
