#include "window-pins/policy.h"

#include <string.h>

#define AUTO_RULES_KEY "auto-pin-rules"
#define SAVED_PINS_KEY "saved-pins"
#define PERSIST_PINS_KEY "persist-pins"

typedef struct {
    char *wm_class;
    char *title;
} Rule;

struct _WindowPinsNativePolicy {
    GObject parent_instance;
    GSettings *settings;
    GPtrArray *auto_rules;
    GPtrArray *saved_rules;
    GHashTable *saved_keys;
    gboolean writing_saved;
};

G_DEFINE_FINAL_TYPE(WindowPinsNativePolicy, window_pins_native_policy, G_TYPE_OBJECT)

static gboolean is_space(gunichar value) {
    return g_unichar_isspace(value) || value == 0xfeff;
}

/* 设置中的规则允许首尾空白，并使用 UTF-8 做大小写无关匹配。 */
static char *trim(const char *text, const char *limit) {
    while (text < limit && is_space(g_utf8_get_char(text)))
        text = g_utf8_next_char(text);

    while (limit > text) {
        const char *previous = g_utf8_find_prev_char(text, limit);
        if (!is_space(g_utf8_get_char(previous)))
            break;
        limit = previous;
    }
    return g_strndup(text, (gsize)(limit - text));
}

static char *normalize(const char *text, const char *limit) {
    g_autofree char *value = trim(text, limit);
    return g_utf8_strdown(value, -1);
}

static Rule *rule_new(const char *text) {
    const char *end = text + strlen(text);
    const char *separator = strchr(text, '|');
    Rule *rule = g_new(Rule, 1);
    rule->wm_class = normalize(text, separator ? separator : end);
    rule->title = normalize(separator ? separator + 1 : end, end);
    return rule;
}

static void rule_free(gpointer data) {
    Rule *rule = data;
    g_free(rule->wm_class);
    g_free(rule->title);
    g_free(rule);
}

G_DEFINE_AUTOPTR_CLEANUP_FUNC(Rule, rule_free)

static char *rule_key(const Rule *rule) {
    return g_strconcat(rule->wm_class, "|", rule->title, NULL);
}

static GPtrArray *load_rules(GSettings *settings, const char *key) {
    GPtrArray *rules = g_ptr_array_new_with_free_func(rule_free);
    if (key) {
        g_auto(GStrv) values = g_settings_get_strv(settings, key);
        for (gsize i = 0; values[i]; i++) {
            Rule *rule = rule_new(values[i]);
            if (*rule->wm_class)
                g_ptr_array_add(rules, rule);
            else
                rule_free(rule);
        }
    }
    return rules;
}

static const Rule *find_match(const GPtrArray *rules, const char *wm_class, const char *title) {
    for (guint i = 0; i < rules->len; i++) {
        const Rule *rule = g_ptr_array_index(rules, i);
        if (g_str_equal(rule->wm_class, wm_class) && strstr(title, rule->title))
            return rule;
    }
    return NULL;
}

static void store_key(WindowPinsNativePolicy *self, guint64 id, char *key) {
    guint64 *stored_id = g_new(guint64, 1);
    *stored_id = id;
    g_hash_table_replace(self->saved_keys, stored_id, key);
}

static void reload_rules(GSettings *settings, const char *key, WindowPinsNativePolicy *self) {
    if (g_str_equal(key, AUTO_RULES_KEY)) {
        g_clear_pointer(&self->auto_rules, g_ptr_array_unref);
        self->auto_rules = load_rules(settings, AUTO_RULES_KEY);
    } else {
        g_clear_pointer(&self->saved_rules, g_ptr_array_unref);
        gboolean persist = g_settings_get_boolean(settings, PERSIST_PINS_KEY);
        self->saved_rules = load_rules(settings, persist ? SAVED_PINS_KEY : NULL);
    }
}

/* 写入手动操作时，Shell 更新缓存，但不立即重跑规则。 */
static gboolean write_saved(WindowPinsNativePolicy *self, const char *const *values) {
    self->writing_saved = TRUE;
    gboolean written = g_settings_set_strv(self->settings, SAVED_PINS_KEY, values);
    self->writing_saved = FALSE;
    return written;
}

/* 删除与两个规范化键匹配的记录，同时保留其他规则原有的拼写和顺序。 */
static GPtrArray *filter_rules(char **values, const char *first, const char *second) {
    GPtrArray *kept = g_ptr_array_new();
    for (gsize i = 0; values[i]; i++) {
        g_autoptr(Rule) rule = rule_new(values[i]);
        g_autofree char *key = rule_key(rule);
        if (g_strcmp0(key, first) != 0 && g_strcmp0(key, second) != 0)
            g_ptr_array_add(kept, values[i]);
    }
    return kept;
}

static gboolean change_rule(WindowPinsNativePolicy *self, const char *text, gboolean add) {
    g_autoptr(Rule) rule = rule_new(text);
    if (!*rule->wm_class)
        return FALSE;

    g_autofree char *key = rule_key(rule);
    g_auto(GStrv) values = g_settings_get_strv(self->settings, AUTO_RULES_KEY);
    g_autoptr(GPtrArray) kept = filter_rules(values, key, NULL);
    gboolean already_exists = kept->len != g_strv_length(values);
    if (add == already_exists)
        return add;

    g_autofree char *display_text = trim(text, text + strlen(text));
    if (add)
        g_ptr_array_add(kept, display_text);
    g_ptr_array_add(kept, NULL);
    return g_settings_set_strv(self->settings, AUTO_RULES_KEY, (const char *const *)kept->pdata);
}

