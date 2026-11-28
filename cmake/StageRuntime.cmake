# Windows: copies the DLLs of the Conan dependencies (Qt and what it uses, ImageMagick and its
# coders) and ImageMagick's configuration files next to the executable. windeployqt then adds what
# Qt loads at run time (plugins, QtWebEngineProcess.exe and its resources).
#   cmake "-DDLL_DIRS=<dir>|<dir>..." -DMAGICK_DIR=<dir> -DDEST=<exe dir> -P StageRuntime.cmake
# The directories are separated with "|": a ";" list does not survive a custom command.

if(NOT DEST)
    message(FATAL_ERROR "StageRuntime.cmake: DEST is not set")
endif()

string(REPLACE "|" ";" dll_dirs "${DLL_DIRS}")
foreach(dir IN LISTS dll_dirs)
    file(GLOB dlls "${dir}/*.dll")
    if(dlls)
        file(COPY ${dlls} DESTINATION "${DEST}")
    endif()
endforeach()

if(MAGICK_DIR)
    file(GLOB configs "${MAGICK_DIR}/*.xml")
    if(configs)
        file(COPY ${configs} DESTINATION "${DEST}")
    endif()
endif()
