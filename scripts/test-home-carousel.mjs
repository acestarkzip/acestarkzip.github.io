// Read-only browser checks for both homepages. No production writes or external requests.
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
const root=process.cwd(),origin='https://www.sssrobotics.com';
async function routeSite(page){
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname.endsWith('/blog-index.json')){
   return route.fulfill({json:{source_of_truth:'notion_database',posts:[],total_count:0},headers:{'access-control-allow-origin':'*'}});
  }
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
async function ready(page,path){
 await page.goto(origin+path,{waitUntil:'domcontentloaded'});
 await page.locator('#domains .sss-native-loop .sss-card-focused').first().waitFor();
 await page.locator('#projects .sss-native-loop .sss-card-focused').first().waitFor();
 for(const section of ['#domains','#projects']){
  assert.equal(await page.locator(section+' .sss-card-controls.sss-unified-old').count(),0,'legacy controls retained');
  assert.equal(await page.locator(section+' .sss-card-hint.sss-unified-old').count(),0,'legacy hint retained');
  assert.equal(await page.locator(section+' .sss-unified-footer .sss-card-controls').count(),1,'native controls missing or duplicated');
 }
}

// The two featured CTAs use the same neon tube. It must switch on when visible,
// stay lit, keep running during touch scrolls and light again on the next visit.
async function verifyNeon(page,path,{reduced=false,touch=false}={}){
 if(touch)assert.ok(await page.evaluate(()=>matchMedia('(max-width: 900px) and (pointer: coarse)').matches),'touch emulation missing');
 for(const section of ['#about','#community']){
  const selector=section+' .sss-community-cta.archive-cta',cta=page.locator(selector);
  assert.equal(await cta.count(),1);
  assert.equal(await cta.locator('.sss-neon-tube').count(),1);
  await cta.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.waitForFunction(s=>{const el=document.querySelector(s);return el.dataset.neon==='on'&&!el.hasAttribute('data-sss-perf-paused');},selector);
  const lit=()=>page.waitForFunction(s=>{
   const tube=document.querySelector(s+' .sss-neon-tube');
   return ['::before','::after'].every(p=>Number(getComputedStyle(tube,p).opacity)>.75);
  },selector);
  if(!reduced)await page.waitForTimeout(1000);
  await lit();
  const result=await cta.evaluate(async(el,{touch})=>{
   const style=()=>getComputedStyle(el.querySelector('.sss-neon-tube'),'::before'),states=[];
   for(let i=0;i<6;i++){
    if(touch){window.scrollBy(0,i%2?-2:2);window.dispatchEvent(new Event('scroll'));}
    await new Promise(r=>setTimeout(r,45));
    states.push(style().animationPlayState);
   }
   return {name:style().animationName,states};
  },{touch});
  if(reduced)assert.equal(result.name,'none','reduced motion should stop neon');
  else{
   assert.equal(result.name,'sss-neon-power, sss-neon-flicker');
   assert.ok(result.states.every(s=>!s.includes('paused')),'visible neon paused');
   await page.evaluate(s=>window.scrollTo({top:s==='#about'?document.documentElement.scrollHeight:0,behavior:'instant'}),section);
   await page.waitForFunction(s=>document.querySelector(s).dataset.neon==='off',selector);
   await cta.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   await page.waitForFunction(s=>document.querySelector(s).dataset.neon==='on',selector);
  }
 }
 console.log('HOME_NEON '+JSON.stringify({path,reduced,touch,result:'pass'}));
}

function controls(page,section){
 const grid=page.locator(section+' .sss-native-loop').first(),footer=page.locator(section+' .sss-unified-footer').first();
 const dots=footer.locator('.sss-unified-dots button'),buttons=footer.locator('.sss-card-controls button');
 const active=()=>dots.evaluateAll(nodes=>nodes.findIndex(n=>n.getAttribute('aria-current')==='true'));
 const wait=async i=>{await page.waitForFunction(({section,i})=>Array.from(document.querySelectorAll(section+' .sss-unified-dots button')).findIndex(n=>n.getAttribute('aria-current')==='true')===i,{section,i});};
 return {grid,dots,prev:buttons.first(),next:buttons.last(),active,wait};
}

