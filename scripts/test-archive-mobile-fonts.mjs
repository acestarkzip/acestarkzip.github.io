// Compare real-network assets under the same browser conditions, overriding only HTML
// and the new stylesheet from the checked-out candidate. No production API writes.
import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const origin='https://www.sssrobotics.com',root=process.cwd(),base=resolve(root,'.archive-baseline');
const cssPath='/css/archive-mobile-fonts.css';
const css=await readFile(join(root,cssPath),'utf8');
assert.equal((css.match(/font-display: optional;/g)||[]).length,92);
const pages=[
 {name:'research',path:'/archive/robot-learning-gait-policies/',runs:3},
 {name:'image',path:'/archive/llm-02-design-image-processing-guide/',runs:1},
 {name:'english',path:'/en/archive/openusd-01-physical-ai-omniverse/',runs:1}
];
const browser=await chromium.launch({headless:true});
const results=[];
async function sample(target,variant,width,iteration){
 const context=await browser.newContext({viewport:{width,height:823},deviceScaleFactor:1,isMobile:width<=680,hasTouch:width<=680,serviceWorkers:'block'});
 const page=await context.newPage();
 const html=await readFile(join(variant==='base'?base:root,target.path,'index.html'),'utf8');
 const fontRequests=[],fontResponses=[],errors=[];
 page.on('request',r=>{if(r.resourceType()==='font')fontRequests.push(r.url());});
 page.on('response',r=>{if(r.request().resourceType()==='font')fontResponses.push({url:r.url(),status:r.status()});});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(req.method()!=='GET'||/\/api\/|cloudflareinsights|google-analytics|googletagmanager|sssrobotics-counter/.test(req.url())){await route.abort();return;}
  if(req.isNavigationRequest()&&u.origin===origin&&u.pathname===target.path){await route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});return;}
  if(u.origin===origin&&u.pathname===cssPath){await route.fulfill({status:200,contentType:'text/css; charset=utf-8',body:css});return;}
  await route.continue();
 });
 await page.addInitScript(()=>{
  const trace=window.__fontTrace={shifts:[],lcp:0,fonts:[]};
  new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)trace.shifts.push({t:e.startTime,v:e.value,nodes:e.sources.map(s=>({node:s.node?.tagName,cls:String(s.node?.className||''),previousY:s.previousRect.y,currentY:s.currentRect.y}))});}).observe({type:'layout-shift',buffered:true});
  new PerformanceObserver(list=>{for(const e of list.getEntries())trace.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});
  document.fonts.addEventListener('loadingdone',e=>trace.fonts.push({t:performance.now(),families:[...e.fontfaces].map(f=>f.family)}));
 });
 const cdp=await context.newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:width<=680?4:1});
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:width<=680?150:40,downloadThroughput:(width<=680?1600:10000)*1024/8,uploadThroughput:750*1024/8});
 try{
  await page.goto(origin+target.path,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForTimeout(8500);
  const state=await page.evaluate(()=>{
   const t=window.__fontTrace;let max=0,sum=0,start=-1,last=-1;
   for(const e of t.shifts){if(start<0||e.t-last>1000||e.t-start>5000){start=e.t;sum=0;}sum+=e.v;last=e.t;max=Math.max(max,sum);}
   const mobile=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(l=>l.href.includes('/css/archive-mobile-fonts.css'));
   return {cls:max,lcpMs:t.lcp,shifts:t.shifts,fonts:t.fonts,loadedFaces:[...document.fonts].filter(f=>f.status==='loaded').map(f=>({family:f.family,display:f.display})),mobileCss:mobile.length===1&&!!mobile[0].sheet&&matchMedia(mobile[0].media).matches,optionalFaces:[...document.fonts].filter(f=>f.family.includes('Pretendard')&&f.display==='optional').length,swapFaces:[...document.fonts].filter(f=>f.family.includes('Pretendard')&&f.display==='swap').length,reading:document.body.classList.contains('sss-responsive-toc')};
  });
  assert.ok(state.reading,'Article navigation failed');
  if(variant==='candidate'&&width<=680){assert.ok(state.mobileCss,'Mobile font stylesheet not active');assert.equal(state.optionalFaces,92,'Missing optional subset rules');}
  const result={name:target.name,variant,width,iteration,...state,fontRequests:fontRequests.length,fontResponses:fontResponses.filter(f=>f.status===200).length,errors};
  results.push(result);console.log('FONT_TRACE '+JSON.stringify(result));
 }finally{await context.close();}
}
try{
 for(const target of pages){
  for(let i=1;i<=target.runs;i++){
   for(const variant of (i===2?['candidate','base']:['base','candidate']))await sample(target,variant,412,i);
  }
 }
 await sample(pages[0],'candidate',1920,1);
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const summary={};
 for(const target of pages){
  summary[target.name]={};
  for(const variant of ['base','candidate']){
   const r=results.filter(x=>x.name===target.name&&x.variant===variant&&x.width===412);
   summary[target.name][variant]={cls:median(r.map(x=>x.cls)),lcpMs:median(r.map(x=>x.lcpMs)),fontResponses:r.map(x=>x.fontResponses),samples:r.map(x=>({cls:x.cls,lcpMs:x.lcpMs}))};
  }
 }
 await mkdir('archive-font-reports',{recursive:true});
 await writeFile('archive-font-reports/traces.json',JSON.stringify(results,null,2));
 await writeFile('archive-font-reports/summary.json',JSON.stringify(summary,null,2));
 console.log('FONT_COMPARISON '+JSON.stringify(summary));
 assert.ok(summary.research.candidate.cls<=0.1,'Mobile research CLS exceeds target');
 for(const n of Object.keys(summary))assert.ok(summary[n].candidate.cls<=Math.max(.1,summary[n].base.cls+.02),'CLS regression '+n);
 assert.ok(results.filter(r=>r.variant==='base'&&r.width===412).some(r=>r.fontResponses>0),'No baseline fonts reached the browser; comparison is inconclusive');
}finally{await browser.close();}
