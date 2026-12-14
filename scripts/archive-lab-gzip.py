"""Read-only loopback gzip static server for the archive performance lab."""
import argparse
import gzip
import io
import os
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial

@lru_cache(maxsize=64)
def encoded_file(path, mtime_ns, size):
    return gzip.compress(Path(path).read_bytes(), compresslevel=6, mtime=0)

class GzipHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = Path(self.translate_path(self.path))
        # Preserve standard directory redirects and default behavior.
        if path.is_dir():
            from urllib.parse import urlsplit
            if not urlsplit(self.path).path.endswith("/"):
                return super().send_head()
            path = path / "index.html"
        mime = self.guess_type(str(path))
        accepts_gzip = any(
            item.strip().split(";")[0].lower() == "gzip"
            and "q=0" not in item.replace(" ", "")
            for item in self.headers.get("Accept-Encoding", "").split(",")
        )
        if not accepts_gzip or not path.is_file() or not (
            mime.startswith("text/") or mime in ("application/javascript", "application/json", "image/svg+xml")
        ):
            return super().send_head()
        info = path.stat()
        data = encoded_file(str(path), info.st_mtime_ns, info.st_size)
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Last-Modified", self.date_time_string(info.st_mtime))
        self.end_headers()
        return io.BytesIO(data)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", default=".")
    parser.add_argument("--port", required=True, type=int)
    args = parser.parse_args()
    handler = partial(GzipHandler, directory=os.path.abspath(args.directory))
    ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()
