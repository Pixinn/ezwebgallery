# Places the "data" and "skins" directories EZWebGallery needs next to its executable, as
# scripts/prepare_release.bat used to do for a release, so the build tree can be run as is.
#   cmake -DSOURCE_DIR=<repo> -DMINJS_DIR=<dir holding ezwg-min.js> -DDEST=<exe dir> -P StageData.cmake
# file(COPY) skips the files that are already up to date.

foreach(var SOURCE_DIR MINJS_DIR DEST)
    if(NOT ${var})
        message(FATAL_ERROR "StageData.cmake: ${var} is not set")
    endif()
endforeach()

# Restaged from scratch: a file removed from web/ must not linger in the build tree, from where
# it would be copied into every generated gallery.
file(REMOVE_RECURSE "${DEST}/data")

# The web files, except the gallery's own scripts (resources/javascript/*.js): only their
# minified concatenation, ezwg-min.js, is shipped.
file(COPY "${SOURCE_DIR}/web/" DESTINATION "${DEST}/data"
     REGEX "/resources/javascript/[^/]+\\.js$" EXCLUDE
     PATTERN ".DS_Store" EXCLUDE PATTERN "*.bak" EXCLUDE)
file(COPY "${MINJS_DIR}/ezwg-min.js" "${MINJS_DIR}/ezwg-min.js.map"
     DESTINATION "${DEST}/data/resources/javascript")

file(COPY "${SOURCE_DIR}/skins/" DESTINATION "${DEST}/skins"
     PATTERN "Thumbs.db" EXCLUDE)
