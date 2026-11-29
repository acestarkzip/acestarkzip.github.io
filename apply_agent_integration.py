#!/usr/bin/env python3
"""Add the SSS Robotics Assistant to all current and template HTML pages.

Run this file from the root of the GitHub Pages repository:
    python apply_agent_integration.py

Only script references are inserted. Existing page content and metadata are preserved.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
SCRIPT_TAGS = (
    '  <script src="/js/sss-assistant-config.js?v=20261129-v1" defer></script>\n'
    '  <script src="/js/sss-assistant.js?v=20261129-v1" defer></script>'
)
MARKER = "/js/sss-assistant.js"


def inject(path: Path) -> bool:
    original = path.read_text(encoding="utf-8")
    if MARKER in original:
        return False
    updated, count = re.subn(r"</body\s*>", SCRIPT_TAGS + "\n</body>", original, count=1, flags=re.I)
    if count != 1:
        # Fallback for unusual templates that close only the head.
        updated, count = re.subn(r"</head\s*>", SCRIPT_TAGS + "\n</head>", original, count=1, flags=re.I)
    if count != 1:
        raise RuntimeError(f"Could not find a safe insertion point in {path.relative_to(ROOT)}")
    # Path.write_text() does not accept ``newline`` on some Python versions.
    # Use Path.open() for consistent UTF-8 output with newline translation disabled.
    with path.open("w", encoding="utf-8", newline="") as file:
        file.write(updated)
    return True


def main() -> int:
    required = [ROOT / "index.html", ROOT / "blog.html"]
    missing = [p.name for p in required if not p.is_file()]
    if missing:
        print("[ERROR] Run this script from the extracted SSS Robotics site package/repository root.")
        print("Missing required files: " + ", ".join(missing))
        return 2

    targets = list(required[:])
    post_template = ROOT / "post.html"
    if post_template.is_file():
        targets.append(post_template)
    posts_dir = ROOT / "posts"
    if posts_dir.is_dir():
        targets.extend(sorted(posts_dir.rglob("index.html")))

    changed = 0
    skipped = 0
    for path in targets:
        if inject(path):
            changed += 1
            print(f"[UPDATED] {path.relative_to(ROOT)}")
        else:
            skipped += 1

    print(f"\nComplete: {changed} page(s) updated, {skipped} already had the assistant.")
    print("The existing page content, SEO metadata, article body, and Notion files were not modified.")
    assets = [
        ROOT / "js" / "sss-assistant-config.js",
        ROOT / "js" / "sss-assistant.js",
        ROOT / "css" / "sss-assistant.css",
    ]
    missing_assets = [str(p.relative_to(ROOT)) for p in assets if not p.is_file()]
    if missing_assets:
        print("[WARNING] Missing assistant assets: " + ", ".join(missing_assets))
        print("Copy the matching files from the setup package before publishing.")
    else:
        print("Assistant JS/CSS assets: present")
    print("The post.html template is updated so newly generated static posts can load the assistant too.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