static void window_pins_native_policy_finalize(GObject *object) {
    WindowPinsNativePolicy *self = WINDOW_PINS_NATIVE_POLICY(object);
    g_clear_object(&self->settings);
    g_clear_pointer(&self->auto_rules, g_ptr_array_unref);
    g_clear_pointer(&self->saved_rules, g_ptr_array_unref);
    g_hash_table_unref(self->saved_keys);
    G_OBJECT_CLASS(window_pins_native_policy_parent_class)->finalize(object);
}

static void window_pins_native_policy_class_init(WindowPinsNativePolicyClass *klass) {
    G_OBJECT_CLASS(klass)->finalize = window_pins_native_policy_finalize;
}

static void window_pins_native_policy_init(WindowPinsNativePolicy *self) {
    self->saved_keys = g_hash_table_new_full(g_int64_hash, g_int64_equal, g_free, g_free);
}

WindowPinsNativePolicy *window_pins_native_policy_new(GSettings *settings) {
    WindowPinsNativePolicy *self = g_object_new(WINDOW_PINS_NATIVE_TYPE_POLICY, NULL);
    self->settings = g_object_ref(settings);

    // 在界面订阅设置之前同步缓存，确保回调读取到新规则。
    g_signal_connect_object(settings, "changed::" AUTO_RULES_KEY, G_CALLBACK(reload_rules), self,
                            0);
    g_signal_connect_object(settings, "changed::" SAVED_PINS_KEY, G_CALLBACK(reload_rules), self,
                            0);
    g_signal_connect_object(settings, "changed::" PERSIST_PINS_KEY, G_CALLBACK(reload_rules), self,
                            0);
    reload_rules(settings, AUTO_RULES_KEY, self);
    reload_rules(settings, SAVED_PINS_KEY, self);
    return self;
}

gboolean window_pins_native_policy_is_writing_saved(WindowPinsNativePolicy *self) {
    return self->writing_saved;
}

gboolean window_pins_native_policy_should_pin(WindowPinsNativePolicy *self, const char *wm_class,
                                              const char *title) {
    g_autofree char *class_key = normalize(wm_class, wm_class + strlen(wm_class));
    if (!*class_key)
        return FALSE;

    g_autofree char *title_key = g_utf8_strdown(title, -1);
    return find_match(self->auto_rules, class_key, title_key) != NULL ||
           find_match(self->saved_rules, class_key, title_key) != NULL;
}

void window_pins_native_policy_observe_pin(WindowPinsNativePolicy *self, guint64 id,
                                           const char *wm_class, const char *title) {
    if (self->saved_rules->len == 0 || g_hash_table_contains(self->saved_keys, &id))
        return;

    g_autofree char *class_key = normalize(wm_class, wm_class + strlen(wm_class));
    g_autofree char *title_key = g_utf8_strdown(title, -1);
    const Rule *rule = find_match(self->saved_rules, class_key, title_key);
    if (rule)
        store_key(self, id, rule_key(rule));
}

void window_pins_native_policy_record_pin(WindowPinsNativePolicy *self, guint64 id,
                                          const char *wm_class, const char *title) {
    if (!g_settings_get_boolean(self->settings, PERSIST_PINS_KEY))
        return;

    g_autofree char *value = g_strconcat(wm_class, "|", title, NULL);
    g_autoptr(Rule) rule = rule_new(value);
    if (!*rule->wm_class)
        return;

    g_autofree char *key = rule_key(rule);
    const char *previous = g_hash_table_lookup(self->saved_keys, &id);
    g_auto(GStrv) values = g_settings_get_strv(self->settings, SAVED_PINS_KEY);
    g_autoptr(GPtrArray) kept = filter_rules(values, key, previous);
    g_ptr_array_add(kept, value);
    g_ptr_array_add(kept, NULL);

    const char *const *updated = (const char *const *)kept->pdata;
    if (g_strv_equal((const char *const *)values, updated) || write_saved(self, updated))
        store_key(self, id, g_steal_pointer(&key));
}

void window_pins_native_policy_record_unpin(WindowPinsNativePolicy *self, guint64 id,
                                            const char *wm_class, const char *title) {
    const char *key = g_hash_table_lookup(self->saved_keys, &id);
    g_autofree char *fallback = NULL;
    if (!key) {
        g_autofree char *value = g_strconcat(wm_class, "|", title, NULL);
        g_autoptr(Rule) rule = rule_new(value);
        fallback = rule_key(rule);
        key = fallback;
    }

    g_auto(GStrv) values = g_settings_get_strv(self->settings, SAVED_PINS_KEY);
    g_autoptr(GPtrArray) kept = filter_rules(values, key, NULL);
    gboolean cleared = kept->len == g_strv_length(values);
    if (!cleared) {
        g_ptr_array_add(kept, NULL);
        cleared = write_saved(self, (const char *const *)kept->pdata);
    }
    if (cleared)
        window_pins_native_policy_forget_window(self, id);
}

void window_pins_native_policy_forget_window(WindowPinsNativePolicy *self, guint64 id) {
    g_hash_table_remove(self->saved_keys, &id);
}

void window_pins_native_policy_clear_saved(WindowPinsNativePolicy *self) {
    g_auto(GStrv) values = g_settings_get_strv(self->settings, SAVED_PINS_KEY);
    const char *empty[] = {NULL};
    if (!values[0] || write_saved(self, empty))
        g_hash_table_remove_all(self->saved_keys);
}

gboolean window_pins_native_policy_add_rule(WindowPinsNativePolicy *self, const char *text) {
    return change_rule(self, text, TRUE);
}

gboolean window_pins_native_policy_remove_rule(WindowPinsNativePolicy *self, const char *text) {
    return change_rule(self, text, FALSE);
}
