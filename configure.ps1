# Installs the dependencies of EZWebGallery with Conan (see conanfile.py), for Debug and Release.
# Then: cmake --preset conan-default ; cmake --build --preset conan-release (or conan-debug)
#
# The first run builds Qt 5.15 with QtWebEngine: it takes hours and needs Python 2.7 in the PATH
# as python2.exe.

$platform = "windows"
$buildDir  = "build/$platform"

Write-Host "Platform : $platform"
Write-Host "Build dir: $buildDir"

New-Item -ItemType Directory -Force -Path $buildDir | Out-Null

if (Test-Path CMakeUserPresets.json) { Remove-Item CMakeUserPresets.json }

# ImageMagick 6 is not on Conan Center: its recipe is in this repository
conan export recipes/imagemagick6
if ($LASTEXITCODE -ne 0) { Write-Error "conan export (imagemagick6) failed"; exit 1 }

# innoextract, used to unpack ImageMagick's installer, only builds in C++14
$common = @("--output-folder=$buildDir", "--build=missing", "-s:b", "innoextract/*:compiler.cppstd=14")

# Debug: only EZWebGallery is built in Debug, with the release CRT; its dependencies are the
# Release ones (see conanfile.py)
conan install . @common --settings build_type=Release --settings "&:build_type=Debug" --settings "&:compiler.runtime_type=Release"
if ($LASTEXITCODE -ne 0) { Write-Error "conan install (Debug) failed"; exit 1 }

conan install . @common --settings build_type=Release
if ($LASTEXITCODE -ne 0) { Write-Error "conan install (Release) failed"; exit 1 }

Write-Host "Done. Run: cmake --preset conan-default"
