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
  await mkdir('archive-perf-reports',{recursive:true});
  await writeFile('archive-perf-reports/scroll-lab.json',JSON.stringify(results,null,2));
  console.log('SCROLL_LAB '+JSON.stringify(results));
} finally {await browser.close();}
