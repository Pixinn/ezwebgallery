cmake_minimum_required(VERSION 3.26)

# The oldest macOS EZWebGallery runs on: for the compiler, and in the bundle's Info.plist. Without it,
# the executable would require the version of the Mac it is built on. Ignored on the other platforms.
set(CMAKE_OSX_DEPLOYMENT_TARGET 15.0)

project(EZWebGallery VERSION 1.00 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Dependencies, installed by Conan (see conanfile.py and configure.ps1 / configure.sh)
find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets Xml Svg WebEngineWidgets)
find_package(imagemagick REQUIRED CONFIG)  # Conan Center's, or recipes/imagemagick-windows

set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTOUIC ON)
set(CMAKE_AUTORCC ON)
# Some headers outside src/ui include the uic headers (ui_*.h) of the forms in src/ui
set(CMAKE_AUTOUIC_SEARCH_PATHS src/ui)

option(EZWG_BUILD_DESIGNER_PLUGIN "Build the Qt Designer plugin of EZWebGallery's custom widgets" OFF)


# ---- Sources ----------------------------------------------------------------------------------

set(CORE_SRC
    src/main.cpp
    src/CCaption.cpp                    src/CCaption.h
    src/CCaptionManager.cpp             src/CCaptionManager.h
    src/CCss.cpp                        src/CCss.h
    src/CPhoto.cpp                      src/CPhoto.h
    src/CPhotoDatabase.cpp              src/CPhotoDatabase.h
    src/CPhotoFeederDirectory.cpp       src/CPhotoFeederDirectory.h
    src/CPhotoProperties.cpp            src/CPhotoProperties.h
    src/CProjectParameters.cpp          src/CProjectParameters.h
    src/CSkinParameters.cpp             src/CSkinParameters.h
    src/CTaggedString.cpp               src/CTaggedString.h
    src/CThumbnailLoader.cpp            src/CThumbnailLoader.h
    src/Json.cpp                        src/Json.h
    src/IParameters.h
    src/IPhotoFeeder.h
)
set(GENERATION_SRC
    src/generation/CDirChecker.cpp              src/generation/CDirChecker.h
    src/generation/CGalleryGenerator.cpp        src/generation/CGalleryGenerator.h
    src/generation/CGalleryGeneratorFeeder.cpp  src/generation/CGalleryGeneratorFeeder.h
    src/generation/CPhotoProcessor.cpp          src/generation/CPhotoProcessor.h
    src/generation/CToolbar.cpp                 src/generation/CToolbar.h
)
set(GLOBAL_SRC
    src/global/CError.cpp               src/global/CError.h
    src/global/CLogger.cpp              src/global/CLogger.h
    src/global/CMessage.cpp             src/global/CMessage.h
    src/global/CPlatform.cpp            src/global/CPlatform.h
    src/global/CWarning.cpp             src/global/CWarning.h
    src/global/GlobalDefinitions.h
    src/global/IMessage.h
)
set(UI_SRC
    src/ui/CLanguageManager.cpp         src/ui/CLanguageManager.h
    src/ui/CPhotosListView.h
    src/ui/CTerminalUi.cpp              src/ui/CTerminalUi.h
    src/ui/IUserInterface.h
    src/ui/mainwin.cpp                  src/ui/mainwin.h            src/ui/mainwin.ui
    src/ui/WinConfigure.cpp             src/ui/WinConfigure.h       src/ui/WinConfigure.ui
    src/ui/WinHelp.cpp                  src/ui/WinHelp.h
    src/ui/WinPreview.cpp               src/ui/WinPreview.h         src/ui/WinPreview.ui
    src/ui/WinSkinDesigner.cpp          src/ui/WinSkinDesigner.h    src/ui/WinSkinDesigner.ui
)
set(WIDGETS_SRC
    src/widgets/CColorPicker.cpp        src/widgets/CColorPicker.h
    src/widgets/CImagePicker.cpp        src/widgets/CImagePicker.h
)
set(RESOURCES_SRC
    src/resources/GalleryDesigner.qrc
)
if(WIN32)
    list(APPEND RESOURCES_SRC src/resources/win32/GalleryDesigner.rc)
