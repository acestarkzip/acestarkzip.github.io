"""Compare public article media attributes with the checked-out release."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_article=0
        self.items=[]
    def handle_starttag(self,tag,attrs):
        if tag=="article":
            self.in_article+=1
        if tag=="img" and self.in_article:
            data=dict(attrs)
            self.items.append(tuple(data.get(k) for k in ("src","srcset","sizes","loading","decoding","fetchpriority","width","height","alt")))
    def handle_endtag(self,tag):
        if tag=="article":
            self.in_article=max(0,self.in_article-1)
def images(text):
    parser=Images()
    parser.feed(text)
    return parser.items
paths=[
    "archive/robot-learning-gait-policies/index.html",
    "archive/llm-02-design-image-processing-guide/index.html",
    "en/archive/openusd-01-physical-ai-omniverse/index.html",
    "en/archive/openusd-02-stage-scene-graph/index.html",
]
for source,public in zip(paths,sys.argv[1:],strict=True):
    expected=Path(source).read_text(encoding="utf-8")
    actual=Path(public).read_text(encoding="utf-8")
    if images(expected)!=images(actual):
        raise SystemExit("Public image attributes differ: "+source)
    expected_svg=re.findall(r"<svg\b[\s\S]*?</svg>",expected)
    actual_svg=re.findall(r"<svg\b[\s\S]*?</svg>",actual)
    if expected_svg:
        if len(expected_svg)!=len(actual_svg) or any("<!--" in s for s in actual_svg):
            raise SystemExit("Public SVG count or comment state differs: "+source)
    print("PUBLIC_MEDIA_VERIFIED "+source,flush=True)
