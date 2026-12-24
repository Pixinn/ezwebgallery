# Builds Conan Center's qt package, with QtWebEngine, OUTSIDE the Conan cache, then puts it in the
# cache: configure.ps1 then finds it there instead of building it.
#
# Why: QtWebEngine (Chromium) cannot be reliably built in the Conan 2 cache on Windows. The
# compiler is given paths made of its working directory, many "../" and the Chromium source path,
# which exceed MAX_PATH (260) inside the cache's deep folders, and cl.exe does not support long
# paths (fatal error C1083: Cannot open source file). Built from a short folder (C:\qt6b by default)
# with Conan's local flow (conan source / build / export-pkg), the paths stay short. The recipe is
# Conan Center's, unchanged: it is copied from the cache, so the package has the same recipe
# revision and the same package id as the one configure.ps1 asks for (the options are read from
# this project's dependency graph).
#
# Requirements: Python 3 in the PATH (as python.exe). Its html5lib module, which Chromium's build
# scripts need, is installed in a virtual environment (<WorkDir>\venv), not in that Python.
# Node.js, gperf, bison and flex come from Conan. Takes hours.
#
# Usage: scripts/build_qt_windows.ps1 [-WorkDir C:\qt6b] [-Jobs <n>] [-ExportOnly] [-Force]
# -Jobs: maximum number of parallel compilations (default: all the threads). Fewer jobs use less memory.
# -ExportOnly: only puts an already built Qt (in <WorkDir>\b) in the Conan cache.
# -Force: builds Qt even if the package is already in the Conan cache.
# The work folder can be deleted afterwards.

param([string]$WorkDir = "C:\qt6b", [ValidateRange(0, 1024)][int]$Jobs = 0, [switch]$ExportOnly, [switch]$Force)

# Exit codes are checked: with "Stop", Windows PowerShell 5.1 aborts on anything conan writes to stderr
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

# The qt reference and options this project uses (the Release dependencies, see conanfile.py)
conan export (Join-Path $root "recipes/imagemagick-windows") 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "conan export (imagemagick-windows) failed" }
$graphJson = conan graph info $root --settings build_type=Release --format=json 2>$null
if ($LASTEXITCODE -ne 0) { throw "conan graph info failed" }
$graph = $graphJson | ConvertFrom-Json
$qtNode = $graph.graph.nodes.PSObject.Properties.Value | Where-Object { $_.name -eq "qt" -and $_.context -eq "host" } | Select-Object -First 1
if (-not $qtNode) { throw "qt is not in the dependency graph" }
$version = $qtNode.version
$recipeRef = $qtNode.ref   # name/version#revision
Write-Host "Qt recipe: $recipeRef"

# Nothing to do when the package this project asks for (same recipe revision, same package id) is
# already in the Conan cache
if ($qtNode.binary -eq "Cache" -and -not $Force -and -not $ExportOnly) {
    Write-Host "qt/$version (package $($qtNode.package_id)) is already in the Conan cache: nothing to build."
    Write-Host "Run ./configure.ps1, or pass -Force to build it again."
    exit 0
}

$optionArgs = @()
foreach ($option in $qtNode.options.PSObject.Properties) {
    if ($null -ne $option.Value -and "$($option.Value)" -ne "") {
        $optionArgs += @("-o", "&:$($option.Name)=$($option.Value)")
    }
}

# The recipe, copied from the cache
conan download $recipeRef -r conancenter --only-recipe 2>$null | Out-Null
# Its export sources (patches) too: Conan only downloads them to build in the cache
python (Join-Path $PSScriptRoot "conan_download_sources.py") $recipeRef conancenter | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Cannot download the export sources of $recipeRef" }
$exportDir  = conan cache path $recipeRef
$sourcesDir = conan cache path $recipeRef --folder export_source
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
Copy-Item -Force (Join-Path $exportDir "*") $WorkDir -Exclude "conanmanifest.txt"
if (Test-Path $sourcesDir) { Copy-Item -Recurse -Force (Join-Path $sourcesDir "*") $WorkDir }

