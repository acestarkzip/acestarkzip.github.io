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

/* Font timing candidate: same Pretendard version, earlier stylesheet discovery on
   Korean research notes only. Candidate is intercepted HTML, never origin writes. */
const fontUrl="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
const earlyFont=html=>{
  if(!/<html lang="ko"/.test(html)||!/<body[^>]*class="[^"]*research-note/.test(html))return html;
  const delayed='addStylesheet("'+fontUrl+'");';
  if(html.includes('<link rel="stylesheet" href="'+fontUrl+'">')&&!html.includes(delayed))return html; // Already deployed: comparison is a no-op.
  if(html.split(delayed).length!==2||html.split('</head>').length!==2)throw Error('Unexpected research font loader');
  return html.replace(delayed,'').replace('</head>','<link rel="stylesheet" href="'+fontUrl+'">\n</head>');
};
const diagnostic = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const comparisons=[];
try {
  const cases=[
    {target:targets[0],width:412,repeats:3},
    {target:targets[0],width:390,repeats:3},
    {target:targets[0],width:360,repeats:1},
    {target:targets[0],width:412,repeats:3,slow:true},
    {target:{name:'research-day9',path:'/archive/physical-ai-isaac-lab-environments/'},width:412,repeats:1,slow:true},
    {target:{name:'research-day1',path:'/archive/autonomous-robotics-foundations/'},width:412,repeats:1,slow:true},
    {target:targets[1],width:390,repeats:1},
    {target:targets[2],width:390,repeats:1}
  ];
  for(const {target,width,repeats,slow=false} of cases){
    for(let sample=0;sample<repeats;sample++){
      // Alternate ordering to reduce systematic network-order bias.
      for(const variant of (sample%2?['optional-delayed','optional-early','baseline']:['baseline','optional-early','optional-delayed'])){
        const context=await diagnostic.newContext({viewport:{width,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
        try {
          await context.addInitScript(()=>{
            const nodeLabel=n=>n instanceof Element? n.tagName.toLowerCase()+(n.id?'#'+n.id:'')+[...n.classList].slice(0,5).map(c=>'.'+c).join(''):null;
            const rect=r=>r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;
            const state={shifts:[],headers:[],fonts:[],lcp:[],errors:[]};
            document.fonts.addEventListener('loadingdone',e=>state.fonts.push({time:performance.now(),faces:[...e.fontfaces].map(f=>f.family)}));
            try{new PerformanceObserver(list=>{for(const e of list.getEntries())state.lcp.push({time:e.startTime,node:nodeLabel(e.element)});}).observe({type:'largest-contentful-paint',buffered:true});}catch(e){state.errors.push(String(e));}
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
          let htmlResponses=0, fontCssResponses=0, fontDisplayReplacements=0;
          const fontRequests=[];
          let fontResponsePromise;
          await context.route('**/*',async route=>{
            const request=route.request(),u=new URL(request.url());
            if(!['GET','HEAD'].includes(request.method())||/\/api\//.test(u.pathname)||/workers\.dev$|cloudflareinsights\.com$|google-analytics\.com$|googletagmanager\.com$/.test(u.hostname))return route.abort();
            if(request.url()===fontUrl && target.name.startsWith('research')){
              // Preload and stylesheet can both request the URL when routing disables browser cache.
              fontRequests.push({type:request.resourceType(),url:request.url()});
              fontResponsePromise??=route.fetch({timeout:25000});
              const response=await fontResponsePromise;
              if(!response.ok())throw Error('Font CSS HTTP '+response.status());
              const original=await response.text();
              const patched=original.replace(/font-display\s*:\s*(?:swap|fallback|block|auto|optional)\s*(?=[;}])/gi,()=>{fontDisplayReplacements++;return 'font-display:optional';});
              if(!fontDisplayReplacements)throw Error('Font display descriptor missing');
              fontCssResponses++;
              const headers={...response.headers()};
              delete headers['content-length'];delete headers['content-encoding'];delete headers['etag'];
              return route.fulfill({response,headers,body:variant.startsWith('optional-')?patched:original});
            }
            if(u.origin===origin && u.pathname===target.path && request.isNavigationRequest()){
              const response=await route.fetch({timeout:25000});
              if(!response.ok())throw Error('Archive HTML HTTP '+response.status());
              const body=await response.text();
              const headers={...response.headers()};
              delete headers['content-length'];delete headers['content-encoding'];delete headers['etag'];
              htmlResponses++;
              return route.fulfill({response,headers,body:variant==='optional-early'?earlyFont(body):body});
            }
            return route.continue();
          });
          const page=await context.newPage();
          if(slow){const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});}
          const response=await page.goto(origin+target.path,{waitUntil:'load',timeout:45000});
          if(!response?.ok())throw Error('Public article HTTP '+response?.status());
          await page.evaluate(()=>document.fonts.ready);
          if(target.name.startsWith('research')){
            await page.waitForFunction(url=>Array.from(document.querySelectorAll('link[rel=stylesheet]')).some(l=>l.href===url&&l.sheet),fontUrl,{timeout:30000});
          }
          await page.waitForTimeout(slow?4500:2000);
          await page.evaluate(()=>document.fonts.ready);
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
          if(htmlResponses!==1||!data.shared||data.errors.length)throw Error('Diagnostic setup invalid: '+JSON.stringify({htmlResponses,shared:data.shared,errors:data.errors}));
          const cdp=await context.newCDPSession(page);
          await cdp.send('DOM.enable');await cdp.send('CSS.enable');
          const {root}=await cdp.send('DOM.getDocument');
          const title=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.article-title'});
          const fontsUsed=title.nodeId?(await cdp.send('CSS.getPlatformFontsForNode',{nodeId:title.nodeId})).fonts:[];
          if(target.name.startsWith('research')&&(fontCssResponses<1||fontDisplayReplacements<1))throw Error('Font comparison did not intercept CSS: '+JSON.stringify({fontCssResponses,fontDisplayReplacements,fontRequests}));
          const record={target:target.name,width,slow,sample,variant,fontCssResponses,fontDisplayReplacements,fontRequests,fontsUsed,...data};
          comparisons.push(record);
          console.log('CLS_DIAGNOSTIC '+JSON.stringify(record));
          await writeFile('archive-live-reports/mobile-cls-diagnostic.json',JSON.stringify(comparisons,null,2));
        }finally{await context.close();}
      }
    }
  }
}finally{await diagnostic.close();}
const median=xs=>{const a=[...xs].sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
for(const name of [...new Set(comparisons.map(x=>x.target+':'+x.width+(x.slow?':slow':'')))]){
  const rows=comparisons.filter(x=>x.target+':'+x.width+(x.slow?':slow':'')===name);
  const baseline=rows.filter(x=>x.variant==='baseline');
  for(const variant of ['optional-early','optional-delayed']){
    const candidate=rows.filter(x=>x.variant===variant);
    console.log('CLS_COMPARISON '+JSON.stringify({name,variant,baseline:median(baseline.map(x=>x.cls)),candidate:median(candidate.map(x=>x.cls)),baselineLcp:median(baseline.map(x=>x.lcp.at(-1)?.time??0)),candidateLcp:median(candidate.map(x=>x.lcp.at(-1)?.time??0)),candidateTitleFonts:candidate.map(x=>x.fontsUsed),baselineTitleFonts:baseline.map(x=>x.fontsUsed),settledBoundsEqual:baseline.every((b,i)=>JSON.stringify(b.bounds)===JSON.stringify(candidate[i].bounds))}));
  }
}
