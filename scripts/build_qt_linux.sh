#!/usr/bin/env bash
# Linux: builds Conan Center's qt package (with QtWebEngine), outside the Conan cache, then puts it
# in the cache, where configure.sh finds it. configure.sh runs this script; it can also be run alone.
# It takes hours, and does nothing when the package is already in the cache.
#
# Why not let conan install build it in the cache:
# - Chromium lists the static libraries of Conan Center (libpng, zlib, harfbuzz...) in an order that
#   GNU ld cannot resolve: the link fails after hours. Two lines of Qt's sources are patched to group
#   them, which makes their order irrelevant. The recipe itself is unchanged.
# - Chromium needs 2 to 3 GB of memory per compilation, and Qt runs two ninja at the same time, each
#   with its own number of jobs. Here a single limit is shared by both.
# - An interrupted build is resumed by running the script again; Conan would start it over.
#
# Usage: scripts/build_qt_linux.sh [--jobs <n>] [--work-dir <folder>] [--export-only] [--force] [--clean]
#   --jobs <n>           Maximum number of parallel compilations. Default: one per 3 GB of available
#                        memory, and no more than the number of threads
#   --work-dir <folder>  Sources and build (tens of GB), without spaces in its path.
#                        Default: ~/.cache/ezwebgallery-qt. Can be deleted once Qt is in the cache
#   --export-only        Puts an already built Qt back in the cache, without building it
#   --force              Builds even if the package is already in the Conan cache
#   --clean              Once Qt is in the cache, deletes its sources and build from the work folder
# Environment variable: PYTHON, the Python 3 of the virtual environment (default: python3)
#
# Requirements: those of configure.sh (Conan >= 2.18, Python 3 with venv, a C++17 compiler). The
# system packages Qt needs are installed with the system package manager (sudo).
set -euo pipefail

die() { echo "Error: $*" >&2; exit 1; }
usage() { sed -n '2,/^set -/{/^set -/d;s/^# \{0,1\}//;p}' "$0"; }

JOBS=""; WORK_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/ezwebgallery-qt"; EXPORT_ONLY=0; FORCE=0; CLEAN=0
while [ $# -gt 0 ]; do
    case "$1" in
        --jobs)        [ $# -ge 2 ] || die "--jobs needs a number"; JOBS="$2"; shift 2 ;;
        --work-dir)    [ $# -ge 2 ] || die "--work-dir needs a folder"; WORK_DIR="$2"; shift 2 ;;
        --export-only) EXPORT_ONLY=1; shift ;;
        --force)       FORCE=1; shift ;;
        --clean)       CLEAN=1; shift ;;
        -h|--help)     usage; exit 0 ;;
        *)             die "unknown option $1 (see --help)" ;;
    esac
done
[ "$(uname -s)" = "Linux" ] || die "this script is for Linux only"

if [ -z "$JOBS" ]; then
    JOBS=$(( $(awk '/^MemAvailable:/ {print $2}' /proc/meminfo) / (3 * 1024 * 1024) ))
    [ "$JOBS" -ge 1 ] || JOBS=1
    [ "$JOBS" -le "$(nproc)" ] || JOBS="$(nproc)"
fi
[[ "$JOBS" =~ ^[1-9][0-9]{0,2}$ ]] || die "--jobs must be a number from 1 to 999"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$WORK_DIR"
WORK_DIR="$(cd "$WORK_DIR" && pwd)"
[[ "$WORK_DIR" != *[[:space:]]* ]] || die "the path of the work folder has spaces: $WORK_DIR"
PYTHON="${PYTHON:-python3}"
echo "Work folder: $WORK_DIR"

# ---- The qt package this project uses (its Release dependencies, see conanfile.py) ----
# Its reference, options and dependencies are written in a profile, so that the package built here
# has the package id configure.sh looks for.
conan graph info "$ROOT" -s build_type=Release --build=missing --format=json \
    > "$WORK_DIR/graph.json" 2> "$WORK_DIR/graph.log" \
    || { tail -n 20 "$WORK_DIR/graph.log" >&2; die "conan graph info failed"; }
QT_INFO="$("$PYTHON" - "$WORK_DIR" <<'PY'
import json, sys
work = sys.argv[1]
graph = json.load(open(work + "/graph.json"))["graph"]
host = [n for n in graph["nodes"].values() if n["context"] == "host" and n.get("name")]
qt = next((n for n in host if n["name"] == "qt"), None)
if qt is None:
    sys.exit("qt is not in the dependency graph")
