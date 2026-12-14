// Production network lab: no account credentials and no telemetry/API mutations.
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import {writeFile,mkdir,readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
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

/* Critical font experiment: a small, exact glyph subset of the same pinned
   variable font, restricted to the post header. Temporary lab artifacts only;
   no production file or third-party font binary is committed or distributed. */
const fontUrl="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
const fullFontUrl="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2/PretendardVariable.woff2";
const temp=await mkdtemp(join(tmpdir(),'archive-critical-font-'));
const python=join(temp,'venv','bin','python');
const subsetScript=String.raw`
import sys, re, json
from html import unescape
from fontTools.ttLib import TTFont
from fontTools import subset
src, html_path, out, variant = sys.argv[1:]
html = open(html_path, encoding="utf-8").read()
header = re.search(r'<header class="post-header shell">([\s\S]*?)</header>', html)
if not header: raise RuntimeError("Missing research post header")
text = unescape(re.sub(r'<[^>]*>', '', header.group(1)))
# Isolate ASCII coverage from name-table pruning; preserve the original outline hinting.
if variant in ('reference','ascii-trim'):
    text += ''.join(chr(i) for i in range(32,127))
original = TTFont(src)
cmap = original.getBestCmap()
wanted = {ord(ch) for ch in text if not ch.isspace()} | {32}
covered = wanted & set(cmap)
missing = sorted(wanted - set(cmap))
options = subset.Options()
options.layout_features = ['*']
options.name_IDs = ['*'] if variant in ('reference','exact-full') else [0,1,2,3,4,5,6,13,14,16,17,21,22,25]
options.name_languages = ['*']
options.hinting = True
font = original
axis = [(a.axisTag, a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes]
units = font['head'].unitsPerEm
sub = subset.Subsetter(options=options)
sub.populate(unicodes=covered)
sub.subset(font)
# Use a separate family name for this modified, transient experimental font.
for record in font['name'].names:
    if record.nameID in (1, 3, 4, 6, 16, 21, 25):
        replacement = "ArchiveCriticalLab" if record.nameID in (6,25) else "Archive Critical Lab"
        record.string = replacement.encode(record.getEncoding(), errors='replace')
font.flavor = 'woff2'
font.save(out)
check = TTFont(out)
assert set(check.getBestCmap()) == covered
assert [(a.axisTag,a.minValue,a.defaultValue,a.maxValue) for a in check['fvar'].axes] == axis
assert check['head'].unitsPerEm == units
print(json.dumps({"codepoints":sorted(covered),"missing":missing,"axes":axis}))
`;
const sha=b=>createHash('sha256').update(b).digest('hex');
const headerOf=html=>html.match(/<header class="post-header shell">[\s\S]*?<\/header>/)?.[0];
const subsets=new Map();
try {
  execFileSync('python3',['-m','venv',join(temp,'venv')],{stdio:'inherit',timeout:90000});
  execFileSync(python,['-m','pip','install','--disable-pip-version-check','fonttools[woff]==4.55.3'],{stdio:'inherit',timeout:120000});
  const source=await fetch(fullFontUrl,{signal:AbortSignal.timeout(45000)});
  if(!source.ok)throw Error('Pinned font HTTP '+source.status);
  const bytes=Buffer.from(await source.arrayBuffer());
  if(bytes.subarray(0,4).toString()!=='wOF2'||sha(bytes)!=='9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4')throw Error('Pinned source font SHA256 mismatch');
  const sourcePath=join(temp,'source.woff2');
  await writeFile(sourcePath,bytes);
  console.log('CRITICAL_FONT_SOURCE '+JSON.stringify({url:fullFontUrl,sha256:sha(bytes),bytes:bytes.length}));
  for(const route of [targets[0].path,'/archive/physical-ai-isaac-lab-environments/','/archive/autonomous-robotics-foundations/']){
    const file=route.slice(1)+'index.html';
    const html=await readFile(file,'utf8');
    const header=headerOf(html);
    if(!header)throw Error('No post header '+file);
    for(const variant of ['reference','ascii-trim','exact-full','exact-trim']){
    const output=join(temp,'subset.woff2');
    const meta=JSON.parse(execFileSync(python,['-c',subsetScript,sourcePath,file,output,variant],{encoding:'utf8',timeout:90000}));
    if(meta.missing.length)throw Error('Critical glyph coverage missing '+file);
    const subsetBytes=await readFile(output);
    if(subsetBytes.length>100000)throw Error('Critical subset exceeds 100KB '+file);
    const range=meta.codepoints.map(cp=>'U+'+cp.toString(16)).join(',');
    const css='@font-face{font-family:"Archive Critical Lab";src:url(data:font/woff2;base64,'+subsetBytes.toString('base64')+') format("woff2");font-weight:45 920;font-style:normal;font-display:swap;unicode-range:'+range+'}'+
      'body.post-page.research-note .post-header{--sans:"Archive Critical Lab","Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-family:var(--sans)}';
    subsets.set(route+':'+variant,{header,css,bytes:subsetBytes.length,meta});
    console.log('CRITICAL_SUBSET '+JSON.stringify({route,variant,bytes:subsetBytes.length,glyphs:meta.codepoints.length,missing:meta.missing,axes:meta.axes}));
    }
  }
}finally{await rm(temp,{recursive:true,force:true});}
const criticalHTML=(html,path,variant)=>{
  const item=subsets.get(path+':'+variant);
  if(!item)return html;
  if(headerOf(html)!==item.header)throw Error('Live post header differs from audited source '+path);
  if(html.split('</head>').length!==2)throw Error('Unexpected HTML head');
  return html.replace('</head>','<style id="archive-critical-lab">'+item.css+'</style>\n</head>');
};
const diagnostic = await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const comparisons=[];
const screenshots=new Map(),pixelDiffs=new Map();
const keyOf=x=>x.target+':'+x.width+':dpr'+x.dpr+(x.desktop?':desktop':'')+(x.slow?':slow':'')+':'+x.sample;
const pixelDiff=async(page,a,b)=>page.evaluate(async({a,b})=>{
  const decode=async s=>{const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);return {width:bitmap.width,height:bitmap.height,pixels:ctx.getImageData(0,0,bitmap.width,bitmap.height).data};};
  const [x,y]=await Promise.all([decode(a),decode(b)]);
  if(x.width!==y.width||x.height!==y.height)return {sizeEqual:false,baseline:[x.width,x.height],candidate:[y.width,y.height]};
  let count=0,maxDelta=0,minX=x.width,minY=x.height,maxX=-1,maxY=-1;
  for(let i=0;i<x.pixels.length;i+=4){let d=0;for(let c=0;c<4;c++)d=Math.max(d,Math.abs(x.pixels[i+c]-y.pixels[i+c]));if(!d)continue;count++;maxDelta=Math.max(maxDelta,d);const px=(i/4)%x.width,py=Math.floor(i/4/x.width);minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);}
  return {sizeEqual:true,width:x.width,height:x.height,changedPixels:count,fraction:count/(x.width*x.height),maxChannelDelta:maxDelta,bounds:count?{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1}:null};
},{a,b});
try {
  const cases=[
    {target:targets[0],width:412,repeats:2},
    {target:targets[0],width:390,repeats:1},
    {target:targets[0],width:1080,repeats:1,dpr:1,desktop:true},
    {target:targets[0],width:412,repeats:2,slow:true},
    {target:{name:'research-day9',path:'/archive/physical-ai-isaac-lab-environments/'},width:412,repeats:1,slow:true},
    {target:{name:'research-day1',path:'/archive/autonomous-robotics-foundations/'},width:412,repeats:1,slow:true}
  ];
  for(const {target,width,repeats,slow=false,dpr=2,desktop=false} of cases){
    for(let sample=0;sample<repeats;sample++){
      // Alternate ordering to reduce systematic network-order bias.
      for(const variant of (sample%2?['exact-trim','exact-full','ascii-trim','reference','baseline']:['baseline','reference','ascii-trim','exact-full','exact-trim'])){
        const context=await diagnostic.newContext({viewport:{width,height:desktop?1920:844},deviceScaleFactor:dpr,isMobile:!desktop,hasTouch:!desktop,serviceWorkers:'block'});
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
          let htmlResponses=0, extraGzipBytes=0;
          await context.route('**/*',async route=>{
            const request=route.request(),u=new URL(request.url());
            if(!['GET','HEAD'].includes(request.method())||/\/api\//.test(u.pathname)||/workers\.dev$|cloudflareinsights\.com$|google-analytics\.com$|googletagmanager\.com$/.test(u.hostname))return route.abort();
            if(u.origin===origin && u.pathname===target.path && request.isNavigationRequest()){
              const response=await route.fetch({timeout:25000});
              if(!response.ok())throw Error('Archive HTML HTTP '+response.status());
              const body=await response.text();
              const headers={...response.headers()};
              delete headers['content-length'];delete headers['content-encoding'];delete headers['etag'];
              htmlResponses++;
              const candidate=variant==='baseline'?body:criticalHTML(body,target.path,variant);
              extraGzipBytes=Math.max(0,gzipSync(candidate).length-gzipSync(body).length);
              // route.fetch/fulfill does not reliably model actual HTML transfer.
              // Charge extra compressed bytes at the slow-profile throughput as a conservative delay.
              if(slow&&extraGzipBytes)await new Promise(r=>setTimeout(r,Math.ceil(extraGzipBytes/200000*1000)));
              return route.fulfill({response,headers,body:candidate});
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
          const postHeader=page.locator('.post-header');
          const headerImage=await postHeader.count()?await postHeader.screenshot({animations:'disabled',timeout:15000}):null;
          const headerHash=headerImage?sha(headerImage):null;
          const regions=await postHeader.evaluate(el=>{const root=el.getBoundingClientRect();return Array.from(el.querySelectorAll('.article-breadcrumb,.article-meta,.article-title,.rn-description,.rn-meta,.rn-tags')).map(n=>{const r=n.getBoundingClientRect();return {className:n.className,x:r.x-root.x,y:r.y-root.y,width:r.width,height:r.height};});});
          if(variant!=='baseline'&&subsets.has(target.path+':'+variant)&&!fontsUsed.some(f=>f.familyName.includes('Archive Critical')||f.postScriptName?.includes('ArchiveCritical')))throw Error('Critical subset not used by title '+JSON.stringify(fontsUsed));
          const record={target:target.name,width,dpr,desktop,slow,sample,variant,extraGzipBytes,headerHash,fontsUsed,regions,...data};
          if(headerImage){const key=keyOf(record);if(!screenshots.has(key))screenshots.set(key,new Map());const shots=screenshots.get(key);shots.set(variant,headerImage.toString('base64'));if(shots.has('baseline'))for(const [v,img] of shots){if(v==='baseline'||pixelDiffs.has(key+':'+v))continue;const diff=await pixelDiff(page,shots.get('baseline'),img);pixelDiffs.set(key+':'+v,diff);console.log('HEADER_PIXEL_DIFF '+JSON.stringify({key,variant:v,...diff}));}if(shots.size===5)screenshots.delete(key);}
          comparisons.push(record);
          console.log('CLS_DIAGNOSTIC '+JSON.stringify(record));
          await writeFile('archive-live-reports/mobile-cls-diagnostic.json',JSON.stringify(comparisons,null,2));
        }finally{await context.close();}
      }
    }
  }
}finally{await diagnostic.close();}
const median=xs=>{const a=[...xs].sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
for(const name of [...new Set(comparisons.map(x=>x.target+':'+x.width+':dpr'+x.dpr+(x.desktop?':desktop':'')+(x.slow?':slow':'')))]){
  const rows=comparisons.filter(x=>x.target+':'+x.width+':dpr'+x.dpr+(x.desktop?':desktop':'')+(x.slow?':slow':'')===name);
  const baseline=rows.filter(x=>x.variant==='baseline');
  for(const variant of ['reference','ascii-trim','exact-full','exact-trim']){
    const candidate=rows.filter(x=>x.variant===variant);
    const baselineLcp=median(baseline.map(x=>x.lcp.at(-1)?.time??0)),candidateLcp=median(candidate.map(x=>x.lcp.at(-1)?.time??0));
    const headerPixelsEqual=baseline.every((b,i)=>b.headerHash===candidate[i].headerHash);
    const settledBoundsEqual=baseline.every((b,i)=>JSON.stringify(b.bounds)===JSON.stringify(candidate[i].bounds));
    const clsWithinTarget=candidate.every(x=>x.cls<=0.1);
    const lcpWithinBudget=baselineLcp>0&&candidateLcp>0&&candidateLcp<=baselineLcp+200;
    const extraGzipBytes=median(candidate.map(x=>x.extraGzipBytes));
    console.log('CLS_COMPARISON '+JSON.stringify({name,variant,baseline:median(baseline.map(x=>x.cls)),candidate:median(candidate.map(x=>x.cls)),baselineLcp,candidateLcp,candidateTitleFonts:candidate.map(x=>x.fontsUsed),baselineTitleFonts:baseline.map(x=>x.fontsUsed),headerPixelsEqual,pixelDiffs:candidate.map(x=>pixelDiffs.get(keyOf(x)+':'+variant)),extraGzipBytes,settledBoundsEqual,clsWithinTarget,lcpWithinBudget,candidatePass:headerPixelsEqual&&settledBoundsEqual&&clsWithinTarget&&lcpWithinBudget}));
  }
}
