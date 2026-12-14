"""Server lokal untuk AR Dapur (tes + menyimpan hasil tools/build.html dan tools/thumbs.html).
Jalankan: python tools/server.py  -> buka http://localhost:8082/
"""
import http.server
import os
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        if url.path != "/save":
            self.send_error(404)
            return
        rel = urllib.parse.parse_qs(url.query)["path"][0]
        target = os.path.normpath(os.path.join(ROOT, rel))
        if not target.startswith(ROOT + os.sep) or not rel.startswith(("models/", "img/")):
            self.send_error(403)
            return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        with open(target, "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(f"saved {rel} {len(data)} bytes".encode())


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", 8082), Handler).serve_forever()