lines = ["include(default)", "[options]"]
for node in host:
    if node["ref"].startswith("ezwebgallery"):
        continue
    pattern = "&" if node is qt else node["name"] + "/*"
    lines += [f"{pattern}:{k}={v}" for k, v in node["options"].items() if v not in (None, "")]
lines.append("[replace_requires]")
for ref, by in (graph.get("overrides") or {}).items():
    by = [r.split("#")[0] for r in by if r]
    if by and by[0] != ref.split("#")[0]:
        lines.append(f"{ref.split('#')[0]}: {by[0]}")
open(work + "/profile", "w").write("\n".join(lines) + "\n")
print(qt["ref"].split("%")[0], qt["version"], qt["package_id"], qt["binary"])
PY
)" || die "cannot read the dependency graph"
read -r QT_REF QT_VERSION QT_PACKAGE_ID QT_BINARY <<< "$QT_INFO"
echo "Qt recipe  : $QT_REF"
echo "Package id : $QT_PACKAGE_ID"

if [ "$QT_BINARY" = "Cache" ] && [ "$FORCE" = 0 ] && [ "$EXPORT_ONLY" = 0 ]; then
    echo "This package is already in the Conan cache: nothing to build."
    exit 0
fi

# ---- The recipe, copied from the cache, with its export sources (patches...) ----
CONAN_PYTHON="$(sed -n '1s/^#! *//p' "$(readlink -f "$(command -v conan)")")"
$CONAN_PYTHON "$ROOT/scripts/conan_download_sources.py" "$QT_REF" conancenter > /dev/null \
    || die "cannot download the export sources of $QT_REF"
cp -r "$(conan cache path "$QT_REF")/." "$WORK_DIR/"
rm -f "$WORK_DIR/conanmanifest.txt"
EXPORT_SOURCES="$(conan cache path "$QT_REF" --folder export_source)"
if [ -d "$EXPORT_SOURCES" ]; then cp -r "$EXPORT_SOURCES/." "$WORK_DIR/"; fi

COMMON=("$WORK_DIR" --version "$QT_VERSION" --output-folder "$WORK_DIR/b" -s:h build_type=Release
        -pr:h "$WORK_DIR/profile" -pr:b default)

FOUND_ID="$(conan graph info "$WORK_DIR" --version "$QT_VERSION" -s:h build_type=Release \
        -pr:h "$WORK_DIR/profile" -pr:b default --format=json 2> "$WORK_DIR/graph-qt.log" \
    | "$PYTHON" -c 'import json,sys; print(json.load(sys.stdin)["graph"]["nodes"]["0"]["package_id"])')" \
    || { tail -n 20 "$WORK_DIR/graph-qt.log" >&2; die "conan graph info failed for qt"; }
[ "$FOUND_ID" = "$QT_PACKAGE_ID" ] \
    || die "the package would have the id $FOUND_ID: configure.sh would not find it"

# ---- Python 3 with html5lib, for QtWebEngine's build scripts (see configure.sh) ----
VENV="$WORK_DIR/venv"
[ -x "$VENV/bin/python" ] || "$PYTHON" -m venv "$VENV" || die "cannot create $VENV"
"$VENV/bin/python" -c "import html5lib" 2>/dev/null \
    || "$VENV/bin/python" -m pip install --disable-pip-version-check html5lib || die "cannot install html5lib"
export VIRTUAL_ENV="$VENV" PATH="$VENV/bin:$PATH"

if [ "$EXPORT_ONLY" = 0 ]; then
    # ---- Qt's sources, downloaded once ----
    if [ ! -e "$WORK_DIR/src/.ezwg_source_done" ]; then
        [ ! -e "$WORK_DIR/src" ] \
            || die "$WORK_DIR/src holds incomplete sources (an interrupted download): delete it and run again"
        conan source "$WORK_DIR" --version "$QT_VERSION" || die "conan source failed"
        touch "$WORK_DIR/src/.ezwg_source_done"
    fi

    # ---- Static libraries in any order: grouped for the linker ----
    "$PYTHON" - "$WORK_DIR/src/qtwebengine" <<'PY' || die "cannot patch QtWebEngine's link commands"
