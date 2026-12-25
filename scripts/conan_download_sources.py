"""Downloads the export sources (patches...) of a recipe from a remote into the Conan cache.

Conan 2 only fetches them when it builds the package in its cache. build_qt_windows.ps1 builds
it outside the cache, from a copy of the recipe, so it fetches them with this script first.
Usage: python conan_download_sources.py <name/version#revision> <remote>
Uses Conan's internal client API (Conan 2.x).
"""
import os
import sys

from conan.api.conan_api import ConanAPI
from conan.internal.conan_app import ConanApp
try:
    from conan.api.model import RecipeReference
except ImportError:  # Older Conan 2 versions
    from conans.model.recipe_ref import RecipeReference


def main():
    ref = RecipeReference.loads(sys.argv[1])
    api = ConanAPI()
    remote = api.remotes.get(sys.argv[2])
    app = ConanApp(api)
    layout = app.cache.recipe_layout(ref)
    sources = layout.export_sources()
    if not (os.path.isdir(sources) and os.listdir(sources)):
        app.remote_manager.get_recipe_sources(ref, layout, remote)
    print(layout.export_sources())


if __name__ == "__main__":
    main()
