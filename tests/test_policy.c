#include "window-pins/policy.h"

#include "unity.h"

#define SCHEMA "org.gnome.shell.extensions.window-pins"
#define AUTO_KEY "auto-pin-rules"
#define SAVED_KEY "saved-pins"
#define PERSIST_KEY "persist-pins"

static GSettings *settings;
static WindowPinsNativePolicy *policy;

void setUp(void) {
    settings = g_settings_new(SCHEMA);
    g_settings_reset(settings, AUTO_KEY);
    g_settings_reset(settings, SAVED_KEY);
    g_settings_reset(settings, PERSIST_KEY);
    policy = window_pins_native_policy_new(settings);
}

void tearDown(void) {
    g_clear_object(&policy);
    g_clear_object(&settings);
}

static void matches_rules_by_class_and_title(void) {
    TEST_ASSERT_TRUE(window_pins_native_policy_add_rule(policy, " Éditeur | 计划|草稿 "));
    TEST_ASSERT_TRUE(window_pins_native_policy_add_rule(policy, "éditeur|计划|草稿"));
    g_auto(GStrv) rules = g_settings_get_strv(settings, AUTO_KEY);
    TEST_ASSERT_EQUAL_UINT(1, g_strv_length(rules));
    TEST_ASSERT_TRUE(window_pins_native_policy_should_pin(policy, "ÉDITEUR", "本周计划|草稿 1"));
    TEST_ASSERT_FALSE(window_pins_native_policy_should_pin(policy, "ÉDITEUR", "本周计划"));
    TEST_ASSERT_FALSE(window_pins_native_policy_should_pin(policy, "other", "计划|草稿"));
    TEST_ASSERT_FALSE(window_pins_native_policy_add_rule(policy, "　|标题"));
    TEST_ASSERT_TRUE(window_pins_native_policy_remove_rule(policy, "ÉDITEUR|计划|草稿"));
    TEST_ASSERT_FALSE(window_pins_native_policy_remove_rule(policy, "éditeur|计划|草稿"));
    TEST_ASSERT_FALSE(window_pins_native_policy_should_pin(policy, "éditeur", "计划|草稿"));
}

static void restores_and_removes_saved_rules_after_rename(void) {
    const char *saved[] = {"Browser|早报", "Terminal|", NULL};
    g_settings_set_strv(settings, SAVED_KEY, saved);
    TEST_ASSERT_TRUE(window_pins_native_policy_should_pin(policy, "browser", "早报 · 加载中"));
    window_pins_native_policy_observe_pin(policy, 42, "Browser", "早报 · 加载中");
    g_settings_set_boolean(settings, PERSIST_KEY, FALSE);
    TEST_ASSERT_FALSE(window_pins_native_policy_should_pin(policy, "Terminal", "shell"));
    window_pins_native_policy_record_unpin(policy, 42, "Browser", "晚报");
    g_auto(GStrv) remaining = g_settings_get_strv(settings, SAVED_KEY);
    TEST_ASSERT_EQUAL_UINT(1, g_strv_length(remaining));
    TEST_ASSERT_EQUAL_STRING("Terminal|", remaining[0]);
}

static void remembers_manual_pins_and_cleans_up(void) {
    window_pins_native_policy_record_pin(policy, 10, "Editor", "file A");
    window_pins_native_policy_record_pin(policy, 10, "Editor", "file B");
    window_pins_native_policy_record_pin(policy, 11, "", "unknown");
    g_auto(GStrv) saved = g_settings_get_strv(settings, SAVED_KEY);
    TEST_ASSERT_EQUAL_UINT(1, g_strv_length(saved));
    TEST_ASSERT_EQUAL_STRING("Editor|file B", saved[0]);
    window_pins_native_policy_forget_window(policy, 10);
    TEST_ASSERT_TRUE(window_pins_native_policy_should_pin(policy, "EDITOR", "File B — editor"));
    window_pins_native_policy_clear_saved(policy);
    TEST_ASSERT_FALSE(window_pins_native_policy_should_pin(policy, "EDITOR", "file B"));
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(matches_rules_by_class_and_title);
    RUN_TEST(restores_and_removes_saved_rules_after_rename);
    RUN_TEST(remembers_manual_pins_and_cleans_up);
    return UNITY_END();
}
