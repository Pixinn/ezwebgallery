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
set -euo pipefail

case "$(uname -s)" in
    Darwin) PLATFORM="macos" ;;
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
# Python 3 with html5lib for QtWebEngine's build scripts, in a virtual environment
VENV="$BUILD_DIR/venv"
if [ ! -x "$VENV/bin/python" ]; then
    mkdir -p "$BUILD_DIR"
    python3 -m venv "$VENV" || { echo "Cannot create the Python virtual environment $VENV"; exit 1; }
fi
"$VENV/bin/python" -c "import html5lib" 2>/dev/null \
    || "$VENV/bin/python" -m pip install html5lib || { echo "Cannot install html5lib"; exit 1; }
export PATH="$(cd "$VENV/bin" && pwd):$PATH"


COMMON=(--output-folder="$BUILD_DIR" --build=missing
        -c tools.system.package_manager:mode=install -c tools.system.package_manager:sudo=True)

# Debug: only EZWebGallery is built in Debug; its dependencies are the Release ones
conan install . "${COMMON[@]}" --settings build_type=Release --settings "&:build_type=Debug" \
    || { echo "conan install (Debug) failed"; exit 1; }
conan install . "${COMMON[@]}" --settings build_type=Release \
    || { echo "conan install (Release) failed"; exit 1; }

echo "Done. Run: cmake --preset conan-debug  or  cmake --preset conan-release"
