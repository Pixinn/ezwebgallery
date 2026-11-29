# Installs the dependencies of EZWebGallery with Conan (see conanfile.py), for Debug and Release.
# Then: cmake --preset conan-default ; cmake --build --preset conan-release (or conan-debug)
#
# Qt 6 with QtWebEngine cannot be built here, inside the Conan cache (paths too long for the
# compiler): build it once with scripts/build_qt_windows.ps1 before running this script.

$platform = "windows"
$buildDir  = "build/$platform"

Write-Host "Platform : $platform"
Write-Host "Build dir: $buildDir"

New-Item -ItemType Directory -Force -Path $buildDir | Out-Null

if (Test-Path CMakeUserPresets.json) { Remove-Item CMakeUserPresets.json }

# Conan Center's ImageMagick does not support Windows: this recipe repackages the official build
conan export recipes/imagemagick-windows
if ($LASTEXITCODE -ne 0) { Write-Error "conan export (imagemagick-windows) failed"; exit 1 }

# innoextract, used to unpack ImageMagick's installer, only builds in C++14
$common = @("--output-folder=$buildDir", "--build=missing", "-s:b", "innoextract/*:compiler.cppstd=14")

# Debug: only EZWebGallery is built in Debug, with the release CRT; its dependencies are the
# Release ones (see conanfile.py)
conan install . @common --settings build_type=Release --settings "&:build_type=Debug" --settings "&:compiler.runtime_type=Release"
if ($LASTEXITCODE -ne 0) { Write-Error "conan install (Debug) failed"; exit 1 }

conan install . @common --settings build_type=Release
if ($LASTEXITCODE -ne 0) { Write-Error "conan install (Release) failed"; exit 1 }

Write-Host "Done. Run: cmake --preset conan-default"
