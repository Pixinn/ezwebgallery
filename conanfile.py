# Dependencies of EZWebGallery: Qt 6 and ImageMagick 7 (Magick++).
#
# - Qt 6.11 comes from Conan Center. The preview window embeds a QWebEngineView, so QtWebEngine
#   is built, which requires QtDeclarative, QtShaderTools and QtWebChannel. Building it takes hours
#   the first time and requires Python 3 with html5lib first in the PATH (see the configure scripts:
#   a virtual environment). Node.js, gperf, bison and flex come from Conan.
# - ImageMagick 7 (Q16, HDRI): on Linux and macOS, Conan Center's imagemagick with its default
#   options (HEIC included), plus WebP. Its dependencies are prebuilt; ImageMagick itself is built once by Conan when its
#   prebuilt binaries do not match the current dependency versions (--build=missing). Requires
#   Conan >= 2.18 (Conan Center's current recipes). Its recipe does not support Windows: there, the
#   local recipe recipes/imagemagick-windows repackages the official prebuilt binaries of the same
#   version. The configure script exports it to the Conan cache before installing.
#
# Only EZWebGallery itself is ever built in Debug: its dependencies are always Release builds,
# so the Debug configuration reuses them instead of building Qt WebEngine a second time. The
# configure scripts do it with "-s build_type=Release -s &:build_type=Debug". On Windows the
# Debug build also uses the release CRT (/MD, "&:compiler.runtime_type=Release"), because the
# prebuilt ImageMagick DLLs pass std::string across their interface.

import os

from conan import ConanFile
from conan.tools.cmake import CMakeToolchain, cmake_layout


class EZWebGallery(ConanFile):
    settings = "os", "compiler", "build_type", "arch"
    generators = "CMakeDeps"

    default_options = {
        "qt/*:shared": True,
        "qt/*:gui": True,
        "qt/*:widgets": True,
        "qt/*:qtsvg": True,          # The application icon is an SVG
        "qt/*:with_libjpeg": "libjpeg", # JPEG image plugin: QImage loads/saves photos (off by default in Qt 6)
        "qt/*:qttools": True,        # windeployqt, Qt Designer library for the optional plugin, lrelease
        "qt/*:qttranslations": True, # Qt's own translations, deployed by windeployqt
        "qt/*:qtwebengine": True,    # Gallery preview
        "qt/*:qtdeclarative": True,  # Required by qtwebengine
        "qt/*:qtshadertools": True,  # Required by qtwebengine (Qt Quick)
        "qt/*:qtwebchannel": True,   # Required by qtwebengine
        "qt/*:qtpositioning": False, # Optional for qtwebengine: geolocation is not used
        # Not used by EZWebGallery: not built
        "qt/*:with_mysql": False,
        "qt/*:with_pq": False,
        "qt/*:with_odbc": False,
        "qt/*:with_sqlite3": False,
        "qt/*:openssl": True,        # Kept: QtNetwork / WebEngine use it for HTTPS
        "imagemagick/*:with_webp": True, # The generated photos are in WebP (off by default)
    }

    def configure(self):
        if self.settings.os == "Linux":
            self.options["qt"].with_dbus = True  # Required by qtwebengine on Linux
            # Required by qtwebengine on Linux: Conan Center's nss only builds as a shared library
            self.options["nss"].shared = True
            self.options["nspr"].shared = True
            # nss, the only user of sqlite3, links it without libm, which these functions need
            self.options["sqlite3"].enable_math_functions = False

    def requirements(self):
        # 6.11: its QtWebEngine finds Xcode 26's Metal toolchain, a separate download since Xcode 26
        # (6.8.5's Chromium calls metal and metallib at a fixed path in Xcode, where they are not).
        # Not 6.12: Conan Center's recipe no longer builds QtWebEngine from 6.12.
        self.requires("qt/[~6.11]")
        if self.settings.os == "Windows":
            self.requires("imagemagick-windows/7.1.2-35")
        else:
            self.requires("imagemagick/7.1.2.35")
        if self.settings.os == "Linux":
            # Conan Center's qt asks for 2022.2, and libxft (imagemagick's pango) for 2024.1
            self.requires("xorg-proto/2024.1", override=True)

    def layout(self):
        cmake_layout(self)

    def generate(self):
        toolchain = CMakeToolchain(self)
        # Where windeployqt is, to stage Qt's runtime (plugins, QtWebEngineProcess...) next to the exe
        qt_folder = self.dependencies["qt"].package_folder
        toolchain.cache_variables["EZWG_QT_BIN_DIR"] = os.path.join(qt_folder, "bin").replace("\\", "/")
        if self.settings.os == "Windows":
            # The DLLs of every dependency, to copy next to the exe (cmake/StageRuntime.cmake).
            # Except Qt's: windeployqt copies those the exe uses.
            dll_dirs = []
            for require, dependency in self.dependencies.host.items():
                if require.ref.name == "qt":
                    continue
                for bindir in dependency.cpp_info.aggregated_components().bindirs:
                    if os.path.isdir(bindir) and bindir not in dll_dirs:
                        dll_dirs.append(bindir)
            toolchain.cache_variables["EZWG_RUNTIME_DLL_DIRS"] = "|".join(d.replace("\\", "/") for d in dll_dirs)
            # ImageMagick's configuration files are copied next to the exe as well
            im_folder = self.dependencies["imagemagick-windows"].package_folder
            toolchain.cache_variables["EZWG_MAGICK_BIN_DIR"] = os.path.join(im_folder, "bin").replace("\\", "/")
        toolchain.generate()
