#!/usr/bin/env bash
# Installs the dependencies of EZWebGallery with Conan (see conanfile.py), for Debug and Release.
# Then: cmake --preset conan-release && cmake --build --preset conan-release (or conan-debug)
#
# The first run builds Qt 5.15 with QtWebEngine: it takes hours and needs Python 2.7 in the PATH
# as python2. ImageMagick 6 is the system one: its development package is installed through
# the system package manager (sudo).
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

# ImageMagick 6 is not on Conan Center: its recipe is in this repository
conan export recipes/imagemagick6 || { echo "conan export (imagemagick6) failed"; exit 1; }

COMMON=(--output-folder="$BUILD_DIR" --build=missing
        -c tools.system.package_manager:mode=install -c tools.system.package_manager:sudo=True)

# Debug: only EZWebGallery is built in Debug; its dependencies are the Release ones
conan install . "${COMMON[@]}" --settings build_type=Release --settings "&:build_type=Debug" \
    || { echo "conan install (Debug) failed"; exit 1; }
conan install . "${COMMON[@]}" --settings build_type=Release \
    || { echo "conan install (Release) failed"; exit 1; }

echo "Done. Run: cmake --preset conan-debug  or  cmake --preset conan-release"
