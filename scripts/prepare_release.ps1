# Builds EZWebGallery in Release and installs it, with everything it needs to run, in
# ../distribution/windows (next to the repository), which deployment/windows/Setup_EZWebGallery.nsi
# packages. Also writes deployment/windows/version.nsh for the installer.
#
# Usage: scripts/prepare_release.ps1 [-Version x.yy] [-DistDir <folder>] [-Force]
# The version defaults to the one of the CMake project. Run ./configure.ps1 first.
# An existing, non empty distribution folder is only replaced with -Force.

param([string]$Version = "", [string]$DistDir = "", [switch]$Force)

# Exit codes are checked: with "Stop", Windows PowerShell 5.1 aborts on anything a tool writes to stderr
$root     = Resolve-Path (Join-Path $PSScriptRoot "..")
$buildDir = Join-Path $root "build/windows/build"
$distDir  = if ($DistDir) { $DistDir } else { Join-Path $root "../distribution/windows" }

if ((Test-Path $distDir) -and (Get-ChildItem $distDir -Force | Select-Object -First 1) -and -not $Force) {
    Write-Error "$distDir is not empty: run with -Force to replace it"
    exit 1
}

Push-Location $root
try {
    cmake --preset conan-default
    if ($LASTEXITCODE -ne 0) { throw "CMake configuration failed" }
    cmake --build --preset conan-release
    if ($LASTEXITCODE -ne 0) { throw "Build failed" }

    # A fresh folder: no file of a former release (of another Qt...) must remain
    if (Test-Path $distDir) { Remove-Item -Recurse -Force $distDir }
    cmake --install $buildDir --config Release --prefix $distDir
    if ($LASTEXITCODE -ne 0) { throw "Installation failed" }
}
finally {
    Pop-Location
}

# Version numbers for the installer
if (-not $Version) {
    $cmakeLists = Get-Content (Join-Path $root "CMakeLists.txt") -Raw
    $Version = [regex]::Match($cmakeLists, 'project\(EZWebGallery VERSION ([0-9.]+)').Groups[1].Value
}
$buildDateHeader = Get-Content (Join-Path $buildDir "generated/builddate.h") -Raw
$buildDate = [regex]::Match($buildDateHeader, '"([0-9-]+) ').Groups[1].Value

$nsh = Join-Path $root "deployment/windows/version.nsh"
"!define BUILD_DATE `"$buildDate`"`r`n!define VERSION `"$Version`"`r`n" | Set-Content -Encoding ascii -NoNewline $nsh

Write-Host "VERSION   : $Version"
Write-Host "BUILD_DATE: $buildDate"
Write-Host "Done: $((Resolve-Path $distDir).Path)"
