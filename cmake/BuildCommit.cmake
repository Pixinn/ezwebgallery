# Writes buildcommit.h, read by src/global/CPlatform.cpp:
#   #define BUILD_COMMIT "1a2b3c4d"
# The first 8 characters of the commit the sources are at. Uncommitted changes are not reported.
# Empty when it is unknown: sources without their git repository (an archive), or git not found.
# Run on every build with:
#   cmake -DSOURCE_DIR=<repo> -DGIT=<git executable> -DOUTPUT=<file> -P BuildCommit.cmake
# The file is only rewritten when the commit changes: the files including it are not recompiled on
# every build.

foreach(var SOURCE_DIR OUTPUT)
    if(NOT ${var})
        message(FATAL_ERROR "BuildCommit.cmake: ${var} is not set")
    endif()
endforeach()

set(commit "")
# .git is looked for: git would otherwise report the commit of a repository enclosing the sources
if(GIT AND EXISTS "${SOURCE_DIR}/.git")
    execute_process(COMMAND "${GIT}" rev-parse --verify HEAD
                    WORKING_DIRECTORY "${SOURCE_DIR}"
                    OUTPUT_VARIABLE head OUTPUT_STRIP_TRAILING_WHITESPACE
                    ERROR_VARIABLE error RESULT_VARIABLE status)
    if(status EQUAL 0)
        string(SUBSTRING "${head}" 0 8 commit)
    else()
        message(WARNING "The commit is unknown: ${error}")
    endif()
endif()

set(content "#define BUILD_COMMIT \"${commit}\"\n")
if(EXISTS "${OUTPUT}")
    file(READ "${OUTPUT}" previous)
    if(previous STREQUAL content)
        return()
    endif()
endif()
file(WRITE "${OUTPUT}" "${content}")
