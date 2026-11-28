# Builds Conan Center's qt package, with QtWebEngine, OUTSIDE the Conan cache, then puts it in the
# cache: configure.ps1 then finds it there instead of building it.
#
# Why: QtWebEngine (Chromium) cannot be built in the Conan 2 cache on Windows. The compiler is
# given paths made of its working directory, many "../" and the Chromium source path, which
# exceed MAX_PATH (260) inside the cache's deep folders, and cl.exe does not support long paths:
#   fatal error C1083: Cannot open source file: '../../../../../../../../qt.../s/qt5/qtwebengine/...'
# Built from a short folder (C:\qtb by default) with Conan's local flow (conan source / build /
# export-pkg), the paths stay short. The recipe is Conan Center's, unchanged: it is copied from
# the cache, so the package has the same recipe revision and the same package id as the one
# configure.ps1 asks for (the options are read from this project's dependency graph).
#
# Requirements: Python 2.7 in the PATH as python2.exe. Takes hours.
# Usage: scripts/build_qt_windows.ps1 [-WorkDir C:\qtb]
# The work folder can be deleted afterwards.

param([string]$WorkDir = "C:\qtb")

# Exit codes are checked: with "Stop", Windows PowerShell 5.1 aborts on anything conan writes to stderr
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

# The qt reference and options this project uses (the Release dependencies, see conanfile.py)
conan export (Join-Path $root "recipes/imagemagick6") 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "conan export (imagemagick6) failed" }
$graphJson = conan graph info $root --settings build_type=Release --format=json 2>$null
if ($LASTEXITCODE -ne 0) { throw "conan graph info failed" }
$graph = $graphJson | ConvertFrom-Json
$qtNode = $graph.graph.nodes.PSObject.Properties.Value | Where-Object { $_.name -eq "qt" -and $_.context -eq "host" } | Select-Object -First 1
if (-not $qtNode) { throw "qt is not in the dependency graph" }
$version = $qtNode.version
$recipeRef = $qtNode.ref   # name/version#revision
Write-Host "Qt recipe: $recipeRef"

$optionArgs = @()
foreach ($option in $qtNode.options.PSObject.Properties) {
    if ($null -ne $option.Value -and "$($option.Value)" -ne "") {
        $optionArgs += @("-o", "&:$($option.Name)=$($option.Value)")
    }
}

# The recipe, copied from the cache
conan download $recipeRef -r conancenter --only-recipe 2>$null | Out-Null
$exportDir  = conan cache path $recipeRef
$sourcesDir = conan cache path $recipeRef --folder export_source
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
Copy-Item -Force (Join-Path $exportDir "*") $WorkDir -Exclude "conanmanifest.txt"
if (Test-Path $sourcesDir) { Copy-Item -Recurse -Force (Join-Path $sourcesDir "*") $WorkDir }

$buildDir = Join-Path $WorkDir "b"
$common = @("--version", $version, "--output-folder", $buildDir, "--settings", "build_type=Release") + $optionArgs

if (-not (Test-Path (Join-Path $WorkDir "qt5"))) {
    conan source $WorkDir --version $version
    if ($LASTEXITCODE -ne 0) { throw "conan source failed" }
}

conan build $WorkDir @common --build=missing
if ($LASTEXITCODE -ne 0) { throw "conan build failed" }

conan export-pkg $WorkDir @common
if ($LASTEXITCODE -ne 0) { throw "conan export-pkg failed" }

Write-Host "Done: qt/$version is in the Conan cache. Run ./configure.ps1"