// Homepage assistant: closed scroll is safe, navigation refreshes on open, chat and close/reopen remain available.
async function verifyAssistant(page,path){
 const launcher=page.locator('.sss-assistant-launcher'),panel=page.locator('#sss-assistant-panel');
 await launcher.waitFor({state:'visible'});
 await panel.waitFor({state:'hidden'});
 await page.evaluate(()=>scrollTo(0,Math.min(700,document.documentElement.scrollHeight-innerHeight)));
 await launcher.click();await panel.waitFor({state:'visible'});
 await panel.locator('.sss-assistant-menu').waitFor({state:'visible'});
 await panel.locator('.sss-menu-chat').click();
 const input=panel.locator('#sss-assistant-question');await input.waitFor({state:'visible'});
 await input.fill('OpenUSD');await input.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.sss-assistant-messages')?.textContent.includes('OpenUSD'));
 await panel.locator('.sss-assistant-close').click();await panel.waitFor({state:'hidden'});
 await page.evaluate(()=>scrollTo(0,0));await launcher.click();await panel.locator('.sss-assistant-menu').waitFor({state:'visible'});
 await panel.locator('.sss-assistant-close').click();await panel.waitFor({state:'hidden'});
 console.log('HOME_ASSISTANT '+JSON.stringify({path,result:'pass'}));
}


// Repeat complete circular navigation with reduced motion; assert no duplicate DOM growth.
async function verifyRepeatedCards(page,path){
 for(const section of ['#domains','#projects']){
  const c=controls(page,section);await c.grid.scrollIntoViewIfNeeded();
  const stats=await page.evaluate(section=>{
   const grid=document.querySelector(section+' .sss-native-loop');
   const dots=document.querySelector(section+' .sss-unified-dots');
   const buttons=document.querySelectorAll(section+' .sss-unified-footer .sss-card-controls > button');
   const snapshot=()=>({total:grid.querySelectorAll('[data-loop-index]').length,copies:grid.querySelectorAll('[data-loop-copy]').length,dots:dots.children.length,focus:grid.querySelectorAll('.sss-card-focused').length,index:Array.from(dots.children).findIndex(n=>n.getAttribute('aria-current')==='true')});
   const before=snapshot(),originals=Array.from(grid.querySelectorAll('[data-loop-index]:not([data-loop-copy])'));
   if(before.dots<2)throw Error('No carousel');
   for(let i=0;i<100;i++){buttons[buttons.length-1].click();buttons[0].click();}
   const after=snapshot();
   return {before,after,originalsPreserved:originals.every(n=>grid.contains(n))};
  },section);
  assert.deepEqual(stats.before,stats.after,'repeated carousel state or node growth: '+section);
  assert.ok(stats.originalsPreserved);
  assert.equal(stats.after.focus,1);
 }
 console.log('HOME_REPEAT_CARDS '+JSON.stringify({path,cycles:200,interactions:400,result:'pass'}));
}

// The project counter shows every published record, not only the five cards in the carousel.
async function verifyProjectCounter(page,path){
 const api='**/api/gallery/projects',ko=path==='/';
 const records=Array.from({length:7},(_,i)=>({id:i<3?'archive:/archive/fixture-'+i+'/':'gallery:fixture-'+i,type:i<3?'archive':'gallery',title:{ko:'기록 '+i,en:'Record '+i},url:i<3?'/archive/fixture-'+i+'/':'/gallery/?album=fixture-'+i,date:'2026-12-24',addedAt:'2026-12-24T00:00:0'+i+'Z'}));
 await page.route(api,route=>route.fulfill({json:records}));
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:900});await ready(page,path);
  await page.waitForFunction(()=>document.querySelector('#home-project-count')?.textContent==='7');
  assert.equal(await page.locator('#home-project-mix').textContent(),ko?'문서 3 · 앨범 4':'DOCS 3 · ALBUMS 4');
  assert.equal(await page.locator('#projects .post-counter').count(),1);
  assert.ok(await page.locator('#projects .post-counter').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal page overflow');
 }
 await page.unroute(api);await page.setViewportSize({width:1366,height:900});
 console.log('HOME_PROJECT_COUNTER '+JSON.stringify({path,result:'pass'}));
}

