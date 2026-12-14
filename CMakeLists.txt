cmake_minimum_required(VERSION 3.21...3.31)
set(extension_metadata_path "${CMAKE_CURRENT_SOURCE_DIR}/window-pins@local/metadata.json")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${extension_metadata_path}")
file(READ "${extension_metadata_path}" extension_metadata)
string(JSON floe_version GET "${extension_metadata}" version-name)
project(Floe VERSION "${floe_version}" LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

option(FLOE_PACKAGE_DEB "构建系统级 Debian 安装包" OFF)
option(CPROJECT_ENABLE_ASAN "启用地址消毒器" OFF)
option(CPROJECT_ENABLE_UBSAN "启用未定义行为检查" OFF)
option(CPROJECT_ENABLE_COVERAGE "启用覆盖率统计" OFF)

include(cmake/CompilerOptions.cmake)
include(cmake/Dependencies.cmake)
include(cmake/Sources.cmake)

# GNOME Shell 通过 typelib 加载此共享库。
add_library(window-pins-native SHARED ${WINDOW_PINS_CORE_SOURCES})
target_include_directories(window-pins-native PUBLIC include)
target_link_libraries(window-pins-native PUBLIC PkgConfig::GIO)
cproject_target_defaults(window-pins-native)

add_executable(pins ${WINDOW_PINS_CLI_SOURCES})
target_link_libraries(pins PRIVATE PkgConfig::GIO PkgConfig::JSON_GLIB)
set_target_properties(pins PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/bin")
cproject_target_defaults(pins)

set(typelib "${CMAKE_CURRENT_BINARY_DIR}/WindowPinsNative-1.0.typelib")
set(gir "${CMAKE_CURRENT_SOURCE_DIR}/cmake/WindowPinsNative-1.0.gir")
add_custom_command(
    OUTPUT "${typelib}"
    COMMAND "${GI_COMPILE_REPOSITORY}" "--includedir=${GI_GIR_DIR}"
            "--includedir=${GI_GLIB_GIR_DIR}"
            --output "${typelib}" "${gir}"
    DEPENDS "${gir}"
    VERBATIM
)
add_custom_target(window-pins-typelib ALL DEPENDS "${typelib}")

if(FLOE_PACKAGE_DEB)
    include(cmake/Packaging.cmake)
else()
    install(TARGETS pins window-pins-native RUNTIME DESTINATION . LIBRARY DESTINATION .)
    install(FILES "${typelib}" DESTINATION .)
endif()

if(PROJECT_IS_TOP_LEVEL)
    include(CTest)
    if(BUILD_TESTING)
        include(cmake/Tests.cmake)
    endif()
endif()
