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
# Usage: scripts/build_qt_windows.ps1 [-WorkDir C:\qtb] [-ExportOnly]
# -ExportOnly: only puts an already built Qt (in <WorkDir>\b) in the Conan cache.
# The work folder can be deleted afterwards.

param([string]$WorkDir = "C:\qtb", [switch]$ExportOnly)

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

# QtWebEngine's configure takes the first "python" of the PATH to run Chromium's build scripts, and
# some of them only work with Python 2. Python 2 installers only provide python2.exe beside
# Python 3's python.exe: a python.exe copy of python2.exe goes first in the PATH. Its folder has
# no space, as the path ends up in ninja command lines.
$python2 = Get-Command python2 -ErrorAction SilentlyContinue
if (-not $python2) { throw "Python 2.7 must be in the PATH as python2.exe" }
$shimDir = Join-Path $WorkDir "py2"
New-Item -ItemType Directory -Force -Path $shimDir | Out-Null
Copy-Item -Force $python2.Source (Join-Path $shimDir "python.exe")
$env:PATH = "$shimDir;$(Split-Path $python2.Source);$env:PATH"

# qmake installs in the prefix given at configure time. In the cache that is the package folder; in
# the local flow it is the build output folder ($WorkDir\b): when export-pkg then calls package(),
# Qt is installed there instead of in the package folder, where the recipe looks for it. The
# recipe copy is patched to also copy the installed files into the package folder, right after
# installing them; the rest of package() is unchanged. This gives the package its own recipe
# revision, which the version range of conanfile.py resolves to as the newest one in the cache.
$recipe = Join-Path $WorkDir "conanfile.py"
$recipeText = [IO.File]::ReadAllText($recipe)
$installLine = '            self.run(f"{self._make_program()} install")'
$patchMarker = "# build_qt_windows.ps1:"
if (-not $recipeText.Contains($patchMarker)) {
    if (-not $recipeText.Contains($installLine)) { throw "The qt recipe changed: cannot patch its package() method" }
    $patch = $installLine + @"

        $patchMarker built in the local flow, Qt was installed in the build output folder (its prefix)
        if os.path.normcase(os.path.abspath(self.build_folder)) != os.path.normcase(os.path.abspath(self.package_folder)):
            for folder in os.listdir(self.build_folder):
                if os.path.isdir(os.path.join(self.build_folder, folder)) and folder != "build_folder":
                    copy(self, "*", os.path.join(self.build_folder, folder), os.path.join(self.package_folder, folder))
"@
    [IO.File]::WriteAllText($recipe, $recipeText.Replace($installLine, $patch.Replace("`r`n", "`n")))
}

$buildDir = Join-Path $WorkDir "b"
if (-not $ExportOnly -and (Test-Path (Join-Path $buildDir "build_folder"))) {
    throw "$buildDir already holds a build: the qt recipe cannot build over it. Delete it to start over."
}
$common = @("--version", $version, "--output-folder", $buildDir, "--settings", "build_type=Release") + $optionArgs

if (-not $ExportOnly) {
    if (-not (Test-Path (Join-Path $WorkDir "qt5"))) {
        conan source $WorkDir --version $version
        if ($LASTEXITCODE -ne 0) { throw "conan source failed" }
    }
    conan build $WorkDir @common --build=missing
    if ($LASTEXITCODE -ne 0) { throw "conan build failed" }
}

conan export-pkg $WorkDir @common
if ($LASTEXITCODE -ne 0) { throw "conan export-pkg failed" }

Write-Host "Done: qt/$version is in the Conan cache. Run ./configure.ps1"

