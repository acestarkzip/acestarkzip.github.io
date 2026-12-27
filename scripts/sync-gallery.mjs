// Keep the static HTML that crawlers read in step with the published gallery albums.
// Source of truth: GET /api/gallery/albums (published albums only, watermarked copies only).
// Updates: totals and album cards in gallery/ and en/gallery/, one page per published album (stable slugs recorded in
// data/gallery-pages.json), individual public video watch pages, and sitemap.xml. js/gallery.js replaces the static cards with live data.
// Usage: node scripts/sync-gallery.mjs [--check] [--from albums.json] [--allow-shrink]
import {readFile,writeFile,mkdir,rm,access,readdir} from 'node:fs/promises';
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
    kind:{photo:'사진 앨범',video:'영상 앨범',mixed:'사진 + 영상'},photo:'사진',video:'영상',date:'기록일',
    photos:n=>`사진 ${n}`,videos:n=>`영상 ${n}`,albums:n=>`${n}개 앨범`,
    viewer:'뷰어로 크게 보기',archive:'관련 기술 글 읽기',all:'갤러리 전체보기',media:'기록 사진과 영상',play:'영상 재생',enlarge:'크게 보기',more:'관련 연구 앨범',watch:'영상 상세 보기',project:'백구 프로젝트',records:'프로젝트 연구 기록'},
  en:{prefix:'/en',home:'HOME',gallery:'GALLERY',brand:'SSS Robotics',locale:'en-US',
    cat:{simulation:'Simulation',robotics:'Robotics',research:'Research',events:'Events'},other:'Research',
    kind:{photo:'PHOTO ALBUM',video:'VIDEO ALBUM',mixed:'PHOTO + VIDEO'},photo:'Photos',video:'Videos',date:'Recorded',
    photos:n=>`${n} photo${n===1?'':'s'}`,videos:n=>`${n} video${n===1?'':'s'}`,albums:n=>`${n} album${n===1?'':'s'}`,
    viewer:'Open in the viewer',archive:'Read related research note',all:'View the full gallery',media:'Photos and videos',play:'Play video',enlarge:'Enlarge',more:'Related research albums',watch:'Watch video on its own page',project:'BAEKGU project',records:'Project research records'}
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
const pagePath=(a,lang)=>`${LANG[lang].prefix}/gallery/${slugs.get(a.id)}/`;
const titleOf=(a,lang)=>text(a.title,lang);
const baekgu=a=>/백구|baekgu/i.test(titleOf(a,'ko')+' '+titleOf(a,'en'));
const videoID=m=>m.type==='video'&&!m.thirdParty&&thumbOf(m)&&m.src.match(/^\/api\/gallery\/media\/([a-f0-9-]{36})(?:\?|$)/)?.[1];
const videosOf=a=>a.media.filter(m=>videoID(m));
const watchPath=(a,lang,m)=>pagePath(a,lang)+'video-'+videoID(m)+'/';
const videoTitle=(a,lang,m)=>titleOf(a,lang)+' · '+(text(m.alt,lang)||text(m.caption,lang)||LANG[lang].video+' '+(m.index+1));
const videoData=(a,lang,m)=>({'@type':'VideoObject',name:videoTitle(a,lang,m),description:text(m.caption,lang)||text(m.alt,lang)||titleOf(a,lang),thumbnailUrl:abs(thumbOf(m)),contentUrl:abs(m.src),url:SITE+watchPath(a,lang,m),...(m.uploadDate&&/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(m.uploadDate)?{uploadDate:m.uploadDate}:{})});

