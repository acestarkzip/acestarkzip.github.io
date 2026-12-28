// Keep the static HTML that crawlers read in step with the published gallery albums.
// Source of truth: GET /api/gallery/albums (published albums only, watermarked copies only).
// Updates: totals and album cards in gallery/ and en/gallery/, one page per published album (stable slugs recorded in
// data/gallery-pages.json, image sizes in data/gallery-media-sizes.json), individual public video watch pages, the gallery cards
// and gallery/project totals of both homepages, and sitemap.xml. js/gallery.js replaces the static cards with live data.
// Usage: node scripts/sync-gallery.mjs [--check] [--from albums.json] [--allow-shrink]
import {existsSync} from 'node:fs';
import {readFile,writeFile,mkdir,rm,access,readdir} from 'node:fs/promises';
import {arrow,baekguPage} from './baekgu-page.mjs';
const args=process.argv.slice(2),check=args.includes('--check'),from=args.includes('--from')?args[args.indexOf('--from')+1]:null;
const SITE='https://www.sssrobotics.com',changed=[];
const read=f=>readFile(f,'utf8'),exists=f=>access(f).then(()=>true,()=>false);
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const once=(s,re,to,what)=>{
  const n=[...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))].length;
  if(n!==1)throw Error(`${what}: expected exactly one match, found ${n}`);
  return s.replace(re,(...m)=>typeof to==='function'?to(...m):to);
};
const save=async(f,before,after)=>{
  if(before===after)return false;
  changed.push(f);
  if(!check){await mkdir(f.replace(/[^/]*$/,'')||'.',{recursive:true});await writeFile(f,after);}
  return true;
};

const LANG={
  ko:{prefix:'',home:'홈',gallery:'갤러리',brand:'S급로봇연구소',locale:'ko-KR',
    cat:{simulation:'시뮬레이션',robotics:'실물 로봇',research:'연구 활동',events:'현장·행사'},other:'연구',
    kind:{photo:'사진 앨범',video:'영상 앨범',mixed:'사진 + 영상'},photo:'사진',video:'영상',photo1:'사진',video1:'영상',date:'기록일',
    photos:n=>`사진 ${n}`,videos:n=>`영상 ${n}`,albums:n=>`${n}개 앨범`,
    archive:'관련 기술 글 읽기',devlog:'개발일지 읽기',all:'갤러리 전체보기',media:'기록 사진과 영상',play:'영상 재생',enlarge:'크게 보기',more:'관련 연구 앨범',about:'앨범 소개',siblings:'이 앨범의 다른 영상',album:'앨범 전체 보기',project:'백구 프로젝트 보기',records:'프로젝트 연구 기록'},
  en:{prefix:'/en',home:'HOME',gallery:'GALLERY',brand:'SSS Robotics',locale:'en-US',
    cat:{simulation:'Simulation',robotics:'Robotics',research:'Research',events:'Events'},other:'Research',
    kind:{photo:'PHOTO ALBUM',video:'VIDEO ALBUM',mixed:'PHOTO + VIDEO'},photo:'Photos',video:'Videos',photo1:'Photo',video1:'Video',date:'Recorded',
    photos:n=>`${n} photo${n===1?'':'s'}`,videos:n=>`${n} video${n===1?'':'s'}`,albums:n=>`${n} album${n===1?'':'s'}`,
    archive:'Read related research note',devlog:'Read the devlog',all:'View the full gallery',media:'Photos and videos',play:'Play video',enlarge:'Enlarge',more:'Related research albums',about:'About this album',siblings:'More videos in this album',album:'View the whole album',project:'View the BAEKGU project',records:'Project research records'}
};
// Korean text left in an English field is never published as English.
const text=(v,lang)=>{
  const s=String((typeof v==='string'?v:v?.[lang])||'').trim();
  return lang==='en'&&/[가-힣]/.test(s)?'':s;
};
const mediaURL=v=>typeof v==='string'&&/^(\/api\/gallery\/media\/[a-f0-9-]{36}(\?[\w=&.%-]*)?|https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/\w+\.jpg)$/.test(v)?v:'';
const thumbOf=m=>m.type==='photo'?mediaURL(m.thumb||m.src):m.type==='youtube'?mediaURL(`https://i.ytimg.com/vi/${m.id}/hqdefault.jpg`):mediaURL(m.poster);
// Same rule as coverOf() in js/gallery.js.
const coverOf=a=>{
  const first=t=>a.media.filter(m=>m.type===t).map(thumbOf).find(Boolean)||'';
  if(!a.photos)return first('video')||first('youtube')||mediaURL(a.cover);
  return mediaURL(a.cover)||first('photo')||first('youtube')||first('video');
};
const dot=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d.replaceAll('-','.'):'';
const abs=u=>u.startsWith('/')?SITE+u:u;

