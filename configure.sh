#!/usr/bin/env bash
# Installs the dependencies of EZWebGallery with Conan (see conanfile.py), for Debug and Release.
# Then: cmake --preset conan-release && cmake --build --preset conan-release (or conan-debug)
#
# The first run builds Qt 6 with QtWebEngine: it takes hours and needs Python 3 with html5lib,
# which is installed in a virtual environment (build/<platform>/venv) put first in the PATH.
# ImageMagick 7 comes from Conan Center: its dependencies are prebuilt, Conan builds ImageMagick
# itself once if needed. Conan Center's current recipes require Conan >= 2.18. Qt's system
# requirements (X11, D-Bus... development packages) are installed through the system package
# manager (sudo).
#
# On macOS the Conan profile is profiles/macos (Apple Clang for the dependencies, Homebrew's LLVM
# clang for EZWebGallery). Elsewhere it is Conan's default profile.
#
# On Linux, Qt is built by scripts/build_qt_linux.sh, which this script calls: it does nothing when
# Qt is already in the Conan cache.
# Environment variables:
#   PYTHON        Python 3 used to create the virtual environment (default: python3)
#   EZWG_KEEP_BUILD_FOLDERS=1  Keep the dependencies' sources and build folders in the Conan cache
#                 (by default they are deleted once the packages are built: Qt's take tens of GB).
#                 On Linux, Qt's are in ~/.cache/ezwebgallery-qt
#   EZWG_JOBS     Linux: maximum number of parallel compilations to build Qt (default: one per 3 GB
#                 of available memory)
set -euo pipefail

PROFILE=()
case "$(uname -s)" in
    Darwin) PLATFORM="macos"; PROFILE=(--profile:all="$(cd "$(dirname "$0")" && pwd)/profiles/macos")
            # Homebrew's llvm suggests exporting these: they would bring its libc++ into the builds
            unset LDFLAGS CPPFLAGS CFLAGS CXXFLAGS ;;
    Linux)  PLATFORM="linux" ;;
    *)      echo "Unsupported platform: $(uname -s)" && exit 1 ;;
esac

BUILD_DIR="build/$PLATFORM"
echo "Platform : $PLATFORM"
echo "Build dir: $BUILD_DIR"

rm -f CMakeUserPresets.json

# Conan Center's current recipes (ImageMagick's dependencies) refuse older Conan versions
CONAN_VERSION="$(conan --version | sed -E 's/[^0-9]*([0-9]+\.[0-9]+).*/\1/')"
if [ "$(printf '%s\n' "2.18" "$CONAN_VERSION" | sort -V | head -n1)" != "2.18" ]; then
    echo "Conan >= 2.18 is required (found $CONAN_VERSION): upgrade it, e.g. pip install -U conan in its virtual environment"
    exit 1
fi
# Linux: Qt first, if it is not in the Conan cache. Built by the conan install below, its link fails
if [ "$PLATFORM" = "linux" ]; then
    QT_ARGS=(${EZWG_JOBS:+--jobs "$EZWG_JOBS"})
    [ "${EZWG_KEEP_BUILD_FOLDERS:-0}" = "1" ] || QT_ARGS+=(--clean)
    "$(dirname "$0")/scripts/build_qt_linux.sh" ${QT_ARGS[@]+"${QT_ARGS[@]}"} || { echo "The build of Qt failed"; exit 1; }
fi
# Python 3 with html5lib for QtWebEngine's build scripts, in a virtual environment
VENV="$BUILD_DIR/venv"
if [ ! -x "$VENV/bin/python" ]; then
    mkdir -p "$BUILD_DIR"
    "${PYTHON:-python3}" -m venv "$VENV" || { echo "Cannot create the Python virtual environment $VENV"; exit 1; }
fi
"$VENV/bin/python" -c "import html5lib" 2>/dev/null \
    || "$VENV/bin/python" -m pip install html5lib || { echo "Cannot install html5lib"; exit 1; }
# CMake's FindPython (QtWebEngine's configure) uses the virtual environment named by VIRTUAL_ENV
# first. The PATH is not enough: on macOS it prefers the framework Pythons (Homebrew's) to it, and
# QtWebEngine is then silently left out of Qt for lack of html5lib.
export VIRTUAL_ENV="$(cd "$VENV" && pwd)"
export PATH="$VIRTUAL_ENV/bin:$PATH"


COMMON=(--output-folder="$BUILD_DIR" --build=missing ${PROFILE[@]+"${PROFILE[@]}"}
        -c tools.system.package_manager:mode=install -c tools.system.package_manager:sudo=True)

# The sources and build folders of the dependencies built by an install stay in the Conan cache:
# Qt's take tens of GB. Delete them (only for the packages this install built); the packages stay.
clean_built_packages() {
    [ "${EZWG_KEEP_BUILD_FOLDERS:-0}" = "1" ] && return 0
    { conan list --graph="$1" --graph-binaries=build --format=json > "$BUILD_DIR/built.json" \
      && conan cache clean --list="$BUILD_DIR/built.json" --source --build --temp; } \
        || echo "Warning: could not clean the dependencies' build folders in the Conan cache"
}

# Debug: only EZWebGallery is built in Debug; its dependencies are the Release ones
conan install . "${COMMON[@]}" --settings build_type=Release --settings "&:build_type=Debug" \
    --format=json > "$BUILD_DIR/graph-debug.json" || { echo "conan install (Debug) failed"; exit 1; }
clean_built_packages "$BUILD_DIR/graph-debug.json"
conan install . "${COMMON[@]}" --settings build_type=Release \
    --format=json > "$BUILD_DIR/graph-release.json" || { echo "conan install (Release) failed"; exit 1; }
clean_built_packages "$BUILD_DIR/graph-release.json"

echo "Done. Run: cmake --preset conan-debug  or  cmake --preset conan-release"