elseif(APPLE)
    # The bundle's icon, copied to EZWebGallery.app/Contents/Resources
    set(EZWG_ICNS src/resources/macos/EZWebGallery.icns)
    set_source_files_properties(${EZWG_ICNS} PROPERTIES MACOSX_PACKAGE_LOCATION Resources)
    list(APPEND RESOURCES_SRC ${EZWG_ICNS})
    # Objective-C++, compiled by the C++ compiler
    list(APPEND UI_SRC src/ui/MacAppMenu.mm src/ui/MacAppMenu.h)
    set_source_files_properties(src/ui/MacAppMenu.mm PROPERTIES COMPILE_OPTIONS -fobjc-arc)
endif()

source_group(""            FILES ${CORE_SRC})
source_group(generation    FILES ${GENERATION_SRC})
source_group(global        FILES ${GLOBAL_SRC})
source_group(ui            FILES ${UI_SRC})
source_group(widgets       FILES ${WIDGETS_SRC})
source_group(resources     FILES ${RESOURCES_SRC})


# ---- Executable -------------------------------------------------------------------------------

add_executable(EZWebGallery WIN32 MACOSX_BUNDLE
    ${CORE_SRC} ${GENERATION_SRC} ${GLOBAL_SRC} ${UI_SRC} ${WIDGETS_SRC}
    ${RESOURCES_SRC}
)
if(UNIX AND NOT APPLE)
    set_target_properties(EZWebGallery PROPERTIES OUTPUT_NAME ezwebgallery)
endif()
if(APPLE)
    # EZWebGallery.app: cmake/macos/Info.plist.in, filled in with these properties
    set_target_properties(EZWebGallery PROPERTIES
        MACOSX_BUNDLE_INFO_PLIST ${CMAKE_CURRENT_SOURCE_DIR}/cmake/macos/Info.plist.in
        MACOSX_BUNDLE_BUNDLE_NAME EZWebGallery
        MACOSX_BUNDLE_GUI_IDENTIFIER info.xtof.EZWebGallery
        MACOSX_BUNDLE_ICON_FILE EZWebGallery.icns
        MACOSX_BUNDLE_SHORT_VERSION_STRING ${PROJECT_VERSION}
        MACOSX_BUNDLE_BUNDLE_VERSION ${PROJECT_VERSION}
        MACOSX_BUNDLE_COPYRIGHT "Copyright (C) 2010-2027 Christophe Meneboeuf. GNU GPL v3.")
    # The bundle is a folder: linking the executable inside does not change its date, the one Finder displays
    add_custom_command(TARGET EZWebGallery POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E touch $<TARGET_BUNDLE_DIR:EZWebGallery>
        VERBATIM)
endif()

# builddate.h, rewritten when the day changes (cmake/BuildDate.cmake)
set(EZWG_GENERATED_DIR "${CMAKE_CURRENT_BINARY_DIR}/generated")
add_custom_target(ezwg_builddate
    COMMAND ${CMAKE_COMMAND} -DOUTPUT=${EZWG_GENERATED_DIR}/builddate.h
            -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/BuildDate.cmake
    BYPRODUCTS ${EZWG_GENERATED_DIR}/builddate.h
    COMMENT "Updating builddate.h")
add_dependencies(EZWebGallery ezwg_builddate)

# buildcommit.h, rewritten when the git commit changes (cmake/BuildCommit.cmake)
find_package(Git QUIET)
add_custom_target(ezwg_buildcommit
    COMMAND ${CMAKE_COMMAND} -DSOURCE_DIR=${CMAKE_CURRENT_SOURCE_DIR} -DGIT=${GIT_EXECUTABLE}
            -DOUTPUT=${EZWG_GENERATED_DIR}/buildcommit.h
            -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/BuildCommit.cmake
    BYPRODUCTS ${EZWG_GENERATED_DIR}/buildcommit.h
    COMMENT "Updating buildcommit.h"
    VERBATIM)