async function loadAlbums(){
  if(from)return JSON.parse(await read(from));
  const r=await fetch(SITE+'/api/gallery/albums',{headers:{'User-Agent':'sssrobotics-gallery-sync'},signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Album list: HTTP '+r.status);
  return r.json();
}
const valid=m=>m&&((['photo','video'].includes(m.type)&&mediaURL(m.src))||(m.type==='youtube'&&/^[\w-]{11}$/.test(m.id||'')));
const data=await loadAlbums();
if(!Array.isArray(data))throw Error('Album list is not an array');
const albums=data.filter(a=>a&&/^[\w-]+$/.test(a.id||'')&&text(a.title,'ko')&&text(a.title,'en')&&/^\d{4}-\d{2}-\d{2}$/.test(a.date||'')&&Array.isArray(a.media)).map((a,order)=>{
  // index = position in the album's full media list, which is what the viewer's ?media= expects.
  const media=a.media.map((m,index)=>({...m,index})).filter(valid),photos=media.filter(m=>m.type==='photo').length;
  return {...a,media,order,photos,videos:media.length-photos};
}).filter(a=>a.media.length).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||a.order-b.order);

const galleryKo=await read('gallery/index.html');
const before=Number(galleryKo.match(/data-stat="albums">(\d+)</)?.[1]||0);
if(!albums.length||(albums.length<before/2&&!args.includes('--allow-shrink')))throw Error(`Refusing to go from ${before} to ${albums.length} albums (use --allow-shrink if this is intended)`);

const manifest='data/gallery-pages.json',manifestBefore=await read(manifest),listed=JSON.parse(manifestBefore);
if(new Set(listed.flatMap(p=>[p.id,p.slug])).size!==listed.length*2||listed.some(p=>!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)))throw Error('data/gallery-pages.json: ids and slugs must be unique, slugs lowercase with hyphens');
const slugs=new Map(listed.map(p=>[p.id,p.slug]));
// Keep all previously issued slugs, including unpublished albums, so a title edit or
// republish cannot change its URL. New slugs contain a stable ID suffix.
const used=new Set(slugs.values());
for(const a of albums){
  if(slugs.has(a.id))continue;
  const base=text(a.title,'en').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,65).replace(/-$/,'')||'research-album';
  let slug=base+'-'+a.id.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12);
  for(let i=2;used.has(slug);i++)slug=base+'-'+a.id.toLowerCase().replace(/[^a-z0-9]/g,'')+'-'+i;
  used.add(slug);slugs.set(a.id,slug);listed.push({id:a.id,slug});
}
await save(manifest,manifestBefore,JSON.stringify(listed,null,2)+'\n');
if(albums.length!==data.length)throw Error('Invalid or untranslated published album; refusing to silently omit records');
const pages=albums;
// Related article of an album: the link set in the admin centre, or else the pair listed in data/gallery-articles.json.
const articles=JSON.parse(await read('data/gallery-articles.json'));
const articleOf=a=>text(a.archive,'ko')?a.archive:articles[slugs.get(a.id)]?{ko:`/archive/${articles[slugs.get(a.id)]}/`}:{};
const cardArticle=(a,lang)=>{const l=articleOf(a);return text(l,lang)||(lang==='en'&&existsSync('en'+l.ko+'index.html')?'/en'+l.ko:l.ko);};
const pagePath=(a,lang)=>`${LANG[lang].prefix}/gallery/${slugs.get(a.id)}/`;
const titleOf=(a,lang)=>text(a.title,lang);
const baekgu=a=>/백구|baekgu/i.test(titleOf(a,'ko')+' '+titleOf(a,'en'));
const videoID=m=>m.type==='video'&&!m.thirdParty&&thumbOf(m)&&m.src.match(/^\/api\/gallery\/media\/([a-f0-9-]{36})(?:\?|$)/)?.[1];
const videosOf=a=>a.media.filter(m=>videoID(m));
const watchPath=(a,lang,m)=>pagePath(a,lang)+'video-'+videoID(m)+'/';
// A video is named after its alt text or the first sentence of its caption, never the whole caption.
const firstSentence=(s,lang)=>{
  const first=(s.match(/^.+?[.!?](?=\s|$)/s)?.[0]||s).replace(/[.\s]+$/,'');
  return lang==='ko'?first.replace(/입니다$/,''):first;
};
const videoTitle=(a,lang,m)=>{
  const full=text(m.alt,lang)||text(m.caption,lang);
  if(!full)return titleOf(a,lang)+' · '+LANG[lang].video+' '+(a.media.filter(x=>x.type!=='photo').indexOf(m)+1);
  return firstSentence(full,lang);
};
const videoData=(a,lang,m)=>({'@type':'VideoObject',name:videoTitle(a,lang,m)+' · '+titleOf(a,lang),description:text(m.caption,lang)||text(m.alt,lang)||titleOf(a,lang),thumbnailUrl:abs(thumbOf(m)),contentUrl:abs(m.src),url:SITE+watchPath(a,lang,m),...(m.uploadDate&&/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(m.uploadDate)?{uploadDate:m.uploadDate}:{})});

/* ---------- image sizes ----------
   The album API has no sizes, so each thumbnail's size is read once and kept in data/gallery-media-sizes.json. */
