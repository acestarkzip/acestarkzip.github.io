// Read-only audit of the actual checked-out homepage and its committed archive index.
// Frame intervals are main-thread rAF observations, not physical-device GPU FPS.
import assert from 'node:assert/strict';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),origin='https://www.sssrobotics.com';
const index=JSON.parse(await readFile('TIL/blog-index.json','utf8'));
assert.equal(index.source_of_truth,'notion_database');
assert.ok(index.posts.length>=5,'non-empty real archive fixture required');
const results=[],failures=[],pipeline=[];
const browser=await chromium.launch({headless:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const p95=values=>{const a=[...values].sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*.95)-1)]??0;};
try{
 for(const profile of [{name:'desktop',width:1366,height:900,cpu:1,touch:false},{name:'portrait',width:1080,height:1920,cpu:1,touch:false},{name:'mobile',width:390,height:844,cpu:4,touch:true},{name:'small-mobile',width:360,height:800,cpu:6,touch:true}]){
  for(const path of ['/','/en/']){
   const context=await browser.newContext({viewport:{width:profile.width,height:profile.height},isMobile:profile.touch,hasTouch:profile.touch,deviceScaleFactor:profile.touch?2:1,serviceWorkers:'block',reducedMotion:'no-preference'});
   let releaseIndex;const indexGate=new Promise(r=>releaseIndex=r);
   try{
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    let requests=0,responses=0;
    await page.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.hostname==='raw.githubusercontent.com'&&u.pathname.endsWith('/blog-index.json')){
      requests++;await indexGate;responses++;
      return route.fulfill({json:index,headers:{'access-control-allow-origin':'*'}});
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
    const cdp=await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    if(profile.cpu>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:profile.cpu});
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    const archive=path==='/'?'#blog':'#library';
    const gridOf=s=>page.locator(s+' .sss-native-loop').first();
    const dotsOf=s=>page.locator(s+' .sss-unified-dots').first();
    const active=s=>dotsOf(s).locator('button').evaluateAll(ns=>ns.findIndex(n=>n.getAttribute('aria-current')==='true'));
    const waitReady=async s=>{
     await gridOf(s).locator('.sss-card-focused').first().waitFor();
     assert.ok(await dotsOf(s).locator('button').count()>=2,s+' needs real cards');
    };
    const show=async s=>{
     await waitReady(s);
     await gridOf(s).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
     await page.mouse.move(1,1);
    };
    const pause=async s=>{
     // Hover stops auto-advance while an already-running transition finishes.
     // Retry the current dot atomically; a stale dot may otherwise select a card.
     if(!profile.touch)await gridOf(s).hover();
     for(let i=0;i<12;i++){
      const paused=await dotsOf(s).evaluate(d=>{
       if(d.dataset.paused==='true')return true;
       d.querySelector('button[aria-current="true"]')?.click();
       return d.dataset.paused==='true';
      });
      if(paused){await page.mouse.move(1,1);return;}
      await delay(400);
     }
     throw Error('Unable to pause carousel '+s);
    };
    const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
    const state=async s=>gridOf(s).evaluate(g=>{
     const a=Array.from(g.querySelectorAll('[data-loop-index]:not([data-loop-copy])'));
     const focused=g.querySelector('.sss-card-focused:not([data-loop-copy])');
     return {scrollLeft:g.scrollLeft,originals:a.length,copies:g.querySelectorAll('[data-loop-copy]').length,focus:g.querySelectorAll('.sss-card-focused').length,focusedIndex:focused?.dataset.loopIndex??null,
      images:a.map(c=>{const im=c.querySelector('img');return im?{src:im.getAttribute('src'),width:im.naturalWidth,height:im.naturalHeight,complete:im.complete}:null})};
    });
    const stable=async s=>{
     let previous=null,unchanged=0;
     for(let i=0;i<45;i++){
      const value=await gridOf(s).evaluate(g=>[Math.round(g.scrollLeft*10)/10,g.querySelector('.sss-card-focused')?.dataset.loopIndex,g.querySelectorAll('[data-loop-index]').length]);
      const key=JSON.stringify(value);
      unchanged=key===previous?unchanged+1:0;previous=key;
      if(unchanged>=5)return true;
      await delay(100);
     }
     return false;
    };
    const begin=async s=>page.evaluate(s=>{
     const g=document.querySelector(s+' .sss-native-loop'),t={frames:[],longTasks:[],mutations:[],start:performance.now(),last:null,frame:0};
     const loop=now=>{if(t.last!==null)t.frames.push(now-t.last);t.last=now;t.frame=requestAnimationFrame(loop);};
     t.frame=requestAnimationFrame(loop);
     const mo=new MutationObserver(records=>{
      let added=0,removed=0;for(const r of records){added+=r.addedNodes.length;removed+=r.removedNodes.length;}
      t.mutations.push({ms:performance.now()-t.start,added,removed,cardCount:g.querySelectorAll('[data-loop-index]').length});
     });mo.observe(g,{childList:true,subtree:true});
     let po;try{po=new PerformanceObserver(list=>{for(const e of list.getEntries())t.longTasks.push({ms:e.startTime-t.start,duration:e.duration});});po.observe({type:'longtask',buffered:false});}catch{}
     window.__threeCardTrace={t,mo,po};
    },s);
    const end=async()=>page.evaluate(()=>{
     const {t,mo,po}=window.__threeCardTrace;cancelAnimationFrame(t.frame);mo.disconnect();po?.disconnect();
     return {frames:t.frames,longTasks:t.longTasks,mutations:t.mutations,elapsedMs:performance.now()-t.start};
    });
    const gesture=async(s,dir,onMid)=>{
     const rect=await gridOf(s).boundingBox();if(!rect)throw Error('missing grid rect');
     const y=Math.round(Math.max(100,Math.min(profile.height-65,rect.y+rect.height*.45)));
     const from=Math.round(rect.x+rect.width*(dir>0?.80:.20)),to=Math.round(rect.x+rect.width*(dir>0?.20:.80));
     const before=(await state(s)).scrollLeft;
     const hit=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return {tag:el?.tagName,cls:typeof el?.className==='string'?el.className:'',inTrack:!!el?.closest('.sss-native-loop')};},{x:from,y});
     if(profile.touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from,y}]});
     else{await page.mouse.move(from,y);await page.mouse.down();}
     try{
      for(let k=1;k<=12;k++){
       const x=Math.round(from+(to-from)*k/12);
       if(profile.touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
       else await page.mouse.move(x,y);
       if(k===4&&onMid)onMid();
       await delay(22);
      }
      const held=(await state(s)).scrollLeft;
      const heldMutations=await page.evaluate(()=>window.__threeCardTrace?.t.mutations.length??0);
      return {movedWhileHeld:Math.abs(held-before),before,held,hit,heldMutations};
     }finally{
      if(profile.touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.mouse.up();
      await page.mouse.move(1,1);
     }
    };
    const measure=async(s,phase,action)=>{
     const before=await state(s),from=await active(s),m0=await metrics();
     await begin(s);
     const interaction=await action();
     const settled=await stable(s),trace=await end(),m1=await metrics(),after=await state(s),to=await active(s);
     const row={profile:profile.name,path,section:s,phase,cpu:profile.cpu,from,to,settled,interaction,before,after,indexRequests:requests,indexResponses:responses,
      frames:trace.frames.length,slowFrameRatio:trace.frames.length?trace.frames.filter(v=>v>33.4).length/trace.frames.length:null,p95Ms:p95(trace.frames),maxMs:Math.max(0,...trace.frames),over33Ms:trace.frames.filter(v=>v>33.4).length,over50Ms:trace.frames.filter(v=>v>50).length,
      longTasks:trace.longTasks,mutations:trace.mutations,elapsedMs:trace.elapsedMs,layoutCount:(m1.LayoutCount??0)-(m0.LayoutCount??0),styleRecalcCount:(m1.RecalcStyleCount??0)-(m0.RecalcStyleCount??0),taskDurationMs:1000*((m1.TaskDuration??0)-(m0.TaskDuration??0))};
     results.push(row);
     console.log('THREE_CARD_AUDIT '+JSON.stringify({profile:row.profile,path,section:s,phase,from,to,settled,interaction,indexRequests:requests,indexResponses:responses,frames:row.frames,slowFrameRatio:row.slowFrameRatio,p95Ms:row.p95Ms,maxMs:row.maxMs,over33Ms:row.over33Ms,over50Ms:row.over50Ms,longTasks:row.longTasks.length,mutations:row.mutations.length,layoutCount:row.layoutCount,styleRecalcCount:row.styleRecalcCount,taskDurationMs:row.taskDurationMs,originals:after.originals,copies:after.copies,images:after.images}));
     return row;
    };
    // Force the real canonical response to arrive during the first Korean archive gesture.
    // This is a controlled race reproduction, not a claim about actual network timing.
    await show(archive);await pause(archive);
    const first=await measure(archive,'first-gesture-with-index-response',()=>gesture(archive,1,releaseIndex));
    if(first.interaction.heldMutations!==0)failures.push({profile:profile.name,path,section:archive,phase:first.phase,reason:'card rebuild during held gesture'});
    releaseIndex();
    if(path==='/')await page.waitForFunction(()=>document.querySelector('#post-list')?.getAttribute('aria-busy')==='false');
    await delay(2100);await stable(archive);
    for(const s of [archive,'#domains','#projects']){
     await show(s);await pause(s);await stable(s);
     const structure=await gridOf(s).evaluate(g=>{
      const props=['transform','opacity','filter','backdropFilter','boxShadow','transitionProperty','willChange','contain','contentVisibility','scrollSnapType','scrollBehavior'];
      const styles=e=>Object.fromEntries(props.map(p=>[p,getComputedStyle(e)[p]]));
      const cards=[...g.querySelectorAll('[data-loop-index]')];
      return {track:styles(g),nodes:g.querySelectorAll('*').length,cards:cards.length,originals:cards.filter(c=>!c.hasAttribute('data-loop-copy')).map(c=>({nodes:c.querySelectorAll('*').length,style:styles(c),visual: c.querySelector('.sss-design-visual')?styles(c.querySelector('.sss-design-visual')):null,images:[...c.querySelectorAll('img')].map(im=>({src:im.currentSrc,width:im.naturalWidth,height:im.naturalHeight,loading:im.loading}))}))};
     });
     pipeline.push({profile:profile.name,path,section:s,structure});
     console.log('THREE_CARD_STRUCTURE '+JSON.stringify(pipeline.at(-1)));
     const n=await dotsOf(s).locator('button').count();
     for(const dir of [1,-1]){
      const row=await measure(s,dir>0?'next-button':'previous-button',async()=>{
       const buttons=page.locator(s+' .sss-unified-footer .sss-card-controls > button');
       await (dir>0?buttons.last():buttons.first()).click();
       return {dir};
      });
      if(!row.settled||row.to!==(row.from+dir+n)%n||row.after.focus!==1)failures.push({profile:profile.name,path,section:s,phase:row.phase,reason:'button state'});
     }
     // Exercise both loop boundaries with real pointer/touch clicks.
     for(const [start,dir] of [[0,-1],[n-1,1]]){
      await dotsOf(s).locator('button').nth(start).evaluate((b,i)=>{if(b.getAttribute('aria-current')!=='true')b.click();},start);
      await page.waitForFunction(({s,start})=>Array.from(document.querySelectorAll(s+' .sss-unified-dots button')).findIndex(b=>b.getAttribute('aria-current')==='true')===start,{s,start});
      await stable(s);
      const row=await measure(s,dir>0?'wrap-next-button':'wrap-previous-button',async()=>{
       const buttons=page.locator(s+' .sss-unified-footer .sss-card-controls > button');
       await (dir>0?buttons.last():buttons.first()).click();return {dir,start};
      });
      if(!row.settled||row.to!==(start+dir+n)%n||row.after.focus!==1)failures.push({profile:profile.name,path,section:s,phase:row.phase,reason:'wrap state'});
     }
     const rapid=await measure(s,'rapid-next-button',async()=>{
      const next=page.locator(s+' .sss-unified-footer .sss-card-controls > button').last();
      // Same task burst reproduces an impatient repeated click, separately from pointer clicks.
      await next.evaluate(b=>{b.click();b.click();b.click();});return {clicks:3};
     });
     if(!rapid.settled||rapid.to!==(rapid.from+3)%n||rapid.after.focus!==1)failures.push({profile:profile.name,path,section:s,phase:rapid.phase,reason:'rapid button state'});
     for(const pattern of [Array(30).fill(1),Array.from({length:30},(_,i)=>i%2?-1:1)]){
      const row=await measure(s,pattern[1]===1?'stress-30-next':'stress-30-alternating',async()=>{
       const buttons=page.locator(s+' .sss-unified-footer .sss-card-controls > button');
       for(const dir of pattern){await (dir>0?buttons.last():buttons.first()).evaluate(b=>b.click());await delay(35);}
       return {clicks:pattern.length,net:pattern.reduce((a,b)=>a+b,0)};
      });
      if(!row.settled||row.to!==((row.from+row.interaction.net)%n+n)%n||row.after.focus!==1||row.after.originals!==row.before.originals||row.after.copies!==row.before.copies)failures.push({profile:profile.name,path,section:s,phase:row.phase,reason:'stress state'});
     }
     await show(s);
     for(const dir of [1,-1]){
      const row=await measure(s,dir>0?'warm-gesture-left':'warm-gesture-right',()=>gesture(s,dir));
      if(!row.settled||row.interaction.movedWhileHeld<=20||row.after.focus!==1||row.after.originals!==row.before.originals||row.after.copies!==row.before.copies)failures.push({profile:profile.name,path,section:s,phase:row.phase,reason:'gesture state',interaction:row.interaction});
     }
    }
    if(errors.length)failures.push({profile:profile.name,path,errors});
   }finally{releaseIndex();await context.close();}
  }
 }
}finally{
 await mkdir('home-three-card-reports',{recursive:true});
 await writeFile('home-three-card-reports/audit.json',JSON.stringify({results,failures,pipeline},null,2));
 await browser.close();
}
console.log('THREE_CARD_FAILURES '+JSON.stringify(failures));
assert.deepEqual(failures,[],'three-card regression failures');
