// Verify only non-rendering SVG comments and responsive image hints changed.
import assert from 'node:assert/strict';
import {readFile, readdir, stat} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),base=resolve(root,'.archive-baseline');
let diagrams=0,comments=0,images=0,pages=0;
for(const dir of ['archive','en/archive']){
  for(const entry of await readdir(join(root,dir),{withFileTypes:true})){
    if(!entry.isDirectory())continue;
    const path=join(dir,entry.name,'index.html');
    let old,next;try{[old,next]=await Promise.all([readFile(join(base,path),'utf8'),readFile(join(root,path),'utf8')]);}catch(e){if(e.code==='ENOENT')continue;throw e}
    if(old===next)continue;
    let expected=old.replace(/<svg\b[\s\S]*?<\/svg>/g,s=>{
      diagrams++;return s.replace(/<!--[\s\S]*?-->/g,()=>{comments++;return ''});
    });
    expected=expected.replace(/<article\b[\s\S]*?<\/article>/g,a=>a.replace(/<img\b[^>]*>/g,t=>{
      if(path.startsWith('en/archive/')&&t.includes('9002a00ee54c.webp')&&!t.includes('srcset=')){
        const src=t.match(/\bsrc="([^"]+)"/)[1];images++;
        return t.slice(0,-1)+' srcset="https://www.sssrobotics.com/images/articles/openusd-01-physical-ai-omniverse/image-01-9002a00ee54c-480.webp 479w, '+src+' 631w" sizes="(max-width: 800px) calc(100vw - 40px), 760px">';
      }
      if(!/\bloading="lazy"/.test(t)||!/\bsrcset="[^"]+"/.test(t)||!/\bwidth="\d+"/.test(t)||!/\bheight="\d+"/.test(t))return t;
      return t.replace(/\bsizes="(?!auto(?:,|"))([^"]+)"/,(_,s)=>{images++;return 'sizes="auto, '+s+'"';});
    }));
    assert.equal(next,expected,'Unexpected article change: '+path);
    for(const m of next.matchAll(/<img\b[^>]*\bsrcset="([^"]+)"[^>]*>/g)){
      for(const candidate of m[1].split(',')){
        const u=new URL(candidate.trim().split(/\s+/)[0],'https://www.sssrobotics.com');
        if(u.origin==='https://www.sssrobotics.com')assert.ok((await stat(join(root,decodeURIComponent(u.pathname)))).isFile(),'Missing image '+u.pathname);
      }
    }
    pages++;
  }
}
assert.ok(pages>0&&diagrams>0&&images>0);
console.log('MEDIA_SOURCE '+JSON.stringify({pages,diagrams,comments,images}));
const browser=await chromium.launch();
const origin='https://www.sssrobotics.com';
async function load(dir,path,width){
  const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin||route.request().method()!=='GET'){await route.abort();return;}
    if(u.pathname==='/api/members/me'){await route.fulfill({json:{authenticated:false}});return;}
    let p=resolve(dir,'.'+decodeURIComponent(u.pathname));
    if(!p.startsWith(dir+sep)){await route.abort();return;}
    try{if((await stat(p)).isDirectory())p=join(p,'index.html');await route.fulfill({path:p});}
    catch{await route.fulfill({status:404,body:'Not found'});}
  });
  await page.goto(origin+path,{waitUntil:'load'});
  await page.locator('body.sss-responsive-toc').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  return {context,page};
}
try{
  for(const width of [390,1920]){
    const path='/archive/robot-learning-gait-policies/';
    const a=await load(base,path,width),b=await load(root,path,width);
    const count=await a.page.locator('.diagram svg').count();
    assert.equal(await b.page.locator('.diagram svg').count(),count);
    for(let i=0;i<count;i++){
      const x=a.page.locator('.diagram svg').nth(i),y=b.page.locator('.diagram svg').nth(i);
      const before=await x.screenshot({animations:'disabled'}),after=await y.screenshot({animations:'disabled'});
      assert.ok(before.equals(after),'SVG pixels changed at '+width+' diagram '+i);
    }
    console.log('SVG_PIXEL_PARITY '+JSON.stringify({width,diagrams:count,pass:true}));
    await a.context.close();await b.context.close();
  }
  for(const path of ['/archive/llm-02-design-image-processing-guide/','/en/archive/openusd-01-physical-ai-omniverse/','/en/archive/openusd-02-stage-scene-graph/']){
    const {context,page}=await load(root,path,390);
    const list=page.locator('article img');
    const n=await list.count();
    assert.ok(n>0);
    for(let i=0;i<n;i++){
      const image=list.nth(i);await image.scrollIntoViewIfNeeded();
      await image.evaluate(el=>el.decode());
      const info=await image.evaluate(el=>({src:el.currentSrc,width:el.getBoundingClientRect().width,natural:el.naturalWidth,complete:el.complete}));
      assert.ok(info.complete&&info.width>0&&info.natural>0,'Image failed '+path+' '+i);
      if(path.startsWith('/en/'))assert.ok(info.src.endsWith('-480.webp'),'Small-screen source not selected: '+info.src);
    }
    console.log('MEDIA_IMAGE_LOAD '+JSON.stringify({path,count:n,pass:true}));
    await context.close();
  }
}finally{await browser.close();}
