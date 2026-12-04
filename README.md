
# Building EZWebGallery

EZWebGallery is built with **CMake**. Its dependencies, **Qt 6.8** (with QtWebEngine) and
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
* A C++17 compiler: **Visual Studio 2022** on Windows, GCC or Clang on Linux, Apple Clang on macOS
* A Conan profile that builds in **C++17**. Create it once with `conan profile detect`, then
  check `compiler.cppstd` in it (`conan profile path default`): Qt 6 requires `17` (or `gnu17`)
  at least, while Conan detects `14` for Visual Studio.
* **Java**, to minify the gallery's javascript (Closure Compiler, in `tools/closure`)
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
`C:\qt6b\venv`.

Once the package is in the cache, `C:\qt6b` can be deleted: deleting `build/windows`, or a new
clone of the repository, does not rebuild Qt. Run the script again only when the Qt package
changes: a new Qt 6.8.x or recipe revision on Conan Center (`conanfile.py` asks for
`qt/[~6.8]`), other Qt options in `conanfile.py`. Otherwise `configure.ps1`, which does not find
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
./configure.sh                        # Conan: dependencies for Debug and Release
cmake --preset conan-release          # or conan-debug
cmake --build --preset conan-release
sudo cmake --install build/linux/build/Release --prefix /usr
```

`configure.sh` creates the Python virtual environment in `build/linux/venv` and builds Qt the first
time (hours), in the Conan cache. Qt's system requirements (X11, D-Bus... development packages)
are installed with the system package manager, through `sudo`. This Linux build has not been
tested yet.

On Linux, EZWebGallery reads its `data` and `skins` from `/usr/share/ezwebgallery`, so it has to be
installed (with the `/usr` prefix) to run, even a Debug build. `scripts/remove.sh` uninstalls it.

The installed binary uses the Qt libraries of the Conan cache, on the machine where it was built: it
cannot be copied to another one as is.

The Debian packaging in `debian/` has not been updated: it still describes the former qmake build.

## macOS

`configure.sh` also runs on macOS (in `build/macos`), with the same commands as on Linux, but the
CMake project does not build an application bundle yet, nor stage `data` and `skins` next to the
executable: macOS is not supported for now. The application icon is ready:
`src/resources/macos/EZWebGallery.icns`.

## Everyday work

* After changing the sources, the `.ui` forms or the javascript: build again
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
