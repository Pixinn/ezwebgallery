#!/usr/bin/env bash
# macOS: builds EZWebGallery in Release, makes a self-contained copy of EZWebGallery.app (Qt and
# QtWebEngine's helper and resources copied inside) and packages it in a DMG, with a link to
# /Applications to drag the app onto.
#
# Usage: scripts/make_dmg.sh            Run ./configure.sh first.
#
# The DMG is written to build/macos/dmg/EZWebGallery_<version>_<build date>_<arch>.dmg. The version
# is the one of the CMake project, the build date the one shown by the application.
#
# ImageMagick and the other dependencies are static libraries (Conan Center's defaults), built into
# the executable: only Qt has to be copied. The script checks that no binary of the bundle still
# depends on a library outside the system or the bundle (the Conan cache).
#
# Signing (environment variables):
#   EZWG_CODESIGN_IDENTITY  A "Developer ID Application: ..." identity of the keychain. Without it,
#                           the app is signed ad hoc: it runs on this Mac, but another Mac's Gatekeeper
#                           refuses it once downloaded (right click > Open, or remove the quarantine:
#                           xattr -dr com.apple.quarantine /Applications/EZWebGallery.app).
#   EZWG_NOTARY_PROFILE     With an identity: a notarytool keychain profile, created once with
#                           "xcrun notarytool store-credentials". The DMG is then notarized and stapled,
#                           and opens on any Mac without warning.

set -euo pipefail

die() { echo "Error: $*" >&2; exit 1; }

[[ "$(uname)" == "Darwin" ]] || die "this script runs on macOS"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="$ROOT/build/macos/build/Release"
OUT_DIR="$ROOT/build/macos/dmg"
STAGING="$OUT_DIR/staging"
APP="$STAGING/EZWebGallery.app"
ENTITLEMENTS="$ROOT/deployment/macos/EZWebGallery.entitlements"
IDENTITY="${EZWG_CODESIGN_IDENTITY:-}"
NOTARY_PROFILE="${EZWG_NOTARY_PROFILE:-}"

[[ -z "$NOTARY_PROFILE" || -n "$IDENTITY" ]] || die "notarization requires EZWG_CODESIGN_IDENTITY"

# ---- Build
cd "$ROOT"
cmake --preset conan-release
# Everything is compiled again: make can miss a header changed just after a build (switching commits), and
# the app would then crash. Not a bare --parallel: make would start all the compilations at once.
cmake --build --preset conan-release --clean-first --parallel "$(sysctl -n hw.ncpu)"

[[ -d "$BUILD_DIR/EZWebGallery.app" ]] || die "$BUILD_DIR/EZWebGallery.app not found"
QT_BIN_DIR="$(sed -n 's/^EZWG_QT_BIN_DIR:[A-Z]*=//p' "$BUILD_DIR/CMakeCache.txt")"
MACDEPLOYQT="$QT_BIN_DIR/macdeployqt"
[[ -x "$MACDEPLOYQT" ]] || die "macdeployqt not found in Qt's bin folder ($QT_BIN_DIR)"

VERSION="$(sed -nE 's/^project\(EZWebGallery VERSION ([0-9.]+).*/\1/p' CMakeLists.txt)"
BUILD_DATE="$(sed -nE 's/.*"([0-9-]+) .*/\1/p' "$BUILD_DIR/generated/builddate.h" | head -n 1)"
[[ -n "$VERSION" && -n "$BUILD_DATE" ]] || die "version or build date not found"

# ---- A copy of the bundle, made self-contained: the one of the build keeps using the Conan cache
rm -rf "$OUT_DIR"
mkdir -p "$STAGING"
ditto "$BUILD_DIR/EZWebGallery.app" "$APP"
chmod -R u+w "$APP"
EXE="$APP/Contents/MacOS/EZWebGallery"

# macdeployqt deploys the Qt of the first qmake / qtpaths of the PATH: Conan's must come first
echo "Deploying Qt in the bundle..."
PATH="$QT_BIN_DIR:$PATH" "$MACDEPLOYQT" "$APP" -always-overwrite -verbose=1

# macdeployqt only deploys QtWebEngine's helper process and resources when Qt is built as frameworks.
# Conan's Qt is made of plain dylibs: they are copied here, and qt.conf tells Qt where they are
# (paths relative to Contents). Without them, the app aborts when it creates its first web view.
# Qt appends "resources" to Data, and "qtwebengine_locales" to Translations.
echo "Deploying QtWebEngine's helper and resources..."
QT_DIR="$(cd "$QT_BIN_DIR/.." && pwd)"
HELPER="$APP/Contents/Helpers/QtWebEngineProcess"
WEBENGINE_DATA="$APP/Contents/Resources/qtwebengine"
mkdir -p "$APP/Contents/Helpers" "$WEBENGINE_DATA/translations"
cp "$QT_DIR/libexec/QtWebEngineProcess" "$HELPER"
ditto "$QT_DIR/resources" "$WEBENGINE_DATA/resources"
ditto "$QT_DIR/translations/qtwebengine_locales" "$WEBENGINE_DATA/translations/qtwebengine_locales"
chmod -R u+w "$HELPER" "$WEBENGINE_DATA"
install_name_tool -add_rpath "@loader_path/../Frameworks" "$HELPER"
cat > "$APP/Contents/Resources/qt.conf" <<'EOF'
[Paths]
Plugins = PlugIns
Imports = Resources/qml
QmlImports = Resources/qml
LibraryExecutables = Helpers
Data = Resources/qtwebengine
Translations = Resources/qtwebengine/translations
EOF
for file in "$HELPER" "$WEBENGINE_DATA"/resources/{icudtl.dat,qtwebengine_resources.pak} \
            "$WEBENGINE_DATA/translations/qtwebengine_locales/en-US.pak"; do
    [[ -s "$file" ]] || die "QtWebEngine: ${file#"$APP"/} is missing from the bundle"