const sizesFile='data/gallery-media-sizes.json',sizesBefore=await exists(sizesFile)?await read(sizesFile):'{}',sizes=JSON.parse(sizesBefore);
const assetOf=m=>String(m.type==='photo'?m.src:m.poster||'').match(/^\/api\/gallery\/media\/([a-f0-9-]{36})/)?.[1];
function imageSize(b){
  const tag=(s,e)=>b.toString('latin1',s,e);
  if(tag(0,4)==='RIFF'&&tag(8,12)==='WEBP'){
    const kind=tag(12,16);
    if(kind==='VP8X')return [b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1];
    if(kind==='VP8 ')return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];
    if(kind==='VP8L'){const n=b.readUInt32LE(21);return [(n&0x3fff)+1,((n>>>14)&0x3fff)+1];}
  }
  if(b[0]===0xff&&b[1]===0xd8)for(let i=2;i+9<b.length&&b[i]===0xff;i+=2+b.readUInt16BE(i+2))
    if(b[i+1]>=0xc0&&b[i+1]<=0xcf&&![0xc4,0xc8,0xcc].includes(b[i+1]))return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)];
  return null;
}
const unsized=[...new Map(albums.flatMap(a=>a.media).map(m=>[assetOf(m),thumbOf(m)])).entries()].filter(([id,src])=>id&&src&&!sizes[id]);
for(let i=0;i<unsized.length;i+=6)await Promise.all(unsized.slice(i,i+6).map(async([id,src])=>{
  try{
    const r=await fetch(abs(src),{headers:{'User-Agent':'sssrobotics-gallery-sync'},signal:AbortSignal.timeout(20000)}),size=r.ok&&imageSize(Buffer.from(await r.arrayBuffer()));
    if(size)sizes[id]=size;else throw Error(r.ok?'unknown format':'HTTP '+r.status);
  }catch(e){console.warn('Image size not read, using 16:10 for now: '+id+' ('+e.message+')');}
}));
await save(sizesFile,sizesBefore,'{\n'+Object.keys(sizes).sort().map(id=>`  "${id}": ${JSON.stringify(sizes[id]).replace(',',', ')}`).join(',\n')+'\n}\n');
const sizeOf=m=>sizes[assetOf(m)]||[800,500];
const ratioOf=m=>{const [w,h]=sizeOf(m);return Math.round(w/h*1000)/1000;};
// Rows whose images share one height: fill a row until it is about three times as wide as it is high.
function rowsOf(media){
  const rows=[];let row=[],sum=0;
  const flush=()=>{if(row.length)rows.push({items:row,sum});row=[];sum=0;};
  for(const m of media){
    const r=ratioOf(m);
    if(row.length&&sum+r>4.6)flush();
    row.push(m);sum+=r;
    if(sum>=2.7||row.length===3)flush();
  }
  flush();return rows;
}

