// Keep the static HTML that crawlers read in step with the archive list.
// Source of truth: archive/index.html and en/archive/index.html (newest post first).
// Updates: homepage latest posts + post counts, English homepage cards, sitemap <lastmod> of the four list pages.
// Usage: node scripts/sync-home-archive.mjs [--check]
import {readFile,writeFile} from 'node:fs/promises';
const check=process.argv.includes('--check'),LATEST=5,changed=[];
const read=f=>readFile(f,'utf8');
const once=(s,re,to,what)=>{
  const n=[...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))].length;
  if(n!==1)throw Error(`${what}: expected exactly one match, found ${n}`);
  return s.replace(re,(...m)=>typeof to==='function'?to(...m):to);
};
const save=async(f,before,after)=>{if(before===after)return;changed.push(f);if(!check)await writeFile(f,after);};
const field=(item,re,what)=>{const m=item.match(re);if(!m)throw Error(`Post item without ${what}: ${item.slice(0,120)}`);return m[1];};
const posts=(html,prefix)=>{
  const list=[...html.matchAll(/<a class="post-item" [\s\S]*?<\/a>/g)].map(m=>({
    html:m[0],href:field(m[0],/href="([^"]+)"/,'href'),date:field(m[0],/datetime="(\d{4}-\d{2}-\d{2})"/,'date')}));
  if(!list.length)throw Error(`No posts found for ${prefix}`);
  if(new Set(list.map(p=>p.href)).size!==list.length)throw Error(`Duplicate post links in ${prefix}`);
  if(list.some(p=>!p.href.startsWith(prefix)))throw Error(`Unexpected post link in ${prefix}`);
  if(list.some((p,i)=>i&&p.date>list[i-1].date))throw Error(`${prefix} is not sorted newest first`);
  return list;
};
const COUNT=/(id="post-count">)\d+(<\/strong>)/;
const HERO_POSTS=/(<strong data-count="posts">)\d+(<\/strong>)/,ABOUT_POSTS=/(<i data-count="posts">)\d+(<\/i>)/;

// Archive header figures that follow the list: documents and distinct topics.
const topicCount=list=>new Set(list.flatMap(p=>[...p.html.matchAll(/class="post-tag-chip"[^>]*>([^<]+)</g)].map(m=>m[1].trim().toLowerCase()))).size;
const totals=(html,list,what)=>{
  html=once(html,/(id="topic-count">)\d+(<\/dd>)/,(_,a,b)=>a+topicCount(list)+b,what+' topic count');
  return once(html,/(id="archive-result-count"[^>]*>)\d+/,(_,a)=>a+list.length,what+' result count');
};

const ko=await read('archive/index.html'),koPosts=posts(ko,'/archive/');
await save('archive/index.html',ko,totals(once(ko,COUNT,(_,a,b)=>a+koPosts.length+b,'archive post count'),koPosts,'archive'));

const home=await read('index.html');
let next=once(home,COUNT,(_,a,b)=>a+koPosts.length+b,'homepage post count');
next=once(next,/(id="home-archive-mix">)[^<]*(<\/small>)/,(_,a,b)=>`${a}문서 ${koPosts.length} · 분야 ${topicCount(koPosts)}${b}`,'homepage archive split');
next=once(next,/(<!-- SSS_ROBOTICS_LATEST_POSTS_START -->)[\s\S]*?(<!-- SSS_ROBOTICS_LATEST_POSTS_END -->)/,(_,a,b)=>
  `${a}\n        <div class="home-static-fallback">\n        ${koPosts.slice(0,LATEST).map(p=>p.html).join('\n        ')}\n        </div>\n        ${b}`,'homepage latest posts');
next=once(next,HERO_POSTS,(_,a,b)=>a+koPosts.length+b,'homepage hero post count');
await save('index.html',home,next);
// About pages (both languages) and the English hero show the full Korean archive total.
for(const f of ['about/index.html','en/about/index.html']){
  const page=await read(f);
  await save(f,page,once(once(page,ABOUT_POSTS,(_,a,b)=>a+koPosts.length+b,f+' post count'),/(<span data-count="topics">)\d+(<\/span>)/,(_,a,b)=>a+topicCount(koPosts)+b,f+' topic count'));
}

const en=await read('en/archive/index.html'),enPosts=posts(en,'/en/archive/'),enHome=await read('en/index.html');
await save('en/archive/index.html',en,totals(once(en,COUNT,(_,a,b)=>a+enPosts.length+b,'English archive post count'),enPosts,'English archive'));
const card=p=>`<a class="en-article-card" href="${p.href}"><span class="en-card-meta">${field(p.html,/class="post-category">([^<]+)</,'category')} · ${p.date}</span><h3>${field(p.html,/class="post-title">([^<]+)</,'title')}</h3><p>${field(p.html,/class="post-memo">([^<]+)</,'summary')}</p><span class="en-card-link">READ ARTICLE ↗</span></a>`;
await save('en/index.html',enHome,once(once(enHome,HERO_POSTS,(_,a,b)=>a+koPosts.length+b,'English homepage hero post count'),/(<!-- SSS_ENGLISH_HOME_LIBRARY_START -->)[\s\S]*?(<!-- SSS_ENGLISH_HOME_LIBRARY_END -->)/,(_,a,b)=>
  `${a}\n${enPosts.slice(0,LATEST).map(card).join('\n')}\n${b}`,'English homepage cards'));

const sitemap=await read('sitemap.xml');
let map=sitemap;
for(const [path,date] of [['/',koPosts[0].date],['/archive/',koPosts[0].date],['/en/',enPosts[0].date],['/en/archive/',enPosts[0].date]]){
  const loc=`https://www.sssrobotics.com${path}`.replace(/[.]/g,'\\.');
  if(!new RegExp(`<loc>${loc}</loc>`).test(map))continue;
  // Never move a date backwards: other edits may already have set a later one.
  map=once(map,new RegExp(`(<loc>${loc}</loc>\\s*<lastmod>)(\\d{4}-\\d{2}-\\d{2})`),(_,a,old)=>a+(date>old?date:old),`sitemap lastmod ${path}`);
}
await save('sitemap.xml',sitemap,map);

if(check&&changed.length){console.error('Out of date: '+changed.join(', ')+'\nRun node scripts/sync-home-archive.mjs');process.exit(1);}
console.log(changed.length?'Updated: '+changed.join(', '):'Already up to date',`(${koPosts.length} Korean, ${enPosts.length} English posts)`);
