// Controlled comparison of main and candidate; not field Web Vitals or actual device FPS.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const output=[];
const browser=await chromium.launch({headless:true});
try{
 for(const [variant,port] of [['base',4186],['candidate',4185]]){
  const origin='http://127.0.0.1:'+port;
  for(const [mode,width,height] of [['desktop',1920,1080],['portrait',1080,1920],['mobile',390,844]]){
   for(const path of ['/','/en/']){
    const context=await browser.newContext({viewport:{width,height},isMobile:mode==='mobile',hasTouch:mode==='mobile',deviceScaleFactor:mode==='mobile'?2:1,serviceWorkers:'block',reducedMotion:'no-preference'});
    try{
     const page=await context.newPage();
     await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin)return route.abort();
      if(u.pathname==='/api/members/me')return route.fulfill({json:{authenticated:false}});
      if(u.pathname==='/api/members/config')return route.fulfill({json:{googleEnabled:true,emailPasswordEnabled:true}});
      if(u.pathname.startsWith('/api/'))return route.fulfill({json:{available:false}});
      return route.continue();
     });
     if(mode==='mobile'){const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});}
     await page.goto(origin+path,{waitUntil:'domcontentloaded'});
     for(const section of ['#domains','#projects']){
      const grid=page.locator(section+' .sss-native-loop').first();
      await grid.locator('.sss-card-focused').first().waitFor();
      await grid.scrollIntoViewIfNeeded();
      // Pause autoplay without altering the animation being measured.
      const current=page.locator(section+' .sss-unified-dots button[aria-current="true"]').first();
      await current.evaluate(b=>b.click());
      await page.waitForFunction(s=>document.querySelector(s+' .sss-unified-dots')?.dataset.paused==='true',section);
      const samples=await page.evaluate(async section=>{
       const dots=document.querySelector(section+' .sss-unified-dots');
       const buttons=document.querySelectorAll(section+' .sss-unified-footer .sss-card-controls > button');
       const active=()=>Array.from(dots.children).findIndex(b=>b.getAttribute('aria-current')==='true');
       const tick=()=>new Promise(r=>requestAnimationFrame(r));
       const results=[];
       for(const dir of [1,1,1,-1,-1]){
        const startIndex=active(),expected=(startIndex+dir+dots.children.length)%dots.children.length;
        const button=dir>0?buttons[buttons.length-1]:buttons[0];
        const frames=[];let prev=await tick();const started=prev;button.click();
        while(active()!==expected){
         const now=await tick();frames.push(now-prev);prev=now;
         if(now-started>2500)throw Error('Carousel did not reach expected card '+section);
        }
        const durationMs=prev-started;
        const sorted=[...frames].sort((a,b)=>a-b);
        results.push({durationMs,p95FrameMs:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]??0,framesOver33Ms:frames.filter(x=>x>33.4).length});
       }
       return results;
      },section);
      const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
      output.push({variant,mode,path,section,samples,medianDurationMs:median(samples.map(s=>s.durationMs)),medianP95FrameMs:median(samples.map(s=>s.p95FrameMs)),framesOver33Ms:samples.reduce((a,b)=>a+b.framesOver33Ms,0)});
     }
    }finally{await context.close();}
   }
  }
 }
 await mkdir('home-perf-reports',{recursive:true});
 await writeFile('home-perf-reports/carousel.json',JSON.stringify(output,null,2));
 console.log('HOME_CAROUSEL_LAB '+JSON.stringify(output));
}finally{await browser.close();}
