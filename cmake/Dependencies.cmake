find_package(PkgConfig REQUIRED)
pkg_check_modules(GIO REQUIRED IMPORTED_TARGET gio-2.0>=2.70)
pkg_check_modules(JSON_GLIB REQUIRED IMPORTED_TARGET json-glib-1.0)
find_program(GI_COMPILE_REPOSITORY NAMES gi-compile-repository g-ir-compiler REQUIRED)
find_path(GI_GIR_DIR Gio-2.0.gir HINTS "${GIO_PREFIX}/share/gir-1.0"
          PATHS "/usr/share/gir-1.0" "/usr/local/share/gir-1.0" REQUIRED)
# Ubuntu 的 GLib GIR 位于多架构目录，而 Gio GIR 位于共享目录。
find_path(GI_GLIB_GIR_DIR GLib-2.0.gir
          HINTS "${GIO_LIBDIR}/gir-1.0" "${GI_GIR_DIR}"
          PATHS "/usr/lib/${CMAKE_LIBRARY_ARCHITECTURE}/gir-1.0" REQUIRED)
