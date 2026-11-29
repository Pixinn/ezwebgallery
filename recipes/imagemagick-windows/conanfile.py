# ImageMagick 7 (Magick++) on Windows.
#
# Conan Center's imagemagick recipe does not support Windows (it builds with autotools and its
# validate() refuses Windows). On Linux and macOS EZWebGallery uses it, prebuilt; on Windows this
# recipe repackages the official prebuilt x64 DLL distribution of the same version (Q16, HDRI,
# like Conan Center's default options). Nothing is compiled.
#
# The Inno Setup installer is unpacked with innoextract, never run, so nothing touches the
# registry or the PATH. innoextract 1.9 is C++14 only, so give its build context that standard:
#     conan create recipes/imagemagick-windows -s:b "innoextract/*:compiler.cppstd=14" --build=missing
# These binaries are Release builds using the release CRT (/MD): a consumer has to use /MD too,
# whatever its own build type (see the root conanfile.py).
#
# The CMake names are Conan Center's (find_package(imagemagick), imagemagick::Magick++), so the
# consumer's CMake is the same on every platform.

import os

from conan import ConanFile
from conan.errors import ConanInvalidConfiguration
from conan.tools.files import copy, download

required_conan_version = ">=2.0"


class ImageMagickWindowsConan(ConanFile):
    name = "imagemagick-windows"
    version = "7.1.2-35"
    description = "ImageMagick 7 (Magick++), official prebuilt Windows x64 binaries, Q16 HDRI"
    license = "ImageMagick"
    homepage = "https://imagemagick.org"
    topics = ("imagemagick", "magick++", "images")
    package_type = "shared-library"
    settings = "os", "arch", "compiler", "build_type"

    _flavour = "Q16-HDRI"

    def validate(self):
        if self.settings.os != "Windows" or self.settings.arch != "x86_64":
            raise ConanInvalidConfiguration("Windows x86_64 only: elsewhere, use Conan Center's imagemagick")

    def package_id(self):
        # Prebuilt binaries: they do not depend on how the consumer is compiled.
        del self.info.settings.compiler
        del self.info.settings.build_type

    def build_requirements(self):
        self.tool_requires("innoextract/1.9.0")

    def build(self):
        source = self.conan_data["sources"][self.version][self._flavour]
        installer = os.path.join(self.build_folder, "imagemagick-setup.exe")
        download(self, source["url"], installer, sha256=source["sha256"])
        # Every component is extracted under "app", the installer's {app} directory.
        self.run(f'innoextract --silent --collisions=overwrite --output-dir extracted "{installer}"')

    def package(self):
        app = os.path.join(self.build_folder, "extracted", "app")
        # MagickCore/magick-baseconfig.h defines the quantum depth and HDRI; method-attribute.h
        # selects the DLL imports from /MD (_DLL): no define is needed.
        copy(self, "*", os.path.join(app, "include"), os.path.join(self.package_folder, "include"))
        copy(self, "CORE_RL_*.lib", os.path.join(app, "lib"), os.path.join(self.package_folder, "lib"))
        # The DLLs, the coders and filters (modules/, loaded at run time: ImageMagick looks for them
        # next to the executable) and the configuration files all go to bin, to be copied next to
        # the application. Not the Visual C++ runtime the installer bundles (msvcp140*,
        # vcruntime140*, vcomp140 for OpenMP, mfc140u...): older than an up to date system's, it
        # would shadow it next to the application. The Visual C++ Redistributable provides it.
        not_ours = ("uninstall/*", "PerlMagick/*", "Magick++_Demo/*", "www/*", "images/*")
        copy(self, "*.dll", app, os.path.join(self.package_folder, "bin"), keep_path=False,
             excludes=not_ours + ("msvcp140*", "vcruntime140*", "vcomp140*", "vccorlib140*",
                                  "concrt140*", "mfc140*", "mfcm140*"))
        copy(self, "*.xml", app, os.path.join(self.package_folder, "bin"), keep_path=False,
             excludes=not_ours)
        copy(self, "License.txt", app, os.path.join(self.package_folder, "licenses"))
        copy(self, "NOTICE.txt", app, os.path.join(self.package_folder, "licenses"))

    def package_info(self):
        self.cpp_info.set_property("cmake_file_name", "imagemagick")
        self.cpp_info.set_property("cmake_target_name", "imagemagick::imagemagick")
        magick = self.cpp_info.components["Magick++"]
        magick.set_property("cmake_target_name", "imagemagick::Magick++")
        magick.libs = sorted(f[:-4] for f in os.listdir(os.path.join(self.package_folder, "lib"))
                             if f.endswith(".lib"))
        magick.includedirs = ["include"]
        magick.bindirs = ["bin"]
        # So that programs run through Conan's run environment (test_package) find the coders and
        # the configuration files. EZWebGallery sets the same variables itself (CPlatform).
        bin_dir = os.path.join(self.package_folder, "bin")
        self.runenv_info.define_path("MAGICK_CODER_MODULE_PATH", bin_dir)
        self.runenv_info.define_path("MAGICK_CODER_FILTER_PATH", bin_dir)
        self.runenv_info.define_path("MAGICK_CONFIGURE_PATH", bin_dir)
