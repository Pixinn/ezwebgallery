# Builds EZWebGallery in Release and installs it, with everything it needs to run, in
# ../distribution/windows (next to the repository), which deployment/windows/Setup_EZWebGallery.nsi
# packages. Also writes deployment/windows/version.nsh for the installer.
#
# Usage: scripts/prepare_release.ps1 [-Version x.yy]
# The version defaults to the one of the CMake project. Run ./configure.ps1 first.

param([string]$Version = "")

$ErrorActionPreference = "Stop"
$root     = Resolve-Path (Join-Path $PSScriptRoot "..")
$buildDir = Join-Path $root "build/windows/build"
$distDir  = Join-Path $root "../distribution/windows"

Push-Location $root
try {
    cmake --preset conan-default
    if ($LASTEXITCODE -ne 0) { throw "CMake configuration failed" }
    cmake --build --preset conan-release
    if ($LASTEXITCODE -ne 0) { throw "Build failed" }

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