for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();await routeSite(page);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const path of ['/','/en/']){
   await ready(page,path);
   await verifyNeon(page,path,{reduced:true});
   for(const section of ['#domains','#projects']){
    const c=controls(page,section),n=await c.dots.count();assert.ok(n>=2);
    await c.grid.scrollIntoViewIfNeeded();const start=await c.active();assert.ok(start>=0);
    await c.next.click();await c.wait((start+1)%n);
    await c.prev.click();await c.wait(start);
    for(let k=0;k<n;k++)await c.next.click();
    await c.wait(start);
    await c.dots.nth((start+1)%n).click();await c.wait((start+1)%n);
    assert.equal(await c.grid.locator('.sss-card-focused:not([data-loop-copy])').count(),1);
   }
   if(name==='chromium')await verifyRepeatedCards(page,path);
   await page.setViewportSize({width:390,height:844});
   const c=controls(page,'#domains');await c.grid.scrollIntoViewIfNeeded();const i=await c.active(),n=await c.dots.count();
   await c.next.click();await c.wait((i+1)%n);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'mobile overflow');
   await page.setViewportSize({width:1366,height:900});
   await verifyAssistant(page,path);
   await verifyProjectCounter(page,path);
   console.log('HOME_REDUCED '+JSON.stringify({engine:name,path,result:'pass'}));
  }
  assert.deepEqual(errors,[],'uncaught errors in homepages');
  await context.close();
  const moving=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
  const p=await moving.newPage();await routeSite(p);
  for(const path of ['/','/en/']){
   await ready(p,path);
   await verifyNeon(p,path);
   const c=controls(p,'#domains');await c.grid.scrollIntoViewIfNeeded();await c.grid.hover();
   const start=await c.active(),n=await c.dots.count();
   await c.next.evaluate(b=>{b.click();b.click();b.click();});
   await c.wait((start+3)%n);
   const before=await c.active();
   await c.next.evaluate(b=>b.click());await c.prev.evaluate(b=>b.click());await c.wait(before);
   console.log('HOME_MOTION '+JSON.stringify({engine:name,path,result:'pass'}));
  }
  await moving.close();
  if(name==='chromium'){
   const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference',serviceWorkers:'block'});
   const p=await touch.newPage();await routeSite(p);await ready(p,'/');
   const c=controls(p,'#domains');await c.grid.scrollIntoViewIfNeeded();const rect=await c.grid.boundingBox(),before=await c.grid.evaluate(g=>g.scrollLeft),start=await c.active();
   const session=await touch.newCDPSession(p);
   const y=Math.round(rect.y+rect.height/2),x=Math.round(rect.x+rect.width-25);
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let k=1;k<=12;k++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-k*23,y}]});await p.waitForTimeout(20);}
   const during=await c.grid.evaluate(g=>g.scrollLeft);
   await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.ok(Math.abs(during-before)>20,'touch must move track before release');
   await p.waitForFunction(i=>Array.from(document.querySelectorAll('#domains .sss-unified-dots button')).findIndex(n=>n.getAttribute('aria-current')==='true')!==i,start);
   console.log('HOME_NATIVE_TOUCH pass');
   await verifyNeon(p,'/',{touch:true});
   await ready(p,'/en/');await verifyNeon(p,'/en/',{touch:true});
   await touch.close();
  }
 }finally{await browser.close();}
}
