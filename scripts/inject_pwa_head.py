#!/usr/bin/env python3
"""주요 페이지 <head>에 PWA 태그를 한 번만 삽입한다 (여러 번 실행해도 안전)."""
import pathlib, sys

PAGES = [
    "index.html", "en/index.html", "archive/index.html", "en/archive/index.html",
    "community/index.html", "account/index.html", "post.html",
    "privacy/index.html", "terms/index.html", "en/privacy/index.html", "en/terms/index.html",
]
SNIPPET = (
    '<!-- PWA -->\n'
    '<link rel="manifest" href="/manifest.webmanifest">\n'
    '<meta name="mobile-web-app-capable" content="yes">\n'
    '<meta name="apple-mobile-web-app-capable" content="yes">\n'
    '<meta name="apple-mobile-web-app-title" content="SSS Robotics">\n'
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
    '<script src="/js/pwa-register.js" defer></script>\n'
)
root = pathlib.Path(__file__).resolve().parent.parent
for rel in PAGES:
    p = root / rel
    if not p.exists():
        print("skip (missing):", rel); continue
    s = p.read_text(encoding="utf-8")
    if "manifest.webmanifest" in s:
        print("already:", rel); continue
    if "</head>" not in s:
        print("no </head>:", rel); continue
    p.write_text(s.replace("</head>", SNIPPET + "</head>", 1), encoding="utf-8")
    print("patched:", rel)