import sys
START, END = "-Wl,--start-group ", " -Wl,--end-group"
patches = {
    # Chromium's own executables (v8_context_snapshot_generator, webenginedriver...)
    "src/3rdparty/chromium/build/toolchain/gcc_toolchain.gni":
        ("$end_group_flag {{solibs}} ", "{{libs}}", " ${extra_ldflags}"),
    # libQt6WebEngineCore and libQt6Pdf (the Linux branch)
    "cmake/Functions.cmake":
        ("$<1:-Wl,--no-fatal-warnings $<$<CONFIG:${config}>:@${ldir_rsp}> ",
         "$<$<CONFIG:${config}>:@${libs_rsp}>", " -Wl,--no-fatal-warnings>"),
}
for path, (before, libs, after) in patches.items():
    path = f"{sys.argv[1]}/{path}"
    with open(path, encoding="utf-8", newline="") as f:
        text = f.read()
    old, new = before + libs + after, before + START + libs + END + after
    if new in text:
        continue   # Already patched. Not written again: ninja would rebuild what depends on it
    if text.count(old) != 1:
        sys.exit(f"{path} changed: its link command was not found")
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text.replace(old, new))
PY

    # ---- Dependencies, before the job server below, which GNU make < 4.4 does not understand ----
    conan install "${COMMON[@]}" --build=missing -c "tools.build:jobs=$JOBS" \
        -c tools.system.package_manager:mode=install -c tools.system.package_manager:sudo=True \
        || die "conan install failed (qt's dependencies)"

    # Chromium runs some of the tools it builds, which are linked to the shared libraries of nss and
    # nspr: they must find them in the Conan cache. Only this variable of Conan's run environment.
    RUN_ENV="$WORK_DIR/b/build/Release/generators/conanrun.sh"
    [ -f "$RUN_ENV" ] || die "$RUN_ENV not found: qt's recipe changed"
    LD_LIBRARY_PATH="$(. "$RUN_ENV" > /dev/null; echo "${LD_LIBRARY_PATH:-}")"
    export LD_LIBRARY_PATH

    # ---- Build, resumed if it was interrupted ----
    # The options are cached by CMake, which would ignore a change: its cache is deleted first.
    rm -f "$WORK_DIR/b/build/Release/CMakeCache.txt"
    # Qt's ninja runs a second one for Chromium. Both take their jobs from the same job server: a
    # pipe with one token per job, besides the first one. It needs ninja >= 1.13, without -j: hence
    # jobs=0 for qt ("&") and no NINJAFLAGS.
    NINJA_VERSION="$("$PYTHON" - "$WORK_DIR/graph.json" <<'PY'
import json, sys
nodes = json.load(open(sys.argv[1]))["graph"]["nodes"]
qt = next(n for n in nodes.values() if n.get("name") == "qt")
print(next((nodes[i]["version"] for i in qt["dependencies"] if nodes[i]["name"] == "ninja"), "0"))
PY
)"
    [ "$(printf '%s\n' 1.13 "$NINJA_VERSION" | sort -V | head -n1)" = "1.13" ] \
        || die "ninja >= 1.13 is needed to limit the jobs (qt's recipe uses $NINJA_VERSION)"
    JOB_SERVER="$WORK_DIR/jobserver"
    rm -f "$JOB_SERVER"
    mkfifo "$JOB_SERVER"
    exec 9<> "$JOB_SERVER"
    for (( i = 1; i < JOBS; i++ )); do printf '+' >&9; done
    unset NINJAFLAGS
    echo "Building with $JOBS jobs"
    MAKEFLAGS="-j$JOBS --jobserver-auth=fifo:$JOB_SERVER" \
        conan build "${COMMON[@]}" --build=never -c "&:tools.build:jobs=0" \
        || die "the build failed. Run the script again to resume it (with fewer --jobs if it lacked memory)"
    exec 9>&-
    rm -f "$JOB_SERVER"
fi

conan export-pkg "${COMMON[@]}" || die "conan export-pkg failed"
echo "Done: qt/$QT_VERSION is in the Conan cache."
if [ "$CLEAN" = 1 ]; then
    # Only what this script created: the folder may be the user's
    rm -rf "${WORK_DIR:?}/src" "${WORK_DIR:?}/b" "${WORK_DIR:?}/venv"
else
    echo "$WORK_DIR can be deleted"
fi
