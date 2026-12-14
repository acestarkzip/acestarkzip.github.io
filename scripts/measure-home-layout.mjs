// Read-only comparison of homepage layout shifts and geometry; no external API writes.
import {chromium} from 'playwright';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
const origin='https://www.sssrobotics.com';
const results=[];
const browser=await chromium.launch({headless:true});
try{
 for(const variant of ['base','candidate']){
  const root=resolve(variant==='base'?'.home-layout-baseline':'.');
  for(const [mode,width,height] of [['desktop',1350,940],['portrait',1080,1920],['mobile',390,844]]){
   for(const path of ['/','/en/']){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:mode==='mobile'?2:1,isMobile:mode==='mobile',hasTouch:mode==='mobile',serviceWorkers:'block',reducedMotion:'no-preference'});
    try{
     const page=await context.newPage();
     await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin)return route.abort();
      if(u.pathname==='/api/members/me')return route.fulfill({json:{authenticated:false}});
      if(u.pathname==='/api/members/config')return route.fulfill({json:{googleEnabled:true,magicLinkEnabled:true,emailPasswordEnabled:true}});
      if(u.pathname.startsWith('/api/'))return route.fulfill({json:{available:false}});
      let file=resolve(root,'.'+decodeURIComponent(u.pathname));
      if(file!==root&&!file.startsWith(root+sep))return route.abort();
      try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');return await route.fulfill({path:file});}
      catch{return route.fulfill({status:404,body:'Not found'});}
     });
     await page.addInitScript(()=>{
      const trace=window.__homeLayoutTrace={shifts:[],geometry:[],events:[],paint:[]};
      const describe=n=>n?{tag:n.tagName,id:n.id||'',className:typeof n.className==='string'?n.className:'',section:n.closest?.('section,header,aside,main')?.id||''}:null;
      const rect=r=>[r.x,r.y,r.width,r.height].map(v=>Math.round(v*10)/10);
      new PerformanceObserver(list=>{
       for(const e of list.getEntries())if(!e.hadRecentInput)trace.shifts.push({time:Math.round(e.startTime),value:e.value,sources:e.sources.map(s=>({element:describe(s.node),previous:rect(s.previousRect),current:rect(s.currentRect)}))});
      }).observe({type:'layout-shift',buffered:true});
      new PerformanceObserver(list=>{for(const e of list.getEntries())trace.paint.push({name:e.name,time:Math.round(e.startTime)});}).observe({type:'paint',buffered:true});
      document.addEventListener('DOMContentLoaded',()=>trace.events.push({name:'DOMContentLoaded',time:Math.round(performance.now())}),{once:true});
      window.addEventListener('load',()=>trace.events.push({name:'load',time:Math.round(performance.now())}),{once:true});
      const selectors=['.site-header','.header-inner','.header-brand','.primary-nav','#academy-launch-banner','#about','#hero-title','[data-home-promotion]','#domains','#projects','#blog,#library'];
      let last='';
      function sample(){
       const row=Object.fromEntries(selectors.map(s=>{const n=document.querySelector(s);return [s,n?rect(n.getBoundingClientRect()):null];}));
       const status={row,headerReady:document.documentElement.classList.contains('sss-shared-header'),cardsReady:!!document.querySelector('.sss-native-loop'),fonts:document.fonts.status};
       const key=JSON.stringify(status);
       if(last!==key&&trace.geometry.length<160){last=key;trace.geometry.push({time:Math.round(performance.now()),...status});}
       if(performance.now()<5000)requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
     });
     const cdp=await context.newCDPSession(page);
     if(mode==='mobile')await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
     await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:mode==='mobile'?150:40,downloadThroughput:(mode==='mobile'?1600:10000)*1024/8,uploadThroughput:750*1024/8});
     await page.goto(origin+path,{waitUntil:'domcontentloaded'});
     await page.locator('#domains .sss-native-loop .sss-card-focused').first().waitFor();
     await page.waitForTimeout(5200);
     const trace=await page.evaluate(()=>window.__homeLayoutTrace);
     let max=0,session=0,start=-1,last=-1;
     for(const shift of trace.shifts){if(start<0||shift.time-last>1000||shift.time-start>5000){start=shift.time;session=0;}session+=shift.value;last=shift.time;max=Math.max(max,session);}
     const row={variant,mode,path,cls:max,trace};results.push(row);
     console.log('HOME_LAYOUT '+JSON.stringify({variant,mode,path,cls:max,shifts:trace.shifts,first:trace.geometry[0],last:trace.geometry.at(-1),events:trace.events,paint:trace.paint}));
    }finally{await context.close();}
   }
  }
 }
 await mkdir('home-layout-reports',{recursive:true});
 await writeFile('home-layout-reports/layout-trace.json',JSON.stringify(results,null,2));
}finally{await browser.close();}
