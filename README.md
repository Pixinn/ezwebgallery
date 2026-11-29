
# Building EZWebGallery

EZWebGallery is built with **CMake**. Its dependencies, **Qt 6.8** (with QtWebEngine) and
**ImageMagick 7** (Magick++), are installed with **Conan 2**.

## Prerequisites

* Conan 2 (≥ 2.18 on Linux and macOS, for Conan Center's current recipes) and CMake ≥ 3.26
* A C++17 compiler: Visual Studio 2022 on Windows, GCC or Clang on Linux
* Java, to minify the gallery's javascript (Closure Compiler, in `tools/closure`)
* **Python 3** in the PATH (`python` on Windows, `python3` on Linux): Qt's WebEngine build scripts
  need it, with the `html5lib` module. The build scripts install html5lib themselves, in a
  virtual environment: nothing is installed in your Python. Node.js, gperf, bison and flex come
  from Conan. Only the first build of Qt takes several hours.

ImageMagick 7.1.2 (Q16, HDRI):

* on Linux and macOS it is Conan Center's `imagemagick`. Its dependencies are prebuilt; Conan
  builds ImageMagick itself once (a few minutes) when its prebuilt binaries no longer match
  Conan Center's current dependency versions;
* on Windows, which Conan Center's recipe does not support, `recipes/imagemagick-windows`
  repackages the official prebuilt binaries of the same version (x64 DLLs, from ImageMagick's
  GitHub release). Nothing is compiled.

## Windows

```powershell
scripts/build_qt_windows.ps1          # Once: builds Qt with WebEngine (hours), see below
./configure.ps1                       # Conan: dependencies for Debug and Release
cmake --preset conan-default          # Generates build/windows/build/EZWebGallery.sln
cmake --build --preset conan-release  # or conan-debug
```

The executable is in `build/windows/build/Release` (or `Debug`), with everything it needs next to it:
Qt and ImageMagick's DLLs, the `data` and `skins` directories. It can be run and debugged from there,
including from Visual Studio.

Qt WebEngine cannot be built inside the Conan cache on Windows: the paths of Chromium's sources get
longer than the compiler accepts (260 characters). `scripts/build_qt_windows.ps1` builds Conan Center's
qt package, unchanged, from a short folder (`C:\qt6b`, which can be deleted afterwards) and puts it in
the Conan cache, where `configure.ps1` finds it. Its Python virtual environment is in `C:\qt6b\venv`.

The Debug configuration only builds EZWebGallery itself in Debug: it uses the Release builds of Qt
and ImageMagick, and the release C runtime.

### Release and installer

```powershell
scripts/prepare_release.ps1           # Optional: -Version x.yy, -Force
```

It builds the Release configuration and installs it in `../distribution/windows` (replaced only
with `-Force` if it already holds a release), then writes
`deployment/windows/version.nsh`. The installer is then built with [NSIS](https://nsis.sourceforge.io/Download):
see `deployment/windows/README.md`.

## Linux

```bash
./configure.sh                        # Conan: dependencies for Debug and Release
cmake --preset conan-release          # or conan-debug
cmake --build --preset conan-release
sudo cmake --install build/linux/build/Release --prefix /usr
```

`configure.sh` creates the Python virtual environment in `build/linux/venv`. This Linux build has
not been tested yet.

On Linux, EZWebGallery reads its `data` and `skins` from `/usr/share/ezwebgallery`, so it has to be
installed (with the `/usr` prefix) to run, even a Debug build. `scripts/remove.sh` uninstalls it.

The installed binary uses the Qt libraries of the Conan cache, on the machine where it was built: it
cannot be copied to another one as is.

The Debian packaging in `debian/` has not been updated: it still describes the former qmake build.

## Qt Designer plugin

The custom widgets used in the `.ui` files (CColorPicker, CImagePicker) can be built as a
Qt Designer plugin: configure with `-DEZWG_BUILD_DESIGNER_PLUGIN=ON` and copy the resulting
`EzwWidgets` library into Qt's `plugins/designer` directory.
