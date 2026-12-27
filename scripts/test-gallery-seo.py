"""Verify generated gallery and project SEO HTML against the public album feed."""
import json, re, sys
from pathlib import Path
from html.parser import HTMLParser
from xml.etree import ElementTree as ET
from urllib.parse import urlsplit

ROOT=Path('.')
SITE='https://www.sssrobotics.com'
NS={'s':'http://www.sitemaps.org/schemas/sitemap/0.9','i':'http://www.google.com/schemas/sitemap-image/1.1','v':'http://www.google.com/schemas/sitemap-video/1.1'}
class Page(HTMLParser):
    def __init__(self,path):
        super().__init__(); self.hrefs=[]; self.canonical=[]; self.alts=[]; self.images=[]; self.videos=[]
        self.feed(path.read_text())
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='a' and 'href' in a:self.hrefs.append(a['href'])
        if tag=='link' and a.get('rel')=='canonical':self.canonical.append(a['href'])
        if tag=='link' and a.get('rel')=='alternate' and a.get('hreflang'):self.alts.append(a['href'])
        if tag=='img':self.images.append(a)
        if tag=='video':self.videos.append(a)

def file_for(path):return ROOT/path.lstrip('/')/'index.html'
albums=json.loads(Path(sys.argv[1]).read_text())
manifest=json.loads(Path('data/gallery-pages.json').read_text())
slugs={a['id']:a['slug'] for a in manifest}
assert len(slugs)==len(manifest)==len(set(slugs.values()))
urls=ET.parse('sitemap.xml').getroot().findall('s:url',NS)
by_url={u.findtext('s:loc',namespaces=NS):u for u in urls}
assert len(by_url)==len(urls),'duplicate sitemap URLs'
for pref in ('','/en'):
    listing=Page(file_for(pref+'/gallery/'))
    project=Page(file_for(pref+'/projects/'))
    hub=Page(file_for(pref+'/projects/baekgu/'))
    assert pref+'/projects/baekgu/' in project.hrefs
    assert hub.canonical==[SITE+pref+'/projects/baekgu/']
    assert SITE+pref+'/projects/baekgu/' in by_url
    html=file_for(pref+'/projects/baekgu/').read_text()
    # The dedicated page must survive the daily rebuild: own body, every album linked once, search aliases in structured data.
    assert '<main class="project-collection-main bk">' in html and 'pc-showcase' not in html and 'new-records' not in html
    for name in ('백구 프로젝트','백구프로젝트','백구 로봇','백구로봇'):assert '"'+name+'"' in html,name
    assert len(re.findall(r'<h1[ >]',html))==1
    for card in re.findall(r'data-project-id="[^"]+" href="([^"]+)"',file_for(pref+'/projects/').read_text()):
        if 'baekgu' in card:assert hub.hrefs.count(card)==1,card
    for a in albums:
        path=pref+'/gallery/'+slugs[a['id']]+'/'
        assert path in listing.hrefs,path
        page=Page(file_for(path))
        assert page.canonical==[SITE+path],path
        assert set(page.alts)=={SITE+'/gallery/'+slugs[a['id']]+'/',SITE+'/en/gallery/'+slugs[a['id']]+'/'}
        entry=by_url[SITE+path]
        for m in a['media']:
            if m.get('thirdParty'):continue
            if m['type']=='photo':
                assert SITE+m['src'] in [x.text for x in entry.findall('i:image/i:loc',NS)],path
            if m['type']=='video' and m.get('poster') and re.match(r'^/api/gallery/media/[a-f0-9-]{36}',m['src']):
                ident=urlsplit(m['src']).path.rsplit('/',1)[-1]
                vp=path+'video-'+ident+'/'
                assert vp in page.hrefs,vp
                w=Page(file_for(vp))
                assert w.canonical==[SITE+vp] and len(w.videos)==1
                video=w.videos[0]
                assert video.get('src')==m['src'] and video.get('preload')=='none' and 'autoplay' not in video
                assert by_url[SITE+vp].findtext('v:video/v:content_loc',namespaces=NS)==SITE+m['src']
for slug,article in json.loads(Path('data/gallery-articles.json').read_text()).items():
    assert Path('archive',article,'index.html').exists(),(slug,'missing article',article)
sizes=json.loads(Path('data/gallery-media-sizes.json').read_text())
assert all(len(v)==2 and min(v)>0 for v in sizes.values())
for page in list(Path('.').glob('gallery/*/video-*/index.html'))+list(Path('.').glob('en/gallery/*/video-*/index.html')):
    h1=re.search(r'<h1>([^<]*)</h1>',page.read_text())[1]
    assert 0<len(h1)<=170,(str(page),len(h1))
    note=re.search(r'<p class="ga-text">([^<]*)</p>',page.read_text())
    assert not note or not note[1].startswith(h1),(str(page),'the text repeats the heading')
print(f'PASS: {len(albums)} published album pages per language, canonical/hreflang, static links, image/video sitemap, video player and project hub')
