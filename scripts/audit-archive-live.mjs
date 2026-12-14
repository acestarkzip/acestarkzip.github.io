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
  }finally{await chrome.kill();}
}
