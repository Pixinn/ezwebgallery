
# Building EZWebGallery

EZWebGallery is built with **CMake**. Its dependencies, **Qt 6.11** (with QtWebEngine) and
**ImageMagick 7** (Magick++), are installed with **Conan 2**. Nothing has to be installed by hand
or found through environment variables (`QTDIR`, `MAGICK_HOME`): the former qmake project and
Visual Studio solution are no longer used.

The build always goes through the same three steps:

1. **configure** (`configure.ps1` or `configure.sh`): Conan installs the dependencies, for Debug
   and Release, and writes the CMake presets (`CMakeUserPresets.json`);
2. **CMake configure** (`cmake --preset ...`): generates the project in `build/<platform>/build`;
3. **build** (`cmake --build --preset ...`).

Everything is generated in `build/<platform>` (`windows`, `linux` or `macos`), which can be
deleted at any time: the dependencies stay in the Conan cache.

## Prerequisites

* **Conan 2** (≥ 2.18 on Linux and macOS, for Conan Center's current recipes) and **CMake ≥ 3.26**
* A C++17 compiler: **Visual Studio 2022** (17.6 or later, with the **Windows 11 SDK 10.0.26100**
  or later, both required by QtWebEngine 6.11) on Windows, GCC (10 or later) or Clang on Linux,
  Xcode and Homebrew's LLVM on macOS (see below)
* A Conan profile that builds in **C++17**. Create it once with `conan profile detect`, then
  check `compiler.cppstd` in it (`conan profile path default`): Qt 6 requires `17` (or `gnu17`)
  at least, while Conan detects `14` for Visual Studio.
* **Java** 11 or later, to minify the gallery's javascript (Closure Compiler, in `tools/closure`)
* **Python 3** in the PATH (`python` on Windows, `python3` on Linux and macOS): Qt's WebEngine
  build scripts need it, with the `html5lib` module. The build scripts install html5lib
  themselves, in a virtual environment: nothing is installed in your Python. Node.js, gperf,
  bison and flex come from Conan.

Only the first build of Qt takes long (several hours); the other dependencies are prebuilt or
take minutes. ImageMagick 7.1.2 (Q16, HDRI):

* on Linux and macOS it is Conan Center's `imagemagick`. Its dependencies are prebuilt; Conan
  builds ImageMagick itself once (a few minutes) when its prebuilt binaries no longer match
  Conan Center's current dependency versions;
* on Windows, which Conan Center's recipe does not support, `recipes/imagemagick-windows`
  repackages the official prebuilt binaries of the same version (x64 DLLs, from ImageMagick's
  GitHub release). Nothing is compiled. `configure.ps1` exports this recipe to the Conan cache.

## Windows

```powershell
scripts/build_qt_windows.ps1          # Once: builds Qt with WebEngine (hours), see below
./configure.ps1                       # Conan: dependencies for Debug and Release
cmake --preset conan-default          # Generates build/windows/build/EZWebGallery.sln
cmake --build --preset conan-release  # or conan-debug
```

The executable is in `build/windows/build/Release` (or `Debug`), with everything it needs next to
it: Qt and ImageMagick's DLLs, the `data` and `skins` directories, staged after each build. It can
be run and debugged from there. To work in Visual Studio, open
`build/windows/build/EZWebGallery.sln` (EZWebGallery is its startup project); the
`ezwebgallery.sln` that Visual Studio may have left at the root of the repository is obsolete.

The Debug configuration only builds EZWebGallery itself in Debug: it uses the Release builds of Qt
and ImageMagick, and the release C runtime.

### Qt

Qt WebEngine cannot be built inside the Conan cache on Windows: the paths of Chromium's sources get
longer than the compiler accepts (260 characters). `scripts/build_qt_windows.ps1` builds Conan
Center's qt package, unchanged, from a short folder (`C:\qt6b`, or `-WorkDir <folder>`) and puts it
in the Conan cache, where `configure.ps1` finds it. Its Python virtual environment is in
`C:\qt6b\venv`. `-Jobs <n>` limits the number of parallel compilations (all the threads by default), to
use less memory.

Once the package is in the cache, `C:\qt6b` can be deleted: deleting `build/windows`, or a new
clone of the repository, does not rebuild Qt. Run the script again only when the Qt package
changes: a new Qt 6.11.x or recipe revision on Conan Center (`conanfile.py` asks for
`qt/[~6.11]`), other Qt options in `conanfile.py`. Otherwise `configure.ps1`, which does not find
the package, tries to build Qt in the cache, which fails after a long time. `-ExportOnly` puts an already built Qt (in
`C:\qt6b\b`) back in the cache without building it again.

### Release and installer

```powershell
scripts/prepare_release.ps1           # Optional: -Version x.yy, -DistDir <folder>, -Force
```

It builds the Release configuration and installs it in `../distribution/windows` (replaced only
with `-Force` if it already holds a release), then writes `deployment/windows/version.nsh`. The
installer is then built with [NSIS](https://nsis.sourceforge.io/Download): see
`deployment/windows/README.md`.

## Linux

```bash
./configure.sh                        # Conan: dependencies for Debug and Release (Qt: hours)
cmake --preset conan-release          # or conan-debug
cmake --build --preset conan-release
sudo cmake --install build/linux/build/Release --prefix /usr
```

`configure.sh` creates the Python virtual environment in `build/linux/venv` and builds Qt the first
time (hours), with `scripts/build_qt_linux.sh`. Qt's system requirements (X11, D-Bus... development
packages) are installed with the system package manager, through `sudo`. Tested on Ubuntu 24.04 (WSL2)
with GCC 13.

### Running on Linux

EZWebGallery needs the system's NSS library to run (not to build): QtWebEngine loads it. Without it,
EZWebGallery does not start (`libnspr4.so: cannot open shared object file`). Install it once:

```bash
sudo apt install libnss3              # Debian, Ubuntu. Fedora, Arch: nss. openSUSE: mozilla-nss
```

The executable runs from `build/linux/build/Release` (or `Debug`), where each build stages its `data`
and `skins`. Once installed, it reads them from `/usr/share/ezwebgallery`: install it with the `/usr`
prefix. `scripts/remove.sh` uninstalls it.

The installed binary uses the Qt libraries of the Conan cache, on the machine where it was built: it
cannot be copied to another one as is.

The Debian packaging in `debian/` has not been updated: it still describes the former qmake build.

### Qt on Linux

`scripts/build_qt_linux.sh` builds Conan Center's qt package in `~/.cache/ezwebgallery-qt` and puts it
in the Conan cache. `configure.sh` runs it; it does nothing when the package is already there. Built
directly by Conan, QtWebEngine fails to link after hours: GNU ld needs Conan Center's static
libraries in an order that Chromium does not follow. The script patches two lines of Qt's sources to
group them; the recipe is unchanged.

Chromium needs 2 to 3 GB of memory per parallel compilation: by default there is one per 3 GB of
available memory. `EZWG_JOBS=<n> ./configure.sh` sets another limit. Run `configure.sh` again to resume
an interrupted build. As on macOS, the sources and build folders are deleted after a successful
build, unless `EZWG_KEEP_BUILD_FOLDERS=1`. The script can also be run alone: see `--help`.

## macOS

Prerequisites: Xcode (its Apple Clang builds the dependencies) and Homebrew's LLVM
(`brew install llvm`), whose clang builds EZWebGallery itself. Both are set in the Conan profile
`profiles/macos`, which `configure.sh` uses on macOS instead of Conan's default profile. On macOS
`configure.sh` also unsets `LDFLAGS`/`CPPFLAGS`/`CFLAGS`/`CXXFLAGS`, which Homebrew's LLVM
suggests exporting in the shell, for the dependencies' builds.

Since Xcode 26, the Metal compiler that QtWebEngine needs for its shaders is a separate download.
Run `sudo xcodebuild -runFirstLaunch` once, then `xcodebuild -downloadComponent MetalToolchain`
(without sudo: as root, it fails to fetch Apple's catalog).

```bash
PYTHON=python3.11 ./configure.sh      # Conan: dependencies for Debug and Release (Qt: hours)
cmake --preset conan-release          # or conan-debug
cmake --build --preset conan-release
open build/macos/build/Release/EZWebGallery.app
```

`PYTHON` chooses the Python of the virtual environment (`build/macos/venv`) used by QtWebEngine's
build scripts; a recent Python may be newer than they support. After a successful install,
`configure.sh` deletes the sources and build folders of the dependencies it built from the Conan
cache (tens of GB for Qt); set `EZWG_KEEP_BUILD_FOLDERS=1` to keep them.

The build produces `EZWebGallery.app`, with `data` and `skins` staged in `Contents/Resources`
after each build. Qt is not copied into this bundle: it uses it from the Conan cache, so it only
runs on the machine where it was built.

### Release and DMG

```bash
scripts/make_dmg.sh                   # build/macos/dmg/EZWebGallery_<version>_<date>_<arch>.dmg
```

It builds the Release configuration, copies `EZWebGallery.app`, makes the copy self-contained
(Qt with `macdeployqt`, QtWebEngine's helper and resources and Qt's
French translation by the script; ImageMagick and
the other dependencies are static, already in the executable), checks that nothing in it depends on the Conan cache, signs it
and packages it in a DMG with a link to `/Applications`. Without `EZWG_CODESIGN_IDENTITY` (a
"Developer ID Application" identity) it is signed ad hoc: another Mac's Gatekeeper then refuses
the downloaded app. With `EZWG_NOTARY_PROFILE` (a `notarytool` keychain profile) as well, the DMG
is notarized and stapled. See the script's header.

## Everyday work

* After changing the sources, the `.ui` forms, the gallery's files (`web/`) or the skins: build again
  (`cmake --build --preset conan-release`, or from Visual Studio). CMake picks up the changes.
* After adding or removing a source file: add it to `CMakeLists.txt`, build again.
* After changing `conanfile.py`, or to update the dependencies: run the configure script again,
  then `cmake --preset ...`.
* To start from scratch: delete `build/<platform>`, then configure again; the dependencies come
  from the Conan cache.

## Qt Designer plugin

The custom widgets used in the `.ui` files (CColorPicker, CImagePicker) can be built as a
Qt Designer plugin: configure with `-DEZWG_BUILD_DESIGNER_PLUGIN=ON` and copy the resulting
`EzwWidgets` library into Qt's `plugins/designer` directory.
