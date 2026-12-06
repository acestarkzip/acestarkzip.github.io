#!/usr/bin/env python3
"""Build an isolated static UI preview from tracked website files only."""
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".staging-build"
STATIC_DIRS = {"account", "archive", "community", "css", "en", "images", "js", "posts", "privacy", "terms", "videos", "TIL"}
ROOT_FILES = {"index.html", "blog.html", "post.html", "favicon.ico", "favicon.png", "favicon-64.png", "apple-touch-icon.png", "seo-slugs.json"}
EXTENSIONS = {".html", ".css", ".js", ".json", ".md", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".mp4", ".webm", ".woff", ".woff2", ".avif"}

def included(path):
    return (len(path.parts) == 1 and path.name in ROOT_FILES) or (
        len(path.parts) > 1 and path.parts[0] in STATIC_DIRS and path.suffix.lower() in EXTENSIONS
        and not any(p.startswith(".") for p in path.parts))

def transform_html(content):
    # Do not redirect internal links back to production; all local API paths hit the preview.
    content = re.sub(r'https?://(?:www\.)?sssrobotics\.com(?=/|["\'])', "", content, flags=re.I)
    content = re.sub(r'<script\b[^>]*src=["\'][^"\']*(?:visitor-counter\.js|cloudflareinsights\.com)[^"\']*["\'][^>]*>.*?</script\s*>', "", content, flags=re.I|re.S)
    content = re.sub(r'<base\b[^>]*>', "", content, flags=re.I)
    badge = '<div style="position:fixed;bottom:0;left:0;z-index:2147483647;background:#ffd166;color:#171717;padding:5px 12px;font:12px sans-serif;pointer-events:none">STAGING · UI ONLY · NO REAL DATA</div>'
    content = re.sub(r'</body\s*>', lambda m: badge + m.group(), content, count=1, flags=re.I)
    return content

def build():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    tracked = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z"]).decode().split("\0")
    count = 0
    for name in filter(None, tracked):
        rel = Path(name)
        if not included(rel):
            continue
        src, dest = ROOT / rel, OUT / rel
        if src.is_symlink() or not src.is_file():
            raise RuntimeError(f"Unexpected asset: {rel}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        if rel.suffix.lower() == ".html":
            dest.write_text(transform_html(src.read_text(encoding="utf-8")), encoding="utf-8")
        else:
            shutil.copyfile(src, dest)
        count += 1
    (OUT / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
    print(f"Built {count} tracked preview assets at {OUT}")

if __name__ == "__main__":
    build()
