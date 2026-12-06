"""Check the website/Notion content-generation contract without deploying."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "index.html": "SSS_ROBOTICS_LATEST_POSTS",
    "en/index.html": "SSS_ENGLISH_HOME_LIBRARY",
    "archive/index.html": "SSS_STATIC_ARCHIVE",
    "en/archive/index.html": "SSS_ENGLISH_STATIC_ARCHIVE",
}
ASSETS = ("sss-assistant-config.js", "sss-assistant.js", "member-auth-ui.js", "visitor-counter.js")
NAV = re.compile(r'<nav\b[^>]*class="primary-nav"[^>]*>.*?</nav>', re.S)

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def text(path):
    return (ROOT / path).read_text(encoding="utf-8")

def nav_links(document):
    match = NAV.search(document)
    require(match, "Missing primary-nav")
    return [re.search(r'\bhref="([^"]+)"', tag).group(1) for tag in re.findall(r"<a\b[^>]*>", match.group()) if "language-switch" not in tag and re.search(r'\bhref="([^"]+)"', tag)]

def asset(document, name):
    matches = set(re.findall(r'/js/' + re.escape(name) + r'\?v=[\w.-]+', document))
    require(len(matches) == 1, f"Missing or ambiguous version for {name}")
    return matches.pop()

for path, marker in PAGES.items():
    document = text(path)
    start, end = "<!-- " + marker + "_START -->", "<!-- " + marker + "_END -->"
    require(document.count(start) == document.count(end) == 1 and document.index(start) < document.index(end), f"Invalid content markers: {path}")
    home = text("en/index.html" if path.startswith("en/") else "index.html")
    require(nav_links(document) == nav_links(home), f"Navigation differs from homepage: {path}")
    for name in ASSETS:
        require(asset(document, name) == asset(home, name), f"Asset version differs: {path}: {name}")

template = text("post.html")
require(nav_links(template) == nav_links(text("index.html")), "Article template navigation differs")
for name in ASSETS:
    require(asset(template, name) == asset(text("index.html"), name), f"Article template asset differs: {name}")
print("Website/Notion content contract passed")
