// Tell search engines that support IndexNow (Bing, Naver and others share submissions) which pages changed.
// Source of truth: sitemap.xml. A page counts as changed when it is new, its <lastmod> moved forward, or it was removed.
// Google does not take part in IndexNow; it keeps reading sitemap.xml.
// Usage: node scripts/indexnow.mjs --before <old sitemap.xml> [--dry-run]
//        node scripts/indexnow.mjs --all [--dry-run]
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const ORIGIN='https://www.sssrobotics.com';
export const KEY='5b73b22c926213fac95006576fa575af'; // Public by design: search engines read /<key>.txt to confirm ownership.
const ENDPOINT='https://api.indexnow.org/indexnow';

export function parseSitemap(xml){
  const pages=new Map();
  for(const [,entry] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)){
    const loc=entry.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1];
    if(!loc)throw Error('Sitemap entry without <loc>');
    if(new URL(loc).origin!==ORIGIN)throw Error('Unexpected host in sitemap: '+loc);
    pages.set(loc,entry.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/)?.[1]||'');
  }
  if(!pages.size)throw Error('Sitemap has no pages');
  return pages;
}

export function changedPages(before,after){
  const updated=[...after].filter(([url,date])=>!before.has(url)||date>before.get(url)).map(([url])=>url);
  const removed=[...before.keys()].filter(url=>!after.has(url));
  // The homepage and list pages show the latest posts. A bot refreshes their dates later, so include them here.
  const lists=new Set(),touched=[...updated,...removed];
  if(touched.some(url=>url.startsWith(ORIGIN+'/archive/')))['/','/archive/'].forEach(p=>lists.add(ORIGIN+p));
  if(touched.some(url=>url.startsWith(ORIGIN+'/en/archive/')))['/en/','/en/archive/'].forEach(p=>lists.add(ORIGIN+p));
  return {updated:[...new Set([...updated,...[...lists].filter(url=>after.has(url))])],removed};
}

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const get=(url,fetcher)=>fetcher(url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(20000)});

// Do not announce a page before it is public: wait until the live sitemap carries the same change.
export async function waitUntilLive(after,removed,{fetcher=fetch,tries=40,pause=15000}={}){
  let reason='';
  for(let i=1;i<=tries;i++){
    try{
      const r=await get(ORIGIN+'/sitemap.xml?indexnow='+Date.now(),fetcher);
      if(!r.ok)throw Error('sitemap.xml HTTP '+r.status);
      const live=parseSitemap(await r.text());
      const stale=[...after].filter(([url,date])=>!live.has(url)||live.get(url)<date).map(([url])=>url).concat(removed.filter(url=>live.has(url)));
      if(!stale.length)return;
      reason=stale.length+' page(s) not deployed yet, e.g. '+stale[0];
    }catch(e){reason=e.message;}
    if(i<tries)await wait(pause);
  }
  throw Error('Site did not update in time: '+reason);
}

export async function submit(urls,{fetcher=fetch,tries=4,pause=20000}={}){
  const key=await get(ORIGIN+'/'+KEY+'.txt',fetcher);
  if(!key.ok||(await key.text()).trim()!==KEY)throw Error('IndexNow key file is not public at /'+KEY+'.txt');
  const body=JSON.stringify({host:new URL(ORIGIN).host,key:KEY,keyLocation:ORIGIN+'/'+KEY+'.txt',urlList:urls});
  for(let i=1;;i++){
    let status=0,detail='';
    try{
      const r=await fetcher(ENDPOINT,{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body,signal:AbortSignal.timeout(30000)});
      if(r.status===200||r.status===202)return r.status;
      status=r.status;detail=(await r.text()).slice(0,300);
    }catch(e){detail=e.message;}
    // 4xx other than 429 means the request itself is wrong, so repeating it cannot help.
    if((status>=400&&status<500&&status!==429)||i>=tries)throw Error(`IndexNow refused the submission: HTTP ${status} ${detail}`);
    await wait(pause*i);
  }
}

async function main(){
  const args=process.argv.slice(2),dry=args.includes('--dry-run'),after=parseSitemap(await readFile('sitemap.xml','utf8'));
  let updated,removed=[];
  if(args.includes('--all'))updated=[...after.keys()];
  else{
    const file=args[args.indexOf('--before')+1];
    if(!args.includes('--before')||!file)throw Error('Use --before <old sitemap.xml> or --all');
    ({updated,removed}=changedPages(parseSitemap(await readFile(file,'utf8')),after));
  }
  const urls=[...updated,...removed];
  if(!urls.length){console.log('No page changes to announce.');return;}
  console.log(`${updated.length} new or updated, ${removed.length} removed:\n${urls.join('\n')}`);
  if(dry){console.log('Dry run: nothing was sent.');return;}
  await waitUntilLive(new Map([...after].filter(([url])=>updated.includes(url))),removed);
  console.log(`IndexNow accepted ${urls.length} page(s): HTTP ${await submit(urls)}`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