/* ---------- gallery list pages ---------- */
const kindOf=a=>a.photos&&a.videos?'mixed':a.videos?'video':'photo';
function card(a,lang,i){
  const t=LANG[lang],kind=kindOf(a),cover=coverOf(a),desc=text(a.description,lang),page=slugs.has(a.id);
  const tag=page?'a':'div',local=cover.startsWith('/');
  return `<${tag} class="gx-static-card" data-album-id="${esc(a.id)}" data-kind="${kind}"${page?` href="${pagePath(a,lang)}"`:''}>`+
    `<span class="gx-card-media is-ready">${cover?`<img src="${esc(cover)}" alt="${esc(titleOf(a,lang))}" width="800" height="500" loading="${i?'lazy':'eager'}" decoding="async"${local?' draggable="false" data-gx-protect="1"':''}>${local?'<span class="gx-shield" aria-hidden="true"></span>':''}`:''}</span>`+
    `<span class="gx-card-body"><span class="gx-card-meta"><span class="gx-card-cat">${t.cat[a.category]||t.other}</span>${dot(a.date)?`<time class="gx-card-date" datetime="${a.date}">${dot(a.date)}</time>`:''}</span>`+
    `<span class="gx-card-kind is-${kind}"><span>${t.kind[kind]}</span></span>`+
    `<strong class="gx-card-title">${esc(titleOf(a,lang)||text(a.title,'ko'))}</strong>${desc?`<span class="gx-card-desc">${esc(desc)}</span>`:''}`+
    `<span class="gx-card-counts">${a.photos?`<span class="gx-badge is-photo">${t.photos(a.photos)}</span>`:''}${a.videos?`<span class="gx-badge is-video">${t.videos(a.videos)}</span>`:''}</span></span></${tag}>`;
}
const links=(lang,skip)=>pages.filter(a=>a!==skip&&(baekgu(skip)?baekgu(a):a.category===skip.category)).slice(0,4).map(a=>`<li><a href="${pagePath(a,lang)}"><time datetime="${a.date}">${dot(a.date)}</time><span>${esc(titleOf(a,lang))}</span></a></li>`).join('\n');
const totals={albums:albums.length,photos:albums.reduce((n,a)=>n+a.photos,0),videos:albums.reduce((n,a)=>n+a.videos,0)};
function listPage(html,lang){
  html=html.replace(/\/js\/gallery\.js\?v=[^"]+/,"/js/gallery.js?v=20261227-seo-links-v1");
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
  const desc=clip((lead||captions.filter(Boolean).slice(0,3).map(c=>c.replace(/[.\s]+$/,'')+'.').join(' ')||title).replace(/\s+/g,' '),lang==='ko'?120:155),full=`${title} | ${t.brand}`;
  const cover=abs((watch?thumbOf(watch):coverOf(a))||'/images/optimized/og-image-1200.jpg'),home=`${SITE}${t.prefix}/`,list=`${SITE}${t.prefix}/gallery/`;
  const viewer=n=>`${t.prefix}/gallery/?album=${encodeURIComponent(a.id)}&amp;media=${Number(n)}`;
  const graph={'@context':'https://schema.org','@graph':[
    {'@type':watch?'WebPage':'ImageGallery','@id':url+'#album',url,name:title,description:desc,inLanguage:t.locale,datePublished:a.date,primaryImageOfPage:cover,
      publisher:{'@type':'Organization','@id':SITE+'/#organization',name:t.brand,url:SITE+'/'},
      isPartOf:{'@type':'CollectionPage','@id':list+'#collection',url:list},breadcrumb:{'@id':url+'#breadcrumb'},
      ...(watch?{mainEntity:videoData(a,lang,watch)}:{image:a.media.map((m,i)=>m.type==='photo'&&!m.thirdParty?{'@type':'ImageObject',contentUrl:abs(m.src),thumbnailUrl:abs(thumbOf(m)),name:text(m.alt,lang)||captions[i]||title,...(captions[i]?{caption:captions[i]}:{})}:null).filter(Boolean),video:videosOf(a).map(m=>videoData(a,lang,m))})},
    {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:[[lang==='ko'?'홈':'Home',home],[lang==='ko'?'갤러리':'Gallery',list],[title,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}]};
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
    .replace(/<link rel="stylesheet" href="\/css\/list-navigation\.css[^>]*>\n?/,'')
    .replace(/<script src="\/js\/(project-collection|list-navigation)\.js[^>]*><\/script>\n?/g,'');
  h=once(h,/<script src="\/js\/gallery\.js[^"]*" defer><\/script>/,'<script src="/js/gallery-album.js?v=20261226-v1" defer></script>','gallery script');
  h=once(h,/(<body class="[^"]*\bgallery-page\b[^"]*)"/,(_,x)=>x+' gallery-album-page"','body');
  const archive=[text(a.archive,lang),lang==='en'&&typeof a.archive?.ko==='string'?'/en'+a.archive.ko:''].find(p=>/^\/(en\/)?archive\/[a-z0-9-]+\/$/.test(p));
  const related=archive&&await exists(archive.slice(1)+'index.html')?`<a class="gx-btn" href="${archive}">${t.archive} <span aria-hidden="true">↗</span></a>`:'';
  const figures=a.media.map((m,i)=>{
    const src=thumbOf(m),still=m.type==='photo',alt=text(m.alt,lang)||captions[i]||title,label=`${still?t.enlarge:t.play}: ${alt}`;
    return `<figure class="gx-figure"><a class="gx-card-media is-ready${src?'':' is-fallback'}${still?'':' is-play'}" href="${viewer(m.index)}" rel="nofollow" aria-label="${esc(label)}">`+
      `${src?`<img src="${esc(src)}" alt="${esc(alt)}" width="800" height="500" loading="${i<2?'eager':'lazy'}" decoding="async"${src.startsWith('/')?' draggable="false" data-gx-protect="1"':''}><span class="gx-shield" aria-hidden="true"></span>`:''}</a>`+
      `${captions[i]?`<figcaption>${esc(captions[i])}${m.thirdParty?`<span class="gx-rights-note">${lang==='ko'?'외부 저작물 · 권리는 해당 저작권자에게 있습니다':'Third-party content · rights remain with the respective owner'}</span>`:''}</figcaption>`:''}${videoID(m)?`<p><a class="gx-related" href="${watchPath(a,lang,m)}">${t.watch} ↗</a></p>`:''}</figure>`;
  }).join('\n');
  const stats=[[t.photo,a.photos],[t.video,a.videos]].filter(x=>x[1]).map(([k,n])=>`<div><dt>${k}</dt><dd>${n}</dd></div>`).join('');
  const more=links(lang,a);
  const main=`<main class="gallery-main">
<!-- Generated by scripts/sync-gallery.mjs from the published album. Edit the album in the admin centre, not here. -->
<header class="ph"><div class="shell ph-inner">
<nav class="ph-crumb" aria-label="${lang==='ko'?'현재 위치':'Breadcrumb'}"><a href="${t.prefix}/">${t.home}</a><span aria-hidden="true">/</span><a href="${t.prefix}/gallery/">${t.gallery}</a><span aria-hidden="true">/</span><span aria-current="page">${watch?t.video:(baekgu(a)?'BAEKGU':t.cat[a.category]||t.other)}</span></nav>
<div class="ph-grid"><div><span class="ph-kicker"><time datetime="${a.date}">${dot(a.date)}</time> · ${t.cat[a.category]||t.other}</span><h1>${esc(title)}</h1>${lead?`<p class="ph-lead">${esc(lead)}</p>`:''}</div>
<dl class="ph-stats" aria-label="${t.media}">${stats}</dl></div>
</div></header>
<div class="shell gx-body">
<div class="gx-album-actions"><a class="gx-btn" href="${viewer(watch?watch.index:(a.media.some(m=>m.index===a.coverIndex)?a.coverIndex:a.media[0].index))}" rel="nofollow">${t.viewer}</a>${related}${baekgu(a)?`<a class="gx-btn" href="${t.prefix}/projects/baekgu/">${t.project} ↗</a>`:''}</div>
<section ${watch?'':'class="gx-figures"'} aria-label="${t.media}">
${watch?`<video controls preload="none" playsinline controlslist="nodownload" poster="${esc(thumbOf(watch))}" src="${esc(watch.src)}" style="width:100%;max-height:75vh;display:block;background:#080b09" aria-label="${esc(title)}"></video><p><a class="gx-related" href="${pagePath(a,lang)}">${esc(titleOf(a,lang))} ↗</a></p>`:figures}
</section>
${more?`<nav class="gx-album-links" aria-labelledby="gx-album-links-title"><h2 id="gx-album-links-title">${t.more}</h2><ul>\n${more}\n</ul></nav>\n`:''}<p class="gx-album-back"><a class="gx-related" href="${t.prefix}/gallery/">${t.all}</a></p>
</div>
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
  // An album that is no longer published loses its page.
  for(const p of listed)if(!pages.some(a=>a.id===p.id)&&await exists(dir+p.slug+'/index.html')){changed.push(dir+p.slug+'/ (removed)');if(!check)await rm(dir+p.slug,{recursive:true});}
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
  const hub=prefix+'/projects/baekgu/',hubURL=SITE+hub;
  const href=`<a class="pc-showcase-github" href="${hub}">${t.project} ↗</a>`;
  if(!next.includes('href="'+hub+'"'))next=next.replace('<!-- Replace the record anchor with the dedicated BAEKGU detail URL when that page is published. -->',href);
  if(await save(fp,original,next))touched.add(prefix+'/projects/');
  const title=lang==='ko'?'백구(BAEKGU) 사족보행 로봇 · 강화학습 및 군집 제어 연구':'BAEKGU Quadruped Robot · Reinforcement Learning and Swarm Control';
  const desc=lang==='ko'?'백구(BAEKGU)는 Isaac Lab, MuJoCo, ROS 2 기반 사족보행 로봇 개발과 Sim-to-Real, 군집 제어를 연구하는 S급로봇연구소 프로젝트입니다.':'BAEKGU is an SSS Robotics research project exploring quadruped locomotion, reinforcement learning, Isaac Lab, MuJoCo, ROS 2, Sim-to-Real and swarm control.';
  let h=next.replace(/<title>[^<]*<\/title>/,`<title>${esc(title)} | ${t.brand}</title>`)
    .replace(/<meta (name|property)="(description|og:title|og:description|twitter:title|twitter:description)" content="[^"]*">/g,(_,type,key)=>`<meta ${type}="${key}" content="${esc(key.endsWith('title')?title+' | '+t.brand:desc)}">`)
    .replace(/(href|content)="https:\/\/www\.sssrobotics\.com(\/en)?\/projects\/"/g,(_,attr,en)=>`${attr}="${SITE}${en||''}/projects/baekgu/"`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,`<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'WebPage',url:hubURL,name:title,description:desc,inLanguage:t.locale,about:{'@type':'ResearchProject',name:'BAEKGU',alternateName:'백구',url:hubURL,sameAs:'https://github.com/acestarkzip/baekgu'},mainEntity:{'@type':'ItemList',itemListElement:records.filter(r=>r.baekgu).map((r,i)=>({'@type':'ListItem',position:i+1,url:SITE+r.url,name:r.title}))}}).replace(/</g,'\\u003c')}</script>`)
    .replace(/<script src="\/js\/(?:project-collection|project-covers|list-navigation)\.js[^>]*><\/script>/g,'');
  h=h.replace(/<meta (property|name)="(og:image|og:image:secure_url|twitter:image)" content="[^"]*">/g,(_,type,key)=>`<meta ${type}="${key}" content="${SITE}/videos/baekgu-promotion.jpg">`)
    .replace(/<meta property="og:image:(?:width|height)"[^>]*>\n?/g,'')
    .replace(/<meta property="og:image:alt" content="[^"]*">/,`<meta property="og:image:alt" content="${esc(title)}">`);
  h=h.replace(/<header class="ph">[\s\S]*?<\/header>/,`<header class="ph"><div class="shell ph-inner"><nav class="ph-crumb"><a href="${prefix}/projects/">${lang==='ko'?'프로젝트':'Projects'}</a><span aria-current="page">BAEKGU</span></nav><h1>${esc(title)}</h1><p class="ph-lead">${esc(desc)}</p></div></header>`);
  h=h.replace(href,'').replace(/<div class="pc-toolbar">[\s\S]*?(?=<div id="project-items-grid")/,'')
    .replace(/<div id="project-items-grid"[^>]*>[\s\S]*?<\/div>/,`<div class="pc-grid">${linksOf(records.filter(r=>r.baekgu))}</div>`)
    .replace(/<div id="project-items-empty"[\s\S]*?(?=<\/section>)/,'');
  const hf=hub.slice(1)+'index.html';
  if(await save(hf,await exists(hf)?await read(hf):'',h))touched.add(hub);
  projectPaths.push(hub);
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
console.log(changed.length?'Updated: '+changed.join(', '):'Already up to date',`(${totals.albums} albums, ${totals.photos} photos, ${totals.videos} videos, ${pages.length} album pages)`);