done

# Qt's French texts (dialogs' buttons, application menu, web views' context menu), in the Translations
# folder above, where CLanguageManager loads qt_fr.qm. Qt's own qt_fr.qm only refers to one file per
# Qt module: a self-contained one is made. The application's own texts are in its executable.
echo "Deploying Qt's French translation..."
QT_FR="$WEBENGINE_DATA/translations/qt_fr.qm"
"$QT_BIN_DIR/lconvert" -o "$QT_FR" -i "$QT_DIR/translations/qtbase_fr.qm" \
                       "$ROOT/deployment/macos/qtwebengine_fr.ts"
[[ -s "$QT_FR" ]] || die "Qt's French translation is missing from the bundle"

# Mach-O files of the bundle: executables, libraries, frameworks' binaries, plugins
macho_files() {
    find "$APP" -type f -print0 | while IFS= read -r -d '' file; do
        case "$(file -b "$file")" in
            *Mach-O*) printf '%s\0' "$file" ;;
        esac
    done
}

rpaths_of() {
    otool -l "$1" | awk '$1 == "cmd" && $2 == "LC_RPATH" { getline; getline; print $2 }'
}

# The absolute rpaths (the Conan cache, where the build found Qt) are removed: on the Mac where the
# DMG is made, they would make the app load Qt from the cache instead of from the bundle.
echo "Removing the absolute rpaths..."
while IFS= read -r -d '' file; do
    while IFS= read -r rpath; do
        if [[ "$rpath" == /* ]]; then
            install_name_tool -delete_rpath "$rpath" "$file"
        fi
    done < <(rpaths_of "$file")
done < <(macho_files)
exe_rpaths="$(rpaths_of "$EXE")"
if ! grep -qx "@executable_path/../Frameworks" <<< "$exe_rpaths"; then
    install_name_tool -add_rpath "@executable_path/../Frameworks" "$EXE"
fi

# Every library a binary of the bundle uses must be the system's or in the bundle
echo "Checking the dependencies..."
errors=0
while IFS= read -r -d '' file; do
    while IFS= read -r dependency; do
        case "$dependency" in
            /usr/lib/*|/System/*|@executable_path/*|@loader_path/*) ;;
            @rpath/*)
                # A library's own name is listed too. The plugins' names are not in Frameworks.
                if [[ "$(basename "$dependency")" != "$(basename "$file")" &&
                      ! -e "$APP/Contents/Frameworks/${dependency#@rpath/}" ]]; then
                    echo "  ${file#"$APP"/} uses $dependency, not in the bundle"; errors=$((errors + 1))
                fi ;;
            *) echo "  ${file#"$APP"/} uses $dependency"; errors=$((errors + 1)) ;;
        esac
    done < <(otool -L "$file" | tail -n +2 | awk '{ print $1 }')
    while IFS= read -r rpath; do
        if [[ "$rpath" == /* ]]; then
            echo "  ${file#"$APP"/} has the rpath $rpath"; errors=$((errors + 1))
        fi
    done < <(rpaths_of "$file")
done < <(macho_files)
(( errors == 0 )) || die "the bundle depends on files outside itself and the system"

# ---- Signing: required on Apple Silicon, the binaries modified above lost their signatures.
# QtWebEngine's helper needs the entitlements of its JavaScript engine under the hardened runtime.
if [[ -n "$IDENTITY" ]]; then
    echo "Signing with \"$IDENTITY\"..."
    codesign --force --deep --timestamp --options runtime --entitlements "$ENTITLEMENTS" \
             --sign "$IDENTITY" "$APP"
else
    echo "Signing ad hoc (no EZWG_CODESIGN_IDENTITY)..."
    codesign --force --deep --sign - "$APP"
fi
codesign --verify --deep --strict "$APP"

# ---- DMG
ln -s /Applications "$STAGING/Applications"
ARCH="$(lipo -archs "$EXE" | tr ' ' '-')"
DMG="$OUT_DIR/EZWebGallery_${VERSION}_${BUILD_DATE}_${ARCH}.dmg"
echo "Creating $(basename "$DMG")..."
hdiutil create -volname "EZWebGallery $VERSION" -srcfolder "$STAGING" -fs HFS+ -format UDZO -ov "$DMG"

if [[ -n "$IDENTITY" ]]; then
    codesign --force --timestamp --sign "$IDENTITY" "$DMG"
fi
if [[ -n "$NOTARY_PROFILE" ]]; then
    echo "Notarizing (this can take a few minutes)..."
    xcrun notarytool submit "$DMG" --keychain-profile "$NOTARY_PROFILE" --wait
    xcrun stapler staple "$DMG"
fi

echo "VERSION   : $VERSION"
echo "BUILD_DATE: $BUILD_DATE"
echo "Done: $DMG"
