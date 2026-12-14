#ifndef WINDOW_PINS_POLICY_H
#define WINDOW_PINS_POLICY_H

#include <gio/gio.h>

G_BEGIN_DECLS

#define WINDOW_PINS_NATIVE_TYPE_POLICY (window_pins_native_policy_get_type())
G_DECLARE_FINAL_TYPE(WindowPinsNativePolicy, window_pins_native_policy, WINDOW_PINS_NATIVE, POLICY,
                     GObject)

/* 设置实例必须使用 Window Pins 的架构。策略对象持有自己的引用。 */
WindowPinsNativePolicy *window_pins_native_policy_new(GSettings *settings);
gboolean window_pins_native_policy_is_writing_saved(WindowPinsNativePolicy *self);

gboolean window_pins_native_policy_should_pin(WindowPinsNativePolicy *self, const char *wm_class,
                                              const char *title);
void window_pins_native_policy_observe_pin(WindowPinsNativePolicy *self, guint64 id,
                                           const char *wm_class, const char *title);
void window_pins_native_policy_record_pin(WindowPinsNativePolicy *self, guint64 id,
                                          const char *wm_class, const char *title);
void window_pins_native_policy_record_unpin(WindowPinsNativePolicy *self, guint64 id,
                                            const char *wm_class, const char *title);
void window_pins_native_policy_forget_window(WindowPinsNativePolicy *self, guint64 id);
void window_pins_native_policy_clear_saved(WindowPinsNativePolicy *self);

gboolean window_pins_native_policy_add_rule(WindowPinsNativePolicy *self, const char *text);
gboolean window_pins_native_policy_remove_rule(WindowPinsNativePolicy *self, const char *text);

G_END_DECLS

#endif
