// Controlled lab sample; not real device FPS or field Web Vitals.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
const origin='http://127.0.0.1:4173';
const path='/archive/robot-learning-gait-policies/';
const browser=await chromium.launch({headless:true});
const results=[];
try {
  for(const [mode,width,height] of [['desktop',1920,1080],['portrait',1080,1920],['mobile',390,844]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:mode==='mobile',hasTouch:mode==='mobile',deviceScaleFactor:mode==='mobile'?2:1,serviceWorkers:'block'});
    const page=await context.newPage();
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    await page.locator('body.sss-responsive-toc').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const metrics=await page.evaluate(async()=>{
      const frames=[];
      const end=Math.max(0,document.documentElement.scrollHeight-innerHeight);
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      await tick();
      scrollTo({top:0,behavior:'instant'});
      let prev=await tick();
      for(let i=1;i<=120;i++){
        scrollTo({top:end*i/120,behavior:'instant'});
        const now=await tick();
        frames.push(now-prev);
        prev=now;
      }
      const sorted=[...frames].sort((a,b)=>a-b);
      const sum=frames.reduce((a,b)=>a+b,0);
      return {samples:frames.length,scrollRangePx:end,meanFrameMs:sum/frames.length,p95FrameMs:sorted[Math.ceil(sorted.length*.95)-1],maxFrameMs:sorted.at(-1),effectiveFps:1000*frames.length/sum,framesOver33Ms:frames.filter(x=>x>33.4).length};
    });
    if(!metrics.scrollRangePx) throw Error('No scrollable article');
    results.push({mode,width,height,...metrics});
    await context.close();
  }
  // Record actual moved elements and initial header geometry at Lighthouse viewport sizes.
  for (const [mode,width,height] of [['desktop',1350,940],['mobile',412,823]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:mode==='mobile',hasTouch:mode==='mobile',serviceWorkers:'block'});
    const page=await context.newPage();
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await page.addInitScript(()=>{
      const out=window.__archiveLayoutTrace={shifts:[],geometry:[]};
      new PerformanceObserver(list=>{
        for(const e of list.getEntries()) if(!e.hadRecentInput) out.shifts.push({time:e.startTime,value:e.value,sources:e.sources.map(s=>({node:s.node?.tagName+'#'+(s.node?.id||'')+'.'+(typeof s.node?.className==='string'?s.node.className:''),previous:[s.previousRect.x,s.previousRect.y,s.previousRect.width,s.previousRect.height],current:[s.currentRect.x,s.currentRect.y,s.currentRect.width,s.currentRect.height]}))});
      }).observe({type:'layout-shift',buffered:true});
      const sample=()=>{
        const h=document.querySelector('.site-header'),m=document.querySelector('main'),a=document.querySelector('.article-layout'),title=document.querySelector('h1');
        const row=[h,m,a,title].map(x=>{const r=x?.getBoundingClientRect();return r?[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]:null});
        const state={rects:row,classes:document.documentElement.className,body:document.body?.className};
        if(JSON.stringify(state)!==out.last){out.last=JSON.stringify(state);out.geometry.push({t:Math.round(performance.now()),...state});}
        if(performance.now()<4500)requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const cdp=await context.newCDPSession(page);
    if(mode==='mobile') await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:mode==='mobile'?150:40,downloadThroughput:(mode==='mobile'?1600:10000)*1024/8,uploadThroughput:750*1024/8});
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(4800);
    const trace=await page.evaluate(()=>window.__archiveLayoutTrace);
    console.log('LAYOUT_TRACE '+JSON.stringify({mode,...trace}));
    await context.close();
  }
  await mkdir('archive-perf-reports',{recursive:true});
  await writeFile('archive-perf-reports/scroll-lab.json',JSON.stringify(results,null,2));
  console.log('SCROLL_LAB '+JSON.stringify(results));
} finally {await browser.close();}
