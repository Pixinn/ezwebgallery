# ImageMagick 6 (Magick++), which Conan Center no longer offers: it only has ImageMagick 7.
#
# Nothing is compiled here:
#  - Windows: the official prebuilt x64 DLL distribution (Q16, non HDRI) is repackaged. Its Inno
#    Setup installer is unpacked with innoextract, never run, so nothing touches the registry or
#    the PATH. innoextract 1.9 is C++14 only, so give its build context that standard:
#        conan create recipes/imagemagick6 -s:b "innoextract/*:compiler.cppstd=14" --build=missing
#    These binaries are Release builds using the release CRT (/MD): a consumer has to use /MD too,
#    whatever its own build type (see the root conanfile.py).
#  - Linux and macOS: the system Magick++ 6 is used, found with pkg-config. On Debian/Ubuntu it is
#    installed with -c tools.system.package_manager:mode=install (libmagick++-6.q16-dev).

import os

from conan import ConanFile
from conan.errors import ConanInvalidConfiguration
from conan.tools.files import copy, download
from conan.tools.gnu import PkgConfig
from conan.tools.system.package_manager import Apt, Brew, Dnf

required_conan_version = ">=2.0"


class ImageMagick6Conan(ConanFile):
    name = "imagemagick6"
    version = "6.9.13-61"
    description = "Magick++, the C++ API of ImageMagick 6 (prebuilt on Windows, system package elsewhere)"
    license = "ImageMagick"
    homepage = "https://legacy.imagemagick.org"
    topics = ("imagemagick", "magick++", "images")
    package_type = "shared-library"
    settings = "os", "arch", "compiler", "build_type"

    _quantum = "Q16"

    def _is_windows(self):
        return self.settings.os == "Windows"

    def validate(self):
        if self._is_windows() and self.settings.arch != "x86_64":
            raise ConanInvalidConfiguration("Only the x86_64 Windows binaries of ImageMagick 6 are packaged")

    def package_id(self):
        # Prebuilt or system binaries: they do not depend on how the consumer is compiled.
        del self.info.settings.compiler
        del self.info.settings.build_type

    def build_requirements(self):
        if self._is_windows():
            self.tool_requires("innoextract/1.9.0")

    def system_requirements(self):
        Apt(self).install(["libmagick++-6.q16-dev"], update=True, check=True)
        Dnf(self).install(["ImageMagick-c++-devel"], update=True, check=True)
        Brew(self).install(["imagemagick@6"], update=True, check=True)

    def build(self):
        if not self._is_windows():
            return
        source = self.conan_data["sources"][self.version][self._quantum]
        installer = os.path.join(self.build_folder, "imagemagick-setup.exe")
        download(self, source["url"], installer, sha256=source["sha256"])
        # Every component is extracted under "app", the installer's {app} directory.
        self.run(f'innoextract --silent --collisions=overwrite --output-dir extracted "{installer}"')

    def package(self):
        if not self._is_windows():
            return
        app = os.path.join(self.build_folder, "extracted", "app")
        copy(self, "*", os.path.join(app, "include"), os.path.join(self.package_folder, "include"))
        copy(self, "CORE_RL_*.lib", os.path.join(app, "lib"), os.path.join(self.package_folder, "lib"))
        # The DLLs, the coders and filters (loaded at run time, ImageMagick looks for them next to
        # the executable) and the configuration files all go to bin, to be copied next to the app.
        # Not the Visual C++ runtime the installer bundles (msvcp140, vcruntime140, vcomp140 for
        # OpenMP, mfc140...): older than an up to date system's, it would shadow it next to the
        # application. The Visual C++ Redistributable provides it.
        copy(self, "*.dll", app, os.path.join(self.package_folder, "bin"), keep_path=False,
             excludes=("uninstall/*", "msvcp140*", "vcruntime140*", "vcomp140*", "vccorlib140*",
                       "concrt140*", "mfc140*", "mfcm140*"))
        copy(self, "*.xml", app, os.path.join(self.package_folder, "bin"), keep_path=False,
             excludes=("www/*", "uninstall/*", "images/*"))
        copy(self, "LICENSE.txt", app, os.path.join(self.package_folder, "licenses"))
        copy(self, "NOTICE.txt", app, os.path.join(self.package_folder, "licenses"))

    def package_info(self):
        self.cpp_info.set_property("cmake_file_name", "ImageMagick6")
        self.cpp_info.set_property("cmake_target_name", "ImageMagick6::Magick++")
        if self._is_windows():
            libs = sorted(f[:-4] for f in os.listdir(os.path.join(self.package_folder, "lib")) if f.endswith(".lib"))
            self.cpp_info.libs = libs
            self.cpp_info.includedirs = ["include"]
            self.cpp_info.bindirs = ["bin"]
            # So that programs run through Conan's run environment (test_package) find the coders.
            bin_dir = os.path.join(self.package_folder, "bin")
            self.runenv_info.define_path("MAGICK_CODER_MODULE_PATH", bin_dir)
            self.runenv_info.define_path("MAGICK_CODER_FILTER_PATH", bin_dir)
            self.runenv_info.define_path("MAGICK_CONFIGURE_PATH", bin_dir)
        else:
            self.cpp_info.includedirs = []
            self.cpp_info.libdirs = []
            self.cpp_info.bindirs = []
            pkg_name = "Magick++-6.Q16" if self.settings.os == "Linux" else "Magick++"
            PkgConfig(self, pkg_name).fill_cpp_info(self.cpp_info, is_system=True)