add_dependencies(EZWebGallery ezwg_buildcommit)

# The generated headers first: a src/builddate.h left by the former Visual Studio build must not be used
target_include_directories(EZWebGallery PRIVATE
    ${EZWG_GENERATED_DIR}
    src
    src/generation
    src/widgets
    src/ui
    src/global
)

# The help, in the resources: qrc:/help/index.html, and qrc:/help/fr/index.html in French. Every file of the folder help, images included.
file(GLOB EZWG_HELP_FILES CONFIGURE_DEPENDS
    RELATIVE ${CMAKE_CURRENT_SOURCE_DIR}/help
    help/*.html help/*.css help/images/* help/fr/*.html)
list(TRANSFORM EZWG_HELP_FILES PREPEND help/)
qt_add_resources(EZWebGallery "help" PREFIX "/help" BASE help FILES ${EZWG_HELP_FILES})

target_link_libraries(EZWebGallery PRIVATE
    Qt6::Core Qt6::Gui Qt6::Widgets Qt6::Xml Qt6::Svg Qt6::WebEngineWidgets
    imagemagick::Magick++
)
if(APPLE)
    target_link_libraries(EZWebGallery PRIVATE "-framework AppKit")
    # Several dependencies need the same static libraries: harmless, but Xcode 15 and later warn about it
    include(CheckLinkerFlag)
    check_linker_flag(CXX "-Wl,-no_warn_duplicate_libraries" EZWG_HAS_NO_WARN_DUPLICATE_LIBRARIES)
    if(EZWG_HAS_NO_WARN_DUPLICATE_LIBRARIES)
        target_link_options(EZWebGallery PRIVATE "-Wl,-no_warn_duplicate_libraries")
    endif()
endif()

if(MSVC)
    target_compile_definitions(EZWebGallery PRIVATE UNICODE _UNICODE _SCL_SECURE_NO_WARNINGS)
    # Visual Studio starts the app from its build directory, where data and skins are staged
    set_property(DIRECTORY PROPERTY VS_STARTUP_PROJECT EZWebGallery)
endif()


# ---- Gallery data: minified javascript --------------------------------------------------------
# The gallery's scripts are concatenated and minified with Google's Closure Compiler, as
# scripts/compress_javascript.bat used to do.

# JAVA_HOME and the PATH first, skipping the versions that are too old. FindJava alone is not
# enough: on macOS it prefers the JDK registered in /Library/Java, even an old one, to the PATH's.
function(ezwg_check_java result java)
    execute_process(COMMAND "${java}" -version OUTPUT_VARIABLE out ERROR_VARIABLE out RESULT_VARIABLE status)
    # "1.8.0_102" up to Java 8, then "11.0.2", "27"...
    if(NOT status EQUAL 0 OR NOT out MATCHES "version \"([0-9]+)" OR CMAKE_MATCH_1 LESS 11)
        set(${result} FALSE PARENT_SCOPE)
    endif()
endfunction()
find_program(EZWG_JAVA_EXECUTABLE java HINTS ENV JAVA_HOME PATH_SUFFIXES bin
             VALIDATOR ezwg_check_java DOC "Java 11 or later, to run Closure Compiler")
if(NOT EZWG_JAVA_EXECUTABLE)
    find_package(Java 11 COMPONENTS Runtime)
    if(NOT Java_FOUND)
        message(FATAL_ERROR "Java 11 or later is required to minify the gallery's javascript (tools/closure). "
                            "Set JAVA_HOME, or -DEZWG_JAVA_EXECUTABLE=<path to java>")
    endif()
    set(EZWG_JAVA_EXECUTABLE "${Java_JAVA_EXECUTABLE}")
endif()
message(STATUS "Java for Closure Compiler: ${EZWG_JAVA_EXECUTABLE}")
# Closure Compiler uses sun.misc.Unsafe, which the recent Java versions warn about. The older ones do not
# know this option, and would refuse to start.
set(EZWG_JAVA_OPTIONS --sun-misc-unsafe-memory-access=allow)
execute_process(COMMAND "${EZWG_JAVA_EXECUTABLE}" ${EZWG_JAVA_OPTIONS} -version
                RESULT_VARIABLE status OUTPUT_QUIET ERROR_QUIET)
if(NOT status EQUAL 0)
    set(EZWG_JAVA_OPTIONS)
endif()
# The newest release that runs on Java 11: the later ones require Java 21.
set(EZWG_CLOSURE_JAR "${CMAKE_CURRENT_SOURCE_DIR}/tools/closure/closure-compiler-v20240317.jar")

set(EZWG_JS_DIR "${CMAKE_CURRENT_SOURCE_DIR}/web/resources/javascript")
file(GLOB EZWG_JS_SOURCES CONFIGURE_DEPENDS "${EZWG_JS_DIR}/C*.js")
list(SORT EZWG_JS_SOURCES)
list(APPEND EZWG_JS_SOURCES "${EZWG_JS_DIR}/start.js")
set(EZWG_MINJS_DIR "${CMAKE_CURRENT_BINARY_DIR}/min-js")

set(closure_js_args)
foreach(js IN LISTS EZWG_JS_SOURCES)
    list(APPEND closure_js_args --js "${js}")
endforeach()
add_custom_command(
    OUTPUT ${EZWG_MINJS_DIR}/ezwg-min.js ${EZWG_MINJS_DIR}/ezwg-min.js.map
    COMMAND ${CMAKE_COMMAND} -E make_directory ${EZWG_MINJS_DIR}
    COMMAND ${EZWG_JAVA_EXECUTABLE} ${EZWG_JAVA_OPTIONS} -jar ${EZWG_CLOSURE_JAR}
            # The gallery targets current browsers: ES2017 in and out, nothing is transpiled
            --language_in=ECMASCRIPT_2017 --language_out=ECMASCRIPT_2017
            ${closure_js_args}
            --create_source_map ${EZWG_MINJS_DIR}/ezwg-min.js.map --source_map_format=V3
            --js_output_file ${EZWG_MINJS_DIR}/ezwg-min.js
    DEPENDS ${EZWG_JS_SOURCES} ${EZWG_CLOSURE_JAR}
    COMMENT "Minifying the gallery's javascript"
    VERBATIM)
add_custom_target(ezwg_minjs DEPENDS ${EZWG_MINJS_DIR}/ezwg-min.js)
add_dependencies(EZWebGallery ezwg_minjs)


# ---- Data and skins in the build tree ---------------------------------------------------------
# Where the executable finds them (CPlatform): next to it on Windows and Linux, in the bundle's
# Resources directory on macOS. A target of its own, run on every build: a POST_BUILD command only runs when
# the executable is linked, so a change in web/ or skins/ alone would not be staged.
# On macOS, Qt is not copied into the bundle, which uses it from the Conan cache (rpath): it only
# runs on the machine where it was built. scripts/make_dmg.sh makes a self-contained one.

if(APPLE)
    set(EZWG_STAGE_DIR $<TARGET_BUNDLE_CONTENT_DIR:EZWebGallery>/Resources)
else()
    set(EZWG_STAGE_DIR $<TARGET_FILE_DIR:EZWebGallery>)
endif()
add_custom_target(ezwg_stagedata
    COMMAND ${CMAKE_COMMAND} -DSOURCE_DIR=${CMAKE_CURRENT_SOURCE_DIR} -DMINJS_DIR=${EZWG_MINJS_DIR}
            -DDEST=${EZWG_STAGE_DIR} -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/StageData.cmake
    COMMENT "Staging data and skins"
    VERBATIM)
add_dependencies(ezwg_stagedata ezwg_minjs)
add_dependencies(EZWebGallery ezwg_stagedata)


# ---- Windows: a runnable build tree -----------------------------------------------------------
# The DLLs are staged next to the executable, as data and skins are above. The build directory is then
# a complete deployment, which install() copies.

if(WIN32)
    add_custom_command(TARGET EZWebGallery POST_BUILD
        COMMAND ${CMAKE_COMMAND} "-DDLL_DIRS=${EZWG_RUNTIME_DLL_DIRS}" -DMAGICK_DIR=${EZWG_MAGICK_BIN_DIR}
                -DDEST=$<TARGET_FILE_DIR:EZWebGallery> -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/StageRuntime.cmake
        # windeployqt deploys the Qt of the first qmake of the PATH: Conan's must come first, before
        # any other Qt installed on the machine
        COMMAND ${CMAKE_COMMAND} -E env --modify PATH=path_list_prepend:${EZWG_QT_BIN_DIR} --
                ${EZWG_QT_BIN_DIR}/windeployqt.exe --verbose 0 --no-compiler-runtime $<TARGET_FILE:EZWebGallery>
        COMMENT "Staging runtime libraries next to EZWebGallery"
        VERBATIM)
endif()


# ---- Installation -----------------------------------------------------------------------------

if(WIN32)
    # Everything flat in the prefix: what deployment/windows/Setup_EZWebGallery.nsi packages
    install(DIRECTORY $<TARGET_FILE_DIR:EZWebGallery>/ DESTINATION .
        PATTERN "*.pdb" EXCLUDE
        PATTERN "*.ilk" EXCLUDE
        PATTERN "*.exp" EXCLUDE
        PATTERN "*.lib" EXCLUDE)
elseif(APPLE)
    # The bundle, data and skins included. It still uses Qt and ImageMagick from the Conan cache.
    set_target_properties(EZWebGallery PROPERTIES INSTALL_RPATH_USE_LINK_PATH ON)
    install(TARGETS EZWebGallery BUNDLE DESTINATION .)
else()
    # The layout CPlatform expects: /usr/share/ezwebgallery/{data,skins}. Install with --prefix /usr.
    include(GNUInstallDirs)
    set_target_properties(EZWebGallery PROPERTIES INSTALL_RPATH_USE_LINK_PATH ON)
    set(share_dir ${CMAKE_INSTALL_DATADIR}/ezwebgallery)
    install(TARGETS EZWebGallery RUNTIME DESTINATION ${CMAKE_INSTALL_BINDIR})
    install(DIRECTORY web/ DESTINATION ${share_dir}/data
        REGEX "/resources/javascript/[^/]+\\.js$" EXCLUDE
        PATTERN ".DS_Store" EXCLUDE PATTERN "*.bak" EXCLUDE)
    install(FILES ${EZWG_MINJS_DIR}/ezwg-min.js ${EZWG_MINJS_DIR}/ezwg-min.js.map
        DESTINATION ${share_dir}/data/resources/javascript)
    install(DIRECTORY skins/ DESTINATION ${share_dir}/skins PATTERN "Thumbs.db" EXCLUDE)
    install(FILES deployment/linux/ezwebgallery-256px.png DESTINATION ${share_dir})
    install(FILES deployment/linux/ezwebgallery.desktop DESTINATION ${CMAKE_INSTALL_DATADIR}/applications)
endif()


# ---- Optional: Qt Designer plugin for the custom widgets (CColorPicker, CImagePicker) ---------

if(EZWG_BUILD_DESIGNER_PLUGIN)
    find_package(Qt6 REQUIRED COMPONENTS UiPlugin)
    add_library(EzwWidgets MODULE
        src/widgets/EZWWidgets.cpp          src/widgets/EZWWidgets.h
        src/widgets/CColorPickerPlugin.cpp  src/widgets/CColorPickerPlugin.h
        src/widgets/CImagePickerPlugin.cpp  src/widgets/CImagePickerPlugin.h
        src/widgets/CColorPicker.cpp        src/widgets/CColorPicker.h
        src/widgets/CImagePicker.cpp        src/widgets/CImagePicker.h
        src/widgets/icons.qrc
    )
    target_include_directories(EzwWidgets PRIVATE src/widgets)
    target_link_libraries(EzwWidgets PRIVATE Qt6::Widgets Qt6::UiPlugin)
    # Copy the plugin into <Qt>/plugins/designer to use it in Qt Designer
endif()
