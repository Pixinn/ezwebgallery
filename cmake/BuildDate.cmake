# Writes builddate.h, read by src/global/CPlatform.cpp, as scripts/date.py used to:
#   #define BUILD_DATE "YYYY-MM-DD HH:MM:SS"
# Run on every build with: cmake -DOUTPUT=<file> -P BuildDate.cmake
# CPlatform only uses the day, so the file is only rewritten when the day changes: the files
# including it are not recompiled on every build.

if(NOT OUTPUT)
    message(FATAL_ERROR "BuildDate.cmake: OUTPUT is not set")
endif()

string(TIMESTAMP today "%Y-%m-%d")
if(EXISTS "${OUTPUT}")
    file(READ "${OUTPUT}" previous)
    if(previous MATCHES "\"${today} ")
        return()
    endif()
endif()

string(TIMESTAMP now "%Y-%m-%d %H:%M:%S")
file(WRITE "${OUTPUT}" "#define BUILD_DATE \"${now}\"\n")
