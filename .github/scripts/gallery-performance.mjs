// Reproducible isolated comparison: old main vs v2.0 vs current. No production traffic.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const photo=readFileSync(process.env.PHOTO||'/tmp/gallery-fixture/photo.png');
const variants=[{name:'main',origin:'http://127.0.0.1:8766'},{name:'v2.0',origin:'http://127.0.0.1:8767'},{name:'v2.2',origin:'http://127.0.0.1:8768'}];
const albums=Array.from({length:24},(_,i)=>({id:'bench-'+i,title:{ko:'로봇 연구 '+i,en:'Robotics research '+i},description:{ko:'시뮬레이션 실험 기록 '+i,en:'Simulation experiment '+i},category:['simulation','robotics','research','events'][i%4],date:'2026-12-'+String(24-i).padStart(2,'0'),media:[0,1,2].map(j=>({type:'photo',src:'/api/gallery/media/'+i+'-'+j,alt:{ko:'연구 사진',en:'Research photo'}}))}));
const median=a=>{const x=[...a].sort((a,b)=>a-b);return +((x[(x.length-1)>>1]+x[x.length>>1])/2).toFixed(3)};
const browser=await chromium.launch();
const metrics={};
try{
 for(const width of [390,1440]){
  for(let i=0;i<8;i++){
   // Rotate ordering, so each version runs throughout the same workload window.
   for(let k=0;k<variants.length;k++){
    const v=variants[(i+k)%variants.length];
    const context=await browser.newContext({viewport:{width,height:860},serviceWorkers:'block',reducedMotion:'reduce'});
    try{
     await context.addInitScript(()=>{window.benchCLS=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.benchCLS+=e.value}).observe({type:'layout-shift',buffered:true})});
     await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==v.origin)return route.abort();if(u.pathname==='/api/gallery/albums')return route.fulfill({json:albums});if(u.pathname.startsWith('/api/gallery/media/'))return route.fulfill({contentType:'image/png',body:photo});if(u.pathname.startsWith('/api/'))return route.fulfill({status:401,json:{}});return route.continue()});
     const page=await context.newPage(),cdp=await context.newCDPSession(page);
     await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
     await page.goto(v.origin+'/gallery/',{waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>document.querySelectorAll('.gallery-card').length===24);
     const out=await page.evaluate(async()=>{
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await frame();const ready=performance.now();await new Promise(r=>setTimeout(r,300));const cls=window.benchCLS;
      let t=performance.now();
      for(let j=0;j<20;j++){document.querySelector('[data-category="'+(j%2?'all':'simulation')+'"]').click();await frame()}
      const filters=performance.now()-t;
      t=performance.now();document.querySelector('.gallery-card').click();await frame();
      const dialog=document.querySelector('#gallery-dialog');
      if(!dialog.open)throw Error('viewer not open');
      const open=performance.now()-t;
      t=performance.now();document.querySelector('#gallery-next').click();await frame();
      if(document.querySelector('#gallery-position').textContent.trim()!=='2 / 3')throw Error('next item failed');
      const next=performance.now()-t;
      return{cls,ready,filters,open,next}
     });
     assert.ok(Object.values(out).every(Number.isFinite));
     (metrics[width+':'+v.name]??=[]).push(out);
    }finally{await context.close()}
   }
  }
 }
 for(const [key,rows] of Object.entries(metrics))console.log('GALLERY_PERF '+key+' '+JSON.stringify(Object.fromEntries(Object.keys(rows[0]).map(k=>[k,median(rows.map(r=>r[k]))]))));
 console.log('GALLERY_PERF_RAW '+JSON.stringify(metrics));
}finally{await browser.close()}