# Python 3 with html5lib, first in the PATH: QtWebEngine's configure takes the first "python" of
# the PATH to run Chromium's build scripts. html5lib is installed in a virtual environment only.
# Its folder has no space, as the path ends up in ninja command lines.
$venv = Join-Path $WorkDir "venv"
$venvPython = Join-Path $venv "Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    $python = Get-Command python -ErrorAction SilentlyContinue
    if (-not $python) { throw "Python 3 must be in the PATH as python.exe" }
    & $python.Source -m venv $venv
    if ($LASTEXITCODE -ne 0) { throw "Cannot create the Python virtual environment $venv" }
}
& $venvPython -c "import html5lib" 2>$null
if ($LASTEXITCODE -ne 0) {
    & $venvPython -m pip install --disable-pip-version-check html5lib
    if ($LASTEXITCODE -ne 0) { throw "Cannot install html5lib in $venv" }
}
$env:PATH = "$(Join-Path $venv 'Scripts');$env:PATH"
$env:VIRTUAL_ENV = $venv

$buildDir = Join-Path $WorkDir "b"
# Qt's CMake looks for Python with FindPython3, which prefers the registered Pythons to the PATH:
# it is given the virtual environment's
$venvPythonCMake = $venvPython.Replace("\", "/")
$common = @("--version", $version, "--output-folder", $buildDir, "--settings", "build_type=Release",
            "-c", "tools.cmake.cmaketoolchain:extra_variables={'Python3_EXECUTABLE': '$venvPythonCMake'}") + $optionArgs
if ($Jobs -gt 0) {
    # Two limits: Conan's for Qt's own ninja, and NINJAFLAGS for the second ninja it runs to build
    # Chromium, which does not get the first one's -j (see qtwebengine/cmake/Functions.cmake)
    $common += @("-c", "tools.build:jobs=$Jobs")
    $env:NINJAFLAGS = "-j$Jobs"
}

if (-not $ExportOnly) {
    # Qt's sources, downloaded and patched once
    $sourceDone = Join-Path $WorkDir "src\.ezwg_source_done"
    if (-not (Test-Path $sourceDone)) {
        if (Test-Path (Join-Path $WorkDir "src")) {
            throw "$WorkDir\src holds incomplete sources (an interrupted conan source): delete it and run again"
        }
        conan source $WorkDir --version $version
        if ($LASTEXITCODE -ne 0) { throw "conan source failed" }
        New-Item -ItemType File -Path $sourceDone | Out-Null
    }
    # Chromium reads the output of icacls as UTF-8 (the recipe sets PYTHONUTF8=1). On a non-English
    # Windows, icacls writes accented characters in the OEM code page and the build stops with a
    # UnicodeDecodeError: undecodable bytes are replaced instead. The script only looks for ACL
    # names in that output; when they are not found (localized), it sets the ACL again: harmless.
    $chromiumCommon = Join-Path $WorkDir "src\qtwebengine\src\3rdparty\chromium\testing\scripts\common.py"
    $commonText = [IO.File]::ReadAllText($chromiumCommon)
    $icaclsCall = "stderr=subprocess.STDOUT,`n                                            universal_newlines=True)"
    if ($commonText.Contains($icaclsCall)) {
        $commonText = $commonText.Replace($icaclsCall, "stderr=subprocess.STDOUT,`n                                            universal_newlines=True, errors='replace')")
        [IO.File]::WriteAllText($chromiumCommon, $commonText)
    } elseif (-not $commonText.Contains("universal_newlines=True, errors='replace')")) {
        throw "Chromium's testing/scripts/common.py changed: cannot patch its icacls call"
    }
    # Resumes an interrupted build: CMake and ninja only redo what is missing. The CMake cache is
    # deleted first: the recipe's toolchain sets the options as non-forced cache variables, which
    # the values cached by a former configure would override (a changed option would be ignored).
    $cmakeCache = Join-Path $buildDir "build\CMakeCache.txt"
    if (Test-Path $cmakeCache) { Remove-Item -Force $cmakeCache }
    conan build $WorkDir @common --build=missing
    if ($LASTEXITCODE -ne 0) { throw "conan build failed" }
}

conan export-pkg $WorkDir @common
if ($LASTEXITCODE -ne 0) { throw "conan export-pkg failed" }

Write-Host "Done: qt/$version is in the Conan cache. Run ./configure.ps1"