/* ---------- gallery list pages ---------- */
const kindOf=a=>a.photos&&a.videos?'mixed':a.videos?'video':'photo';
function card(a,lang,i){
  const t=LANG[lang],kind=kindOf(a),cover=coverOf(a),desc=text(a.description,lang),page=slugs.has(a.id);
  const tag=page?'a':'div',local=cover.startsWith('/');
  return `<${tag} class="gx-static-card" data-album-id="${esc(a.id)}" data-kind="${kind}"${articleOf(a).ko?` data-article="${esc(cardArticle(a,lang))}"`:''}${page?` href="${pagePath(a,lang)}"`:''}>`+
    `<span class="gx-card-media is-ready">${cover?`<img src="${esc(cover)}" alt="${esc(titleOf(a,lang))}" width="800" height="500" loading="${i?'lazy':'eager'}" decoding="async"${local?' draggable="false" data-gx-protect="1"':''}>${local?'<span class="gx-shield" aria-hidden="true"></span>':''}`:''}</span>`+
    `<span class="gx-card-body"><span class="gx-card-meta"><span class="gx-card-cat">${t.cat[a.category]||t.other}</span>${dot(a.date)?`<time class="gx-card-date" datetime="${a.date}">${dot(a.date)}</time>`:''}</span>`+
    `<span class="gx-card-kind is-${kind}"><span>${t.kind[kind]}</span></span>`+
    `<strong class="gx-card-title">${esc(titleOf(a,lang)||text(a.title,'ko'))}</strong>${desc?`<span class="gx-card-desc">${esc(desc)}</span>`:''}`+
    `<span class="gx-card-counts">${a.photos?`<span class="gx-badge is-photo">${t.photos(a.photos)}</span>`:''}${a.videos?`<span class="gx-badge is-video">${t.videos(a.videos)}</span>`:''}</span></span></${tag}>`;
}
const relatedTo=(a,lang)=>pages.filter(x=>x!==a&&(baekgu(a)?baekgu(x):x.category===a.category)).slice(0,4).map(x=>{
  const cover=coverOf(x);
  return `<li><a href="${pagePath(x,lang)}"><i class="ga-thumb">${cover?`<img src="${esc(cover)}" alt="" width="800" height="500" loading="lazy" decoding="async"${cover.startsWith('/')?' draggable="false" data-gx-protect="1"':''}>`:''}</i><time datetime="${x.date}">${dot(x.date)}</time><span>${esc(titleOf(x,lang))}</span></a></li>`;
}).join('\n');
const totals={albums:albums.length,photos:albums.reduce((n,a)=>n+a.photos,0),videos:albums.reduce((n,a)=>n+a.videos,0)};
function listPage(html,lang){
  html=html.replace(/\/js\/gallery\.js\?v=[^"]+/,"/js/gallery.js?v=20261227-links-v1");
  const t=LANG[lang];
  for(const [k,n] of Object.entries(totals))html=once(html,new RegExp(`(data-stat="${k}">)[^<]*(</dd>)`),(_,a,b)=>a+n.toLocaleString(t.locale)+b,`${lang} ${k} total`);
  html=once(html,/(<p id="gallery-status" role="status">)[^<]*(<\/p>)/,(_,a,b)=>a+t.albums(albums.length)+b,lang+' status');
  html=once(html,/(<!-- GALLERY_ALBUMS_START -->)[\s\S]*?(<!-- GALLERY_ALBUMS_END -->)/,(_,a,b)=>`${a}\n${albums.map((x,i)=>card(x,lang,i)).join('\n')}\n${b}`,lang+' album cards');
  return html;
}

/* ---------- one page per listed album ---------- */
const clip=(s,n)=>{if(s.length<=n)return s;const cut=s.slice(0,n),stop=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('다. ')+1);return stop>n*.4?cut.slice(0,stop+1).trim():cut.slice(0,cut.lastIndexOf(' ')>0?cut.lastIndexOf(' '):n).replace(/[,;·]$/,'')+'…';};
async function albumPage(shell,a,lang,watch=null){
  const t=LANG[lang],title=watch?videoTitle(a,lang,watch):titleOf(a,lang),path=watch?watchPath(a,lang,watch):pagePath(a,lang),url=SITE+path,other=lang==='ko'?'en':'ko';
  const captions=a.media.map(m=>text(m.caption,lang)||text(m.alt,lang)),lead=watch?(text(watch.caption,lang)||text(watch.alt,lang)||titleOf(a,lang)):text(a.description,lang);
  const desc=clip((lead||captions.filter(Boolean).slice(0,3).map(c=>c.replace(/[.\s]+$/,'')+'.').join(' ')||title).replace(/\s+/g,' '),lang==='ko'?120:155),full=`${title}${watch?' · '+titleOf(a,lang):''} | ${t.brand}`;
  const cover=abs((watch?thumbOf(watch):coverOf(a))||'/images/optimized/og-image-1200.jpg'),home=`${SITE}${t.prefix}/`,list=`${SITE}${t.prefix}/gallery/`;
  const viewer=n=>`${t.prefix}/gallery/?album=${encodeURIComponent(a.id)}&amp;media=${Number(n)}`;
  const graph={'@context':'https://schema.org','@graph':[
    {'@type':watch?'WebPage':'ImageGallery','@id':url+'#album',url,name:title,description:desc,inLanguage:t.locale,datePublished:a.date,primaryImageOfPage:cover,
      publisher:{'@type':'Organization','@id':SITE+'/#organization',name:t.brand,url:SITE+'/'},
      isPartOf:{'@type':'CollectionPage','@id':list+'#collection',url:list},breadcrumb:{'@id':url+'#breadcrumb'},
      ...(watch?{mainEntity:videoData(a,lang,watch)}:{image:a.media.map((m,i)=>m.type==='photo'&&!m.thirdParty?{'@type':'ImageObject',contentUrl:abs(m.src),thumbnailUrl:abs(thumbOf(m)),name:text(m.alt,lang)||captions[i]||title,...(captions[i]?{caption:captions[i]}:{})}:null).filter(Boolean),video:videosOf(a).map(m=>videoData(a,lang,m))})},
    {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[[lang==='ko'?'홈':'Home',home],[lang==='ko'?'갤러리':'Gallery',list],...(watch?[[titleOf(a,lang),SITE+pagePath(a,lang)]]:[]),[title,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}]};
  const meta=(html,attr,name,value)=>once(html,new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(">)`),(_,x,y)=>x+esc(value)+y,`${lang} ${name}`);
  let h=shell;
  h=once(h,/<title>[^<]*<\/title>/,()=>`<title>${esc(full)}</title>`,'title');
  h=meta(h,'name','description',desc);
  h=once(h,/(<link rel="canonical" href=")[^"]*/,(_,x)=>x+url,'canonical');
  for(const [k,v] of [['og:title',full],['og:description',desc],['og:url',url],['og:image',cover],['og:image:secure_url',cover],['og:image:alt',title]])h=meta(h,'property',k,v);
  h=h.replace(/<meta property="og:image:(type|width|height)"[^>]*>\n?/g,'');
  for(const [k,v] of [['twitter:title',full],['twitter:description',desc],['twitter:image',cover]])h=meta(h,'name',k,v);
  h=once(h,/<script type="application\/ld\+json">[\s\S]*?<\/script>/,()=>`<script type="application/ld+json">${JSON.stringify(graph).replace(/</g,'\\u003c')}</script>`,'structured data');
  for(const l of ['ko','en'])h=once(h,new RegExp(`(<link rel="alternate" hreflang="${l}" href=")[^"]*`),(_,x)=>x+SITE+(watch?watchPath(a,l,watch):pagePath(a,l)),'hreflang '+l);
  h=once(h,/(<a class="language-switch" href=")[^"]*/,(_,x)=>x+SITE+(watch?watchPath(a,other,watch):pagePath(a,other)),'language switch');
  h=h.replace(/<!-- GALLERY_QUERY_START -->[\s\S]*?<!-- GALLERY_QUERY_END -->\n?/,'')
    .replace(/<link rel="stylesheet" href="\/css\/stat-countup\.css[^>]*>\n?/,'')
    .replace(/<script src="\/js\/(project-collection|stat-countup)\.js[^>]*><\/script>\n?/g,'');
  h=once(h,/<script src="\/js\/gallery\.js[^"]*" defer><\/script>/,'<script src="/js/gallery-album.js?v=20261227-v2" defer></script>','gallery script');
  h=once(h,/<\/head>/,'<link rel="stylesheet" href="/css/gallery-album.css?v=20261228-v4">\n</head>','album styles');
  h=once(h,/(<body class="[^"]*\bgallery-page\b[^"]*)"/,(_,x)=>x+' gallery-album-page"','body');
  const linked=articleOf(a),archive=[text(linked,lang),lang==='en'&&typeof linked.ko==='string'?'/en'+linked.ko:''].find(p=>/^\/(en\/)?archive\/[a-z0-9-]+\/$/.test(p));
  const button=(href,label,primary=false,attrs='')=>`<a class="ga-button${primary?' is-primary':''}" href="${href}"${attrs}>${label} ${arrow('ga-arrow')}</a>`;
  const article=archive&&await exists(archive.slice(1)+'index.html')?button(archive,baekgu(a)?t.devlog:t.archive,!watch)
    :lang==='en'&&linked.ko?button(linked.ko,t.archive+' (Korean)',!watch,' hreflang="ko"'):''; // not translated yet
  const project=baekgu(a)?button(t.prefix+'/projects/baekgu/',t.project,!watch&&!article):'';
  const image=(m,i,large)=>{
    const thumb=thumbOf(m),src=large&&m.type==='photo'?mediaURL(m.src):thumb,[w,h]=sizeOf(m),alt=text(m.alt,lang)||captions[i]||title;
    return src?`<img src="${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}" loading="${i<2?'eager':'lazy'}" decoding="async"${src.startsWith('/')?' draggable="false" data-gx-protect="1"':''}><span class="gx-shield" aria-hidden="true"></span>`:'';
  };
  const figure=(m,large=false)=>{
    const i=a.media.indexOf(m),still=m.type==='photo',alt=text(m.alt,lang)||captions[i]||title;
    const rights=m.thirdParty?`<span class="gx-rights-note">${lang==='ko'?'외부 저작물 · 권리는 해당 저작권자에게 있습니다':'Third-party content · rights remain with the respective owner'}</span>`:'';
    // The table of contents (js/list-navigation.js) lists every picture by the first sentence of its caption.
    const kind=still?t.photo1:t.video1,n=a.media.filter(x=>(x.type==='photo')===still).indexOf(m)+1,label=captions[i]?firstSentence(captions[i],lang):kind+' '+n;
    return `<figure data-toc="${esc(label)}"${captions[i]?` data-toc-note="${kind} ${n}"`:''} style="--r:${ratioOf(m)}"${ratioOf(m)<1?' class="is-tall"':''}><a class="gx-card-media is-ready${thumbOf(m)?'':' is-fallback'}${still?' is-zoom':' is-play'}" ${videoID(m)?`href="${watchPath(a,lang,m)}" data-viewer="${viewer(m.index)}"`:`href="${viewer(m.index)}" rel="nofollow"`} aria-label="${esc(`${still?t.enlarge:t.play}: ${alt}`)}">${image(m,i,large)}</a>`+
      `${captions[i]||rights?`<figcaption>${captions[i]?`<span>${esc(captions[i])}</span>`:''}${rights}</figcaption>`:''}</figure>`;
  };
  const rows=()=>rowsOf(a.media).map(({items,sum})=>{
    const kind=items.length===1?(sum>=2.7?' is-wide':' is-solo'):'';
    return `<div class="ga-row${kind}"${items.length>1&&sum<2.2?` style="max-width:${Math.round(sum*520)}px"`:''}>\n${items.map(m=>figure(m,items.length===1)).join('\n')}\n</div>`;
  }).join('\n');
  const more=relatedTo(a,lang),kicker=`<span class="ph-kicker"><time datetime="${a.date}">${dot(a.date)}</time> · ${t.cat[a.category]||t.other}${watch?'':[a.photos&&t.photos(a.photos),a.videos&&t.videos(a.videos)].filter(Boolean).map(s=>' · '+s).join('')}</span>`;
  const crumb=[[t.home,t.prefix+'/'],[t.gallery,t.prefix+'/gallery/'],...(watch?[[baekgu(a)?'BAEKGU':t.cat[a.category]||t.other,pagePath(a,lang)]]:[])].map(([k,p])=>`<a href="${p}">${k}</a><span aria-hidden="true">/</span>`).join('')+`<span aria-current="page">${watch?t.video:baekgu(a)?'BAEKGU':t.cat[a.category]||t.other}</span>`;
  const clips=videosOf(a),at=clips.indexOf(watch),siblings=watch?[...clips.slice(at+1),...clips.slice(0,at)].slice(0,4):[]; // the next clips in album order
  const head=watch
    ?`${kicker}<h1>${esc(title)}</h1><p class="ga-from"><a href="${pagePath(a,lang)}">${esc(titleOf(a,lang))}</a></p>`
    :`${kicker}<h1>${esc(title)}</h1>${lead?`<p class="ph-lead">${esc(lead)}</p>`:''}
${article||project?`<div class="ga-actions">${article}${project}</div>`:''}`;
  // The heading already shows the first sentence of the caption, so the text beside the video is what follows it.
  // A one-sentence caption leaves nothing to add; the album description then tells what the clip belongs to.
  const rest=watch&&!text(watch.alt,lang)?lead.replace(/^.+?[.!?](?=\s|$)/s,'').trim():lead,about=text(a.description,lang);
  const watchText=!watch?'':rest&&rest.replace(/[.\s]+$/,'')!==title&&rest!==lead?`<p class="ga-text">${esc(rest)}</p>`:about&&about!==lead?`<h2 class="ga-about">${t.about}</h2><p class="ga-text">${esc(about)}</p>`:'';
  const body=watch
    ?`<section class="ga-watch" data-toc="${esc(title)}" aria-label="${t.video}">
<video controls preload="none" playsinline controlslist="nodownload" poster="${esc(thumbOf(watch))}" src="${esc(watch.src)}" style="aspect-ratio:${ratioOf(watch)}" aria-label="${esc(title)}"></video>
<div class="ga-side">${watchText}
<div class="ga-actions">${button(pagePath(a,lang),t.album,true)}${article}${project}</div></div>
</section>
${siblings.length?`<section class="ga-related" aria-labelledby="ga-siblings"><div class="ga-heading"><h2 id="ga-siblings">${t.siblings}</h2></div><ul>\n${siblings.map(m=>`<li><a href="${watchPath(a,lang,m)}"><i class="ga-thumb is-play"><img src="${esc(thumbOf(m))}" alt="" width="800" height="500" loading="lazy" decoding="async" draggable="false" data-gx-protect="1"></i><span>${esc(videoTitle(a,lang,m))}</span></a></li>`).join('\n')}\n</ul></section>\n`:''}`
    :`<section class="ga-rows" aria-label="${t.media}">\n${rows()}\n</section>\n`;
  const main=`<main class="gallery-main ga">
<!-- Generated by scripts/sync-gallery.mjs from the published album. Edit the album in the admin centre, not here. -->
<header class="ph"><div class="shell ph-inner">
<nav class="ph-crumb" aria-label="${lang==='ko'?'현재 위치':'Breadcrumb'}">${crumb}</nav>
${head}
</div></header>
<div class="shell gx-body">
${body}${more?`<nav class="ga-related" aria-labelledby="ga-related"><div class="ga-heading"><h2 id="ga-related">${t.more}</h2><a href="${t.prefix}/gallery/">${t.all} ${arrow('ga-arrow')}</a></div><ul>\n${more}\n</ul></nav>\n`:`<p>${button(t.prefix+'/gallery/',t.all)}</p>\n`}</div>
</main>`;
  return once(h,/<main class="gallery-main">[\s\S]*<\/main>/,()=>main,'main');
}

const touched=new Set();
for(const lang of ['ko','en']){
  const dir=LANG[lang].prefix.slice(1)+(lang==='en'?'/':'')+'gallery/',file=dir+'index.html',html=lang==='ko'?galleryKo:await read(file);
  const next=listPage(html,lang);
  if(await save(file,html,next))touched.add(`${LANG[lang].prefix}/gallery/`);
  for(const a of pages){
    const f=dir+slugs.get(a.id)+'/index.html',old=await exists(f)?await read(f):'';
    if(await save(f,old,await albumPage(next,a,lang)))touched.add(pagePath(a,lang));
    const videoDirs=new Set();
    for(const m of videosOf(a)){
      const path=watchPath(a,lang,m),vf=path.slice(1)+'index.html';
      videoDirs.add('video-'+videoID(m));
      if(await save(vf,await exists(vf)?await read(vf):'',await albumPage(next,a,lang,m)))touched.add(path);
    }
    const albumDir=dir+slugs.get(a.id)+'/';
    if(await exists(albumDir))for(const d of await readdir(albumDir,{withFileTypes:true})){
      if(d.isDirectory()&&/^video-[a-f0-9-]{36}$/.test(d.name)&&!videoDirs.has(d.name)){
        changed.push(albumDir+d.name+'/ (removed)');if(!check)await rm(albumDir+d.name,{recursive:true});
      }
    }
  }
  // An album that is no longer published loses its page, unless data/gallery-pages.json says which album it was merged into.
  for(const p of listed)if(!pages.some(a=>a.id===p.id)&&(p.mergedInto||await exists(dir+p.slug+'/index.html'))){
    const target=p.mergedInto&&pages.find(a=>slugs.get(a.id)===p.mergedInto);
    if(target){
      const f=dir+p.slug+'/index.html',to=SITE+pagePath(target,lang),ko=lang==='ko';
      await save(f,await exists(f)?await read(f):'',`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0; url=${to}"><link rel="canonical" href="${to}"><title>${ko?'합쳐진 앨범으로 이동':'Album moved'} | ${LANG[lang].brand}</title></head><body><p>${ko?'이 앨범은 다른 앨범과 합쳐졌습니다.':'This album was merged into another one.'}</p><p><a href="${to}">${esc(titleOf(target,lang))}</a></p></body></html>
`);
      continue;
    }
    if(!await exists(dir+p.slug+'/index.html'))continue;
    changed.push(dir+p.slug+'/ (removed)');if(!check)await rm(dir+p.slug,{recursive:true});}
}

// Static links for the public, administrator-curated project collection.
const projectFile=args.includes('--projects-from')?args[args.indexOf('--projects-from')+1]:null;
const projectResponse=projectFile?JSON.parse(await read(projectFile)):await (async()=>{
  const r=await fetch(SITE+'/api/gallery/projects',{headers:{'User-Agent':'sssrobotics-gallery-sync'},signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Project list: HTTP '+r.status);return r.json();
})();
if(!Array.isArray(projectResponse))throw Error('Project list is not an array');
const archiveTitle=async file=>(await read(file)).match(/<title>([^<]+)<\/title>/)?.[1]?.replace(/\s*[|｜]\s*(SSS Robotics|S급로봇연구소).*$/,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")||'';
const projectPaths=[];
for(const lang of ['ko','en']){
  const t=LANG[lang],prefix=t.prefix,fp=(prefix+'/projects/index.html').slice(1),original=await read(fp);
  const records=[];
  for(const item of projectResponse){
    if(item?.type==='gallery'){
      const a=albums.find(a=>'gallery:'+a.id===item.id);
      if(a)records.push({id:item.id,url:pagePath(a,lang),title:titleOf(a,lang),description:text(a.description,lang),date:a.date,baekgu:baekgu(a)});
    }else if(item?.type==='archive'&&/^\/(?:en\/)?archive\/[a-z0-9-]+\/$/.test(item.url||'')){
      let path=item.url.replace(/^\/en(?=\/archive\/)/,'');
      if(lang==='en'&&await exists(('en'+path)+'index.html'))path='/en'+path;
      if(!await exists(path.slice(1)+'index.html'))continue;
      const title=await archiveTitle(path.slice(1)+'index.html');
      if(title)records.push({id:item.id,url:path,title,description:text(item.description,lang),date:item.date,baekgu:/baekgu|백구/i.test(path+' '+title)});
    }
  }
  const linksOf=rows=>rows.map(r=>`<article class="pc-card"><a class="pc-card-link" data-project-id="${esc(r.id)}" href="${esc(r.url)}"><span class="pc-card-body"><span class="pc-card-meta"><time datetime="${esc(r.date||'')}">${dot(r.date)}</time></span><strong class="pc-card-title">${esc(r.title)}</strong>${r.description?`<span class="pc-card-description">${esc(r.description)}</span>`:''}</span></a></article>`).join('\n');
  let next=once(original.replace(/\/js\/project-collection\.js\?v=[^"]+/,"/js/project-collection.js?v=20261227-seo-links-v1"),/(<div id="project-items-grid"[^>]*>)[\s\S]*?(<\/div>)/,(_,start,end)=>start+'\n'+linksOf(records)+'\n'+end,'project static links');
  const hub=prefix+'/projects/baekgu/';
  if(await save(fp,original,next))touched.add(prefix+'/projects/');
  const h=await baekguPage(lang,next,records.filter(r=>r.baekgu));
  const hf=hub.slice(1)+'index.html';
  if(await save(hf,await exists(hf)?await read(hf):'',h))touched.add(hub);
  projectPaths.push(hub);
}

/* ---------- homepages ----------
   The five latest photo albums and the gallery and project totals. Same rules and markup as loadGalleryPhotos() and
   loadProjects() in js/member-auth-ui.js, which keeps these cards when the live data matches and replaces them when not. */
const homeCards=lang=>albums.filter(a=>a.photos).slice(0,5).map(a=>{
  const en=lang==='en',photos=a.media.filter(m=>m.type==='photo'),m=photos.find(m=>a.cover&&[m.thumb,m.src].includes(a.cover))||photos[0];
  const title=titleOf(a,lang),chip={simulation:['시뮬레이션','Simulation'],robotics:['로봇','Robotics'],research:['연구','Research'],events:['행사','Events']}[a.category]||['연구','Research'];
  const label={simulation:'SIMULATION',robotics:'ROBOTICS',research:'RESEARCH',events:'EVENTS'}[a.category]||'RESEARCH';
  return `<a class="sss-design-card sss-gallery-photo-card" data-kind="${a.videos?'mixed':'photo'}" href="${LANG[lang].prefix}/gallery/?album=${encodeURIComponent(a.id)}&amp;media=${m.index}">`+
    `<div class="sss-design-meta"><span class="sss-design-category">${label}</span><span class="sss-design-status">${dot(a.date)}</span><span class="sss-design-arrow" aria-hidden="true">↗</span></div>`+
    `<div class="sss-design-visual"><img src="${esc(thumbOf(m))}" alt="${esc(text(m.alt,lang)||title)}" width="800" height="500" loading="lazy" decoding="async" draggable="false" style="-webkit-touch-callout:none"></div>`+
    `<div class="sss-design-body"><h3 class="sss-design-title">${esc(title)}</h3><p class="sss-design-description">${esc(text(m.caption,lang)||text(a.description,lang)||title)}</p>`+
    `<div class="sss-design-tags"><span class="sss-design-chip">${en?'Photo':'사진'}</span><span class="sss-design-chip">${chip[en?1:0]}</span></div></div></a>`;
});
const projectTotal=projectResponse.filter(x=>x&&typeof x.id==='string'&&['archive','gallery'].includes(x.type)&&(text(x.title,'ko')||text(x.title,'en'))&&x.url);
for(const lang of ['ko','en']){
  const en=lang==='en',f=(en?'en/':'')+'index.html',original=await read(f),nf=n=>n.toLocaleString(LANG[lang].locale),cards=homeCards(lang);
  const posts=projectTotal.filter(x=>x.type==='archive').length,albumRecords=projectTotal.length-posts;
  const put=(html,id,value)=>once(html,new RegExp(`(id="${id}"[^>]*>)[^<]*(<)`),(_,a,b)=>a+value+b,`${lang} homepage ${id}`);
  let html=once(original,/(<!-- HOME_GALLERY_START -->)[\s\S]*?(<!-- HOME_GALLERY_END -->)/,(_,a,b)=>[a,...cards,b].join('\n'),lang+' homepage gallery cards');
  html=put(html,'home-gallery-photo-count',nf(totals.photos+totals.videos));
  html=put(html,'home-gallery-media-mix',en?`PHOTOS ${nf(totals.photos)} · VIDEOS ${nf(totals.videos)}`:`사진 ${nf(totals.photos)} · 영상 ${nf(totals.videos)}`);
  html=put(html,'home-project-count',nf(projectTotal.length));
  html=put(html,'home-project-mix',en?`DOCS ${nf(posts)} · ALBUMS ${nf(albumRecords)}`:`문서 ${nf(posts)} · 앨범 ${nf(albumRecords)}`);
  await save(f,original,html);
}

const sitemap=await read('sitemap.xml'),today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
const dates=new Map([...sitemap.matchAll(/<loc>https:\/\/www\.sssrobotics\.com([^<]*)<\/loc>\s*<lastmod>([^<]+)/g)].map(m=>[m[1],m[2]]));
const dateOf=p=>touched.has(p)||!dates.has(p)?today:dates.get(p);
let map=sitemap.replace(/ *<url>\s*<loc>https:\/\/www\.sssrobotics\.com(?:\/en)?\/(?:gallery\/[a-z0-9-]+\/(?:video-[a-f0-9-]+\/)?|projects\/baekgu\/)\s*<\/loc>[\s\S]*?<\/url>\n/g,'');
map=map.replace(/<urlset\b[^>]*>/,tag=>tag.slice(0,-1)+(tag.includes('xmlns:image=')?'':' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')+(tag.includes('xmlns:video=')?'':' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"')+'>');
for(const p of ['/gallery/','/en/gallery/'])map=once(map,new RegExp(`(<loc>${SITE.replace(/\./g,'\\.')}${p}</loc>\\s*<lastmod>)[^<]+`),(_,x)=>x+dateOf(p),'sitemap '+p);
map=once(map,/( *<url><loc>https:\/\/www\.sssrobotics\.com\/en\/gallery\/<\/loc>.*?<\/url>\n)/,(_,x)=>x+pages.flatMap(a=>['ko','en'].flatMap(l=>{
  const p=pagePath(a,l),images=a.media.filter(m=>m.type==='photo'&&!m.thirdParty).map(m=>`<image:image><image:loc>${esc(abs(m.src))}</image:loc></image:image>`).join('');
  return [`  <url><loc>${SITE}${p}</loc><lastmod>${dateOf(p)}</lastmod>${images}</url>\n`,...videosOf(a).map(m=>{
    const v=videoData(a,l,m),p=watchPath(a,l,m);
    return `  <url><loc>${SITE}${p}</loc><lastmod>${dateOf(p)}</lastmod><video:video><video:thumbnail_loc>${esc(v.thumbnailUrl)}</video:thumbnail_loc><video:title>${esc(v.name.slice(0,100))}</video:title><video:description>${esc(v.description.slice(0,2048))}</video:description><video:content_loc>${esc(v.contentUrl)}</video:content_loc></video:video></url>\n`;
  })];
})).join('')+projectPaths.map(p=>`  <url><loc>${SITE}${p}</loc><lastmod>${dateOf(p)}</lastmod></url>\n`).join(''),'sitemap album pages');
await save('sitemap.xml',sitemap,map);

if(check&&changed.length){console.error('Out of date: '+changed.join(', ')+'\nRun node scripts/sync-gallery.mjs');process.exit(1);}
const unlinked=albums.filter(a=>!articleOf(a).ko);
if(unlinked.length)console.log('Albums without a related article: '+unlinked.map(a=>slugs.get(a.id)).join(', '));
console.log(changed.length?'Updated: '+changed.join(', '):'Already up to date',`(${totals.albums} albums, ${totals.photos} photos, ${totals.videos} videos, ${pages.length} album pages)`);
