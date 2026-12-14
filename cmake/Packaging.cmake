include(GNUInstallDirs)

set(extension_source "${PROJECT_SOURCE_DIR}/window-pins@local")
set(extension_destination "${CMAKE_INSTALL_DATADIR}/gnome-shell/extensions/window-pins@local")
set(schema_source "${extension_source}/schemas")
set(schema_output "${CMAKE_CURRENT_BINARY_DIR}/package-schemas")
find_program(GLIB_COMPILE_SCHEMAS glib-compile-schemas REQUIRED)

# 随包分发扩展自己的 GSettings 缓存，避免在安装器中修改用户会话。
add_custom_command(
    OUTPUT "${schema_output}/gschemas.compiled"
    COMMAND "${CMAKE_COMMAND}" -E make_directory "${schema_output}"
    COMMAND "${GLIB_COMPILE_SCHEMAS}" --strict "--targetdir=${schema_output}" "${schema_source}"
    DEPENDS "${schema_source}/org.gnome.shell.extensions.window-pins.gschema.xml"
    VERBATIM
)
add_custom_target(floe-package-schemas ALL DEPENDS "${schema_output}/gschemas.compiled")

install(TARGETS pins RUNTIME DESTINATION "${CMAKE_INSTALL_BINDIR}")
install(TARGETS window-pins-native LIBRARY DESTINATION "${extension_destination}")
install(DIRECTORY "${extension_source}/" DESTINATION "${extension_destination}"
        FILES_MATCHING PATTERN "*.js" PATTERN "metadata.json" PATTERN "*.css" PATTERN "*.svg"
                       PATTERN "*.gschema.xml")
install(FILES "${typelib}" DESTINATION "${extension_destination}")
install(FILES "${schema_output}/gschemas.compiled" DESTINATION "${extension_destination}/schemas")
install(PROGRAMS scripts/floe.sh DESTINATION "${CMAKE_INSTALL_BINDIR}" RENAME floe)
install(PROGRAMS scripts/reset-settings.sh
        DESTINATION "${CMAKE_INSTALL_BINDIR}" RENAME floe-reset-settings)
install(FILES packaging/org.floe.WindowPins.desktop DESTINATION "${CMAKE_INSTALL_DATADIR}/applications")
install(FILES packaging/org.floe.WindowPins.svg
        DESTINATION "${CMAKE_INSTALL_DATADIR}/icons/hicolor/scalable/apps")
install(FILES LICENSE DESTINATION "${CMAKE_INSTALL_DATADIR}/doc/floe" RENAME copyright)

set(CPACK_GENERATOR DEB)
set(CPACK_PACKAGE_NAME "floe")
set(CPACK_PACKAGE_CONTACT "Floe contributors")
set(CPACK_PACKAGE_DESCRIPTION_SUMMARY "Keep windows above others in GNOME")
set(CPACK_PACKAGING_INSTALL_PREFIX "/usr")
set(CPACK_INSTALL_DEFAULT_DIRECTORY_PERMISSIONS
    OWNER_READ OWNER_WRITE OWNER_EXECUTE GROUP_READ GROUP_EXECUTE WORLD_READ WORLD_EXECUTE)
set(CPACK_DEBIAN_FILE_NAME DEB-DEFAULT)
set(CPACK_DEBIAN_PACKAGE_SECTION "x11")
set(CPACK_DEBIAN_PACKAGE_DEPENDS "gnome-shell (>= 50~), gnome-shell (<< 51~), gjs, libglib2.0-bin")
# 从旧测试包迁移时，由 APT 接管相同的安装路径。
set(CPACK_DEBIAN_PACKAGE_CONFLICTS "floe-window-pins")
set(CPACK_DEBIAN_PACKAGE_REPLACES "floe-window-pins")
set(CPACK_DEBIAN_PACKAGE_SHLIBDEPS ON)
include(CPack)
