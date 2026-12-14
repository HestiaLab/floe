find_program(GLIB_COMPILE_SCHEMAS glib-compile-schemas REQUIRED)
set(schema_source "${PROJECT_SOURCE_DIR}/window-pins@local/schemas")
set(schema_output "${CMAKE_CURRENT_BINARY_DIR}/test-schemas")
add_custom_command(
    OUTPUT "${schema_output}/gschemas.compiled"
    COMMAND "${CMAKE_COMMAND}" -E make_directory "${schema_output}"
    COMMAND "${GLIB_COMPILE_SCHEMAS}" --strict "--targetdir=${schema_output}" "${schema_source}"
    DEPENDS "${schema_source}/org.gnome.shell.extensions.window-pins.gschema.xml"
    VERBATIM
)
add_custom_target(window-pins-test-schemas DEPENDS "${schema_output}/gschemas.compiled")

add_executable(window-pins-policy-tests tests/test_policy.c tests/vendor/unity/unity.c)
target_include_directories(window-pins-policy-tests SYSTEM PRIVATE tests/vendor/unity)
target_link_libraries(window-pins-policy-tests PRIVATE window-pins-native)
target_compile_features(window-pins-policy-tests PRIVATE c_std_11)
# 第三方 Unity 源码不启用项目自身的编译警告。
cproject_target_sanitizers(window-pins-policy-tests)
cproject_target_coverage(window-pins-policy-tests)
add_dependencies(window-pins-policy-tests window-pins-test-schemas)
add_test(NAME window-pins-policy COMMAND window-pins-policy-tests)
set_tests_properties(window-pins-policy PROPERTIES
    ENVIRONMENT "GSETTINGS_BACKEND=memory;GSETTINGS_SCHEMA_DIR=${schema_output}")

add_test(NAME pins-help COMMAND pins --help)
add_test(NAME pins-invalid-id COMMAND pins pin --id=-1)
set_tests_properties(pins-invalid-id PROPERTIES WILL_FAIL TRUE)

find_program(GJS gjs)
if(GJS AND NOT CPROJECT_ENABLE_ASAN AND NOT CPROJECT_ENABLE_UBSAN)
    add_test(NAME window-pins-gjs
        COMMAND "${GJS}" -m "${PROJECT_SOURCE_DIR}/tests/test_policy_gjs.js"
                "$<TARGET_FILE_DIR:window-pins-native>")
    set_tests_properties(window-pins-gjs PROPERTIES
        ENVIRONMENT "GSETTINGS_BACKEND=memory;GSETTINGS_SCHEMA_DIR=${schema_output}")
endif()

if(GJS)
    add_test(NAME floe-preferences COMMAND "${GJS}" -m "${PROJECT_SOURCE_DIR}/tests/test_preferences.js")
    set_tests_properties(floe-preferences PROPERTIES
        ENVIRONMENT "GSETTINGS_BACKEND=memory;GSETTINGS_SCHEMA_DIR=${schema_output}")
endif()
