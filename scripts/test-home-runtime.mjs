// Controlled Chromium runtime soak. No external writes, no production traffic.
import assert from 'node:assert/strict';
import {stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),origin='https://www.sssrobotics.com',results=[];
async function routeSite(page){
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname.endsWith('/blog-index.json'))return route.fulfill({json:{source_of_truth:'notion_database',posts:[],total_count:0},headers:{'access-control-allow-origin':'*'}});
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/api/members/me')return route.fulfill({json:{authenticated:false}});
  if(u.pathname==='/api/members/config')return route.fulfill({json:{googleEnabled:true,magicLinkEnabled:true,emailPasswordEnabled:true}});
  if(u.pathname.startsWith('/api/'))return route.fulfill({json:{available:false}});
  let file=resolve(root,'.'+decodeURIComponent(u.pathname));
  if(file!==root&&!file.startsWith(root+sep))return route.abort();
  try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');return await route.fulfill({path:file});}
  catch{return route.fulfill({status:404,body:'Not found'});}
 });
}
const browser=await chromium.launch({headless:true});
try{
 for(const path of ['/','/en/']){
  const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
  try{
   const page=await context.newPage();await routeSite(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const session=await context.newCDPSession(page);await session.send('Emulation.setCPUThrottlingRate',{rate:4});
   await page.goto(origin+path,{waitUntil:'domcontentloaded'});
   const grid=page.locator('#domains .sss-native-loop').first(),video=page.locator('.sss-promo-video'),promo=page.locator('[data-home-promotion]').first();
   await grid.locator('.sss-card-focused').first().waitFor();
   await video.waitFor({state:'attached'});await page.waitForLoadState('load');
   await page.mouse.move(1,1);
   const active=section=>page.locator(section+' .sss-unified-dots button').evaluateAll(ns=>ns.findIndex(n=>n.getAttribute('aria-current')==='true'));
   const promotionIndex=()=>promo.locator('.sss-promo-dots button').evaluateAll(ns=>ns.findIndex(n=>n.getAttribute('aria-current')==='true'));
   const goBottom=async()=>{await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));await page.waitForTimeout(350);};
   await promo.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>!!document.querySelector('.sss-promo-video')?.getAttribute('src'));
   const media=await video.evaluate(v=>({canPlay:v.canPlayType('video/mp4'),paused:v.paused,error:v.error?.code||null}));
   // Offscreen pause is checked on a real media element; codec support is reported separately.
   await goBottom();await page.waitForFunction(()=>document.querySelector('.sss-promo-video').paused);
   const offIndex=await promotionIndex(),offCard=await active('#domains');
   await page.waitForTimeout(5600);
   assert.equal(await promotionIndex(),offIndex,'offscreen promotion advanced');
   assert.equal(await active('#domains'),offCard,'offscreen carousel advanced');
   assert.equal(await video.evaluate(v=>v.paused),true,'offscreen video not paused');
   await grid.scrollIntoViewIfNeeded();await page.mouse.move(1,1);
   const before=await active('#domains');await page.waitForFunction(i=>Array.from(document.querySelectorAll('#domains .sss-unified-dots button')).findIndex(b=>b.getAttribute('aria-current')==='true')!==i,before,{timeout:15000});
   // Use actual autoplay above; reduced motion below makes repeated interactions deterministic.
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForTimeout(500);
   const sample=async(label)=>{
    await session.send('HeapProfiler.collectGarbage');
    const h=await session.send('Runtime.getHeapUsage'),d=await session.send('Memory.getDOMCounters');
    const counts=await page.evaluate(()=>({cards:document.querySelectorAll('#domains [data-loop-index],#projects [data-loop-index]').length,copies:document.querySelectorAll('#domains [data-loop-copy],#projects [data-loop-copy]').length,assistants:document.querySelectorAll('.sss-assistant-root').length,videos:document.querySelectorAll('.sss-promo-video').length}));
    return {label,usedHeapBytes:h.usedSize,totalHeapBytes:h.totalSize,nodes:d.nodes,documents:d.documents,eventListeners:d.jsEventListeners,counts};
   };
   const cycle=async()=>{
    for(const section of ['#domains','#projects']){
     await page.locator(section+' .sss-native-loop').first().scrollIntoViewIfNeeded();
     await page.evaluate(section=>{const bs=document.querySelectorAll(section+' .sss-unified-footer .sss-card-controls > button');for(let k=0;k<20;k++){bs[bs.length-1].click();bs[0].click();}},section);
    }
    const launcher=page.locator('.sss-assistant-launcher'),panel=page.locator('#sss-assistant-panel');
    await launcher.click();await panel.waitFor({state:'visible'});
    const expected=path==='/en/'?'RESEARCH':'연구분야';
    assert.equal((await page.locator('#primary-nav a[href$="#domains"]').textContent()).trim(),expected,'header research label');
    assert.equal((await panel.locator('[data-menu-section="domains"]').textContent()).trim(),expected,'assistant research label');
    assert.equal(await page.locator('#contact > .sss-contact-toolbar + .sss-contact-grid').count(),1,'contact status above grid');
    await panel.locator('.sss-assistant-close').click();await panel.waitFor({state:'hidden'});
    await goBottom();
   };
   await cycle();await page.waitForTimeout(1500);const baseline=await sample('warm');
   const samples=[baseline];
   for(let i=1;i<=6;i++){await cycle();await page.waitForTimeout(1500);samples.push(await sample('cycle-'+i));}
   for(const entry of samples)assert.deepEqual(entry.counts,baseline.counts,'persistent carousel/assistant/media element growth');
   assert.deepEqual(errors,[],'uncaught runtime errors');
   const result={path,media,offscreenPaused:true,autoResume:true,cycles:6,cardInteractions:480,samples};
   results.push(result);console.log('HOME_RUNTIME '+JSON.stringify(result));
  }finally{await context.close();}
 }
 await mkdir('home-runtime-reports',{recursive:true});await writeFile('home-runtime-reports/runtime.json',JSON.stringify(results,null,2));
}finally{await browser.close();}
