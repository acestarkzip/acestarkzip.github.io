// Production network lab: no account credentials and no telemetry/API mutations.
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import {writeFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='https://www.sssrobotics.com';
const targets=[
  {name:'research-mobile',path:'/archive/robot-learning-gait-policies/',mode:'mobile'},
  {name:'image-mobile',path:'/archive/llm-02-design-image-processing-guide/',mode:'mobile'},
  {name:'english-mobile',path:'/en/archive/openusd-01-physical-ai-omniverse/',mode:'mobile'},
  {name:'research-desktop',path:'/archive/robot-learning-gait-policies/',mode:'desktop'}
];
const blocked=['*sssrobotics-counter.acestark-zip.workers.dev*','*/api/*','*cloudflareinsights.com*','*static.cloudflareinsights.com*','*google-analytics.com*','*googletagmanager.com*'];
await mkdir('archive-live-reports',{recursive:true});
for(const target of targets){
  const chrome=await chromeLauncher.launch({chromePath:chromium.executablePath(),chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage']});
  try{
    const options={port:chrome.port,output:'json',logLevel:'error',onlyCategories:['performance'],blockedUrlPatterns:blocked};
    const config=target.mode==='desktop'?{extends:'lighthouse:default',settings:{formFactor:'desktop',screenEmulation:{mobile:false,width:1350,height:940,deviceScaleFactor:1,disabled:false},throttling:{rttMs:40,throughputKbps:10240,cpuSlowdownMultiplier:1}}}:undefined;
    const result=await lighthouse(origin+target.path,options,config);
    const r=result.lhr;
    if(r.runtimeError)throw Error(r.runtimeError.message);
    const a=r.audits;
    const data={name:target.name,url:r.finalDisplayedUrl,score:Math.round(r.categories.performance.score*100),lcpMs:a['largest-contentful-paint'].numericValue,cls:a['cumulative-layout-shift'].numericValue,tbtMs:a['total-blocking-time'].numericValue,transferBytes:a['total-byte-weight'].numericValue};
    await writeFile('archive-live-reports/'+target.name+'.json',JSON.stringify(r));
    console.log('LIVE_LAB '+JSON.stringify(data));
    for(const key of ['layout-shift-elements','layout-shifts','cls-culprits','largest-contentful-paint-element'])if(a[key]?.details)console.log('LIVE_LAYOUT_AUDIT '+JSON.stringify({name:target.name,key,details:a[key].details}));
  }finally{await chrome.kill();}
}

/* v1.1 diagnosis only. Both variants use the same intercepted public CSS;
   candidate changes live only in the isolated browser, never on the origin. */
const mobilePreflight = `
@media(max-width:680px){
html:not(.sss-shared-header) body.post-page .site-header .header-inner.shell{box-sizing:border-box;width:calc(100% - 40px);max-width:1160px;margin-inline:auto;align-items:center}
html:not(.sss-shared-header) body.post-page .site-header .header-brand{display:flex;gap:8px;flex:0 1 auto;min-width:0}
html:not(.sss-shared-header) body.post-page .site-header .header-brand .brand-name{font-size:19px;line-height:1.15;font-weight:780;white-space:nowrap}
html:not(.sss-shared-header) body.post-page .site-header .header-brand .brand-tagline{font-size:10px;line-height:1.4;white-space:normal;max-width:none}
}`;
const diagnostic = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const comparisons=[];
try {
  const cases=[
    {target:targets[0],width:390,repeats:3},
    {target:targets[0],width:360,repeats:1},
    {target:targets[1],width:390,repeats:1},
    {target:targets[2],width:390,repeats:1}
  ];
  for(const {target,width,repeats} of cases){
    for(let sample=0;sample<repeats;sample++){
      // Alternate ordering to reduce systematic network-order bias.
      for(const variant of (sample%2?['candidate','baseline']:['baseline','candidate'])){
        const context=await diagnostic.newContext({viewport:{width,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
        try {
          await context.addInitScript(()=>{
            const nodeLabel=n=>n instanceof Element? n.tagName.toLowerCase()+(n.id?'#'+n.id:'')+[...n.classList].slice(0,5).map(c=>'.'+c).join(''):null;
            const rect=r=>r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;
            const state={shifts:[],headers:[],errors:[]};
            window.__archiveLayoutDiagnostic=state;
            try{
              new PerformanceObserver(list=>{
                for(const e of list.getEntries())if(!e.hadRecentInput){
                  state.shifts.push({time:e.startTime,value:e.value,sources:(e.sources||[]).map(s=>({node:nodeLabel(s.node),before:rect(s.previousRect),after:rect(s.currentRect)}))});
                }
              }).observe({type:'layout-shift',buffered:true});
            }catch(e){state.errors.push(String(e));}
            document.addEventListener('DOMContentLoaded',()=>{
              const header=document.querySelector('.site-header');
              if(header)new ResizeObserver(()=>{
                const r=header.getBoundingClientRect();
                state.headers.push({time:performance.now(),height:r.height,shared:document.documentElement.classList.contains('sss-shared-header')});
              }).observe(header);
            },{once:true});
          });
          let cssResponses=0;
          await context.route('**/*',async route=>{
            const request=route.request(),u=new URL(request.url());
            if(!['GET','HEAD'].includes(request.method())||/\/api\//.test(u.pathname)||/workers\.dev$|cloudflareinsights\.com$|google-analytics\.com$|googletagmanager\.com$/.test(u.hostname))return route.abort();
            if(u.origin===origin && u.pathname==='/css/archive-reading.css'){
              const response=await route.fetch({timeout:25000});
              if(!response.ok())throw Error('Archive CSS HTTP '+response.status());
              const body=await response.text();
              const headers={...response.headers()};
              delete headers['content-length'];delete headers['content-encoding'];delete headers['etag'];
              cssResponses++;
              return route.fulfill({response,headers,body:body+(variant==='candidate'?mobilePreflight:'')});
            }
            return route.continue();
          });
          const page=await context.newPage();
          const response=await page.goto(origin+target.path,{waitUntil:'load',timeout:45000});
          if(!response?.ok())throw Error('Public article HTTP '+response?.status());
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(2000);
          const data=await page.evaluate(()=>{
            const s=window.__archiveLayoutDiagnostic;
            let max=0,total=0,start=-Infinity,last=-Infinity;
            for(const e of [...s.shifts].sort((a,b)=>a.time-b.time)){
              if(e.time-last>=1000||e.time-start>=5000){total=0;start=e.time;}
              total+=e.value;last=e.time;max=Math.max(max,total);
            }
            const bounds=sel=>{const el=document.querySelector(sel);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
            return {...s,cls:max,shared:document.documentElement.classList.contains('sss-shared-header'),bounds:{header:bounds('.site-header'),title:bounds('.article-title'),body:bounds('.markdown-body')}};
          });
          if(cssResponses!==1||!data.shared||data.errors.length)throw Error('Diagnostic setup invalid: '+JSON.stringify({cssResponses,shared:data.shared,errors:data.errors}));
          const record={target:target.name,width,sample,variant,...data};
          comparisons.push(record);
          console.log('CLS_DIAGNOSTIC '+JSON.stringify(record));
          await writeFile('archive-live-reports/mobile-cls-diagnostic.json',JSON.stringify(comparisons,null,2));
        }finally{await context.close();}
      }
    }
  }
}finally{await diagnostic.close();}
const median=xs=>{const a=[...xs].sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
for(const name of [...new Set(comparisons.map(x=>x.target+':'+x.width))]){
  const rows=comparisons.filter(x=>x.target+':'+x.width===name);
  const baseline=rows.filter(x=>x.variant==='baseline'),candidate=rows.filter(x=>x.variant==='candidate');
  console.log('CLS_COMPARISON '+JSON.stringify({name,baseline:median(baseline.map(x=>x.cls)),candidate:median(candidate.map(x=>x.cls)),settledBoundsEqual:baseline.every((b,i)=>JSON.stringify(b.bounds)===JSON.stringify(candidate[i].bounds))}));
}
