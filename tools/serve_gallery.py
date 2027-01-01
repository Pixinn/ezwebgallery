"""Serves a generated gallery on this computer only, without changing any of its files.

python serve_gallery.py <gallery folder> [--sources <repository>/web] [--port 8765]

--sources: loads the readable scripts and style sheets of the repository instead of the gallery's
minified ezwg-min.js and its copies of common.css, index.css and viewer.css.
"""
import argparse
import io
import re
import sys
import urllib.parse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MIN_JS = re.compile(rb'<script src="resources/javascript/ezwg-min\.js[^"]*"[^>]*></script>')
REVALIDATED = (".html", ".js", ".css", ".json")


class Server(ThreadingHTTPServer):
    allow_reuse_address = False  # On Windows, two servers could otherwise share the port


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"}

    def __init__(self, *args, overlay, index, **kwargs):
        self.overlay = overlay
        self.index = index
        super().__init__(*args, **kwargs)

    def relative(self):
        return urllib.parse.unquote(urllib.parse.urlsplit(self.path).path).lstrip("/")

    def translate_path(self, path):
        return str(self.overlay.get(self.relative()) or super().translate_path(path))

    def send_head(self):
        if self.index is None or self.relative() not in ("", "index.html"):
            return super().send_head()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(self.index)))
        self.end_headers()
        return io.BytesIO(self.index)

    def end_headers(self):
        # The code is always up to date after a reload. The photos keep the browser's normal caching.
        if self.relative() == "" or self.relative().endswith(REVALIDATED):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("gallery", type=Path)
    parser.add_argument("--sources", type=Path)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()

    page = args.gallery / "index.html"
    if not page.is_file():
        sys.exit(f"Not a gallery, no index.html: {args.gallery}")

    overlay, index = {}, None
    if args.sources:
        scripts = args.sources / "resources" / "javascript"
        # Same order as in CMakeLists.txt: C*.js sorted, then start.js
        modules = sorted(scripts.glob("C*.js"), key=lambda p: p.name) + [scripts / "start.js"]
        styles = [args.sources / "resources" / "css" / n for n in ("common.css", "index.css", "viewer.css")]
        missing = [str(p) for p in modules + styles if not p.is_file()]
        if missing or len(modules) == 1:
            sys.exit(f"Sources not found in {args.sources}: {missing}")
        overlay = {f"resources/javascript/{p.name}": p for p in modules}
        overlay.update({f"resources/css/{p.name}": p for p in styles})
        tags = "\n        ".join(f'<script src="resources/javascript/{p.name}" defer></script>' for p in modules)
        index, count = MIN_JS.subn(lambda _: tags.encode(), page.read_bytes())
        if count != 1:
            sys.exit("This gallery's page does not load ezwg-min.js as version 1.00 does: serve it without --sources")

    handler = partial(Handler, directory=str(args.gallery), overlay=overlay, index=index)
    with Server(("127.0.0.1", args.port), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
