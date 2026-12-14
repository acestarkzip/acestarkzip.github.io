// Compare the actual previous production homepage with the candidate.
// Browser frame intervals and scroll samples are lab observations, not device GPU FPS.
import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const origin='https://www.sssrobotics.com',results=[];
const browser=await chromium.launch({headless:true});
try{
 for(const [variant,root] of [['base',resolve(process.argv[2])],['candidate',process.cwd()]]){
  const index=JSON.parse(await readFile(resolve(root,'TIL/blog-index.json'),'utf8'));
  for(const [mode,width,height,cpu,touch] of [['desktop',1366,900,1,false],['portrait',1080,1920,1,false],['mobile',390,844,4,true],['small-mobile',360,800,6,true]]){
   for(const path of ['/','/en/']){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:touch?2:1,isMobile:touch,hasTouch:touch,serviceWorkers:'block'});
    try{
     const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.hostname==='raw.githubusercontent.com'&&u.pathname.endsWith('/blog-index.json'))return route.fulfill({json:index,headers:{'access-control-allow-origin':'*'}});
      if(u.origin!==origin)return route.abort();
      if(u.pathname==='/api/members/me')return route.fulfill({json:{authenticated:false}});
      if(u.pathname==='/api/members/config')return route.fulfill({json:{googleEnabled:true,emailPasswordEnabled:true}});
      if(u.pathname.startsWith('/api/'))return route.fulfill({json:{available:false}});
      let file=resolve(root,'.'+decodeURIComponent(u.pathname));
      if(file!==root&&!file.startsWith(root+sep))return route.abort();
      try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');return await route.fulfill({path:file});}catch{return route.fulfill({status:404,body:'Not found'});}
     });
     const cdp=await context.newCDPSession(page);if(cpu>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
     await page.goto(origin+path,{waitUntil:'domcontentloaded'});
     await page.locator('#domains .sss-native-loop .sss-card-focused').first().waitFor();
     const panel=page.locator('#sss-assistant-panel'),launcher=page.locator('.sss-assistant-launcher');
     const archive=path==='/'?'blog':'library';
     for(const [from,to,reduced] of [['community','domains',false],['domains','community',false],['contact','domains',false],['domains','contact',false],[archive,'projects',false],['community','domains',true]]){
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
      await page.evaluate(id=>document.getElementById(id).scrollIntoView({block:'start',behavior:'instant'}),from);
      await page.waitForTimeout(800);
      await launcher.click();await panel.locator('.sss-assistant-menu').waitFor({state:'visible'});
      const before=await page.evaluate(id=>{
       const el=document.getElementById(id),margin=parseFloat(getComputedStyle(el).scrollMarginTop)||0,padding=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
       const destination=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,scrollY+el.getBoundingClientRect().top-margin-padding));
       return {y:scrollY,distance:Math.abs(destination-scrollY),destination,historyLength:history.length};
      },to);
      await page.evaluate(()=>{
       const t={start:performance.now(),samples:[],longTasks:[],frame:0};
       const tick=now=>{t.samples.push({t:now-t.start,y:scrollY});t.frame=requestAnimationFrame(tick);};t.frame=requestAnimationFrame(tick);
       let po;try{po=new PerformanceObserver(list=>{for(const e of list.getEntries())t.longTasks.push(e.duration)});po.observe({type:'longtask'});}catch{}
       window.__assistantNavTrace={t,po};
      });
      await panel.locator('[data-menu-section="'+to+'"]').click();
      await panel.waitFor({state:'hidden'});
      // Observe a complete window including close, scroll, and layout settling.
      // Do not stop simply because the starting position happens to be at page bottom.
      await page.waitForTimeout(variant==='base'?2300:1400);
      const info=await page.evaluate(id=>{
       const {t,po}=window.__assistantNavTrace;cancelAnimationFrame(t.frame);po?.disconnect();
       const el=document.getElementById(id),margin=parseFloat(getComputedStyle(el).scrollMarginTop)||0,padding=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
       const destination=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,scrollY+el.getBoundingClientRect().top-margin-padding));
       const moving=[];let lastMove=-1;for(let i=1;i<t.samples.length;i++)if(Math.abs(t.samples[i].y-t.samples[i-1].y)>1){moving.push(t.samples[i].t-t.samples[i-1].t);lastMove=t.samples[i].t;}
       return {y:scrollY,top:el.getBoundingClientRect().top,margin,padding,destination,landingError:Math.abs(destination-scrollY),movingFrames:moving.length,maxMovingFrameMs:Math.max(0,...moving),over33:moving.filter(x=>x>33.4).length,longTasks:t.longTasks,lastMoveMs:lastMove,historyOpen:!!history.state?.__sssAssistantPanelOpen,panelHidden:document.getElementById('sss-assistant-panel').hidden};
      },to);
      const row={variant,mode,path,from,to,reduced,before,...info};results.push(row);console.log('ASSISTANT_NAV_AUDIT '+JSON.stringify(row));
      assert.ok(info.panelHidden&&!info.historyOpen,'assistant close/history');
      if(variant==='candidate'){
       assert.ok(info.landingError<=8,'navigation landing '+JSON.stringify(row));
       if(before.distance>20)assert.ok(Math.abs(info.y-before.y)>5,'navigation moved');
       if(reduced||before.distance>height*1.25+100)assert.ok(info.movingFrames<=3,'long shortcut swept intermediate sections');
      }
     }
     assert.deepEqual(errors,[],'uncaught errors');
    }finally{await context.close();}
   }
  }
 }
}finally{await mkdir('home-assistant-nav-reports',{recursive:true});await writeFile('home-assistant-nav-reports/audit.json',JSON.stringify(results,null,2));await browser.close();}
