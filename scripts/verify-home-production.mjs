// Read-only production check: normal public URLs, no purge or writes.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const origin='https://www.sssrobotics.com';
const pages=[['/','index.html'],['/en/','en/index.html']];
const required=['js/main.js','js/member-auth-ui.js','js/home-performance.js','js/home-promotion.js','css/home-performance.css','css/home-ui.bundle.css','js/sss-assistant.js'];
const hash=b=>createHash('sha256').update(b).digest('hex');
const headers=r=>Object.fromEntries(['cache-control','age','cf-cache-status','etag','last-modified','content-encoding'].map(k=>[k,r.headers.get(k)]));
function refs(html,path){
 const matches=new Map();
 for(const m of html.matchAll(/(?:\.\/|\/)((?:js|css)\/[\w.-]+)\?v=([\w.-]+)/g)){
  if(required.includes(m[1]))matches.set(m[1],'/'+m[1]+'?v='+m[2]);
 }
 for(const key of required)if(!matches.has(key))throw Error(path+' missing versioned '+key);
 return matches;
}
const expected=await Promise.all(pages.map(async ([route,file])=>({route,assets:refs(await readFile(file,'utf8'),file)})));
const local=new Map(await Promise.all(required.map(async p=>[p,hash(await readFile(p))])));
async function fetchPublic(path){
 const r=await fetch(origin+path,{redirect:'follow',signal:AbortSignal.timeout(20000)});
 if(!r.ok||new URL(r.url).origin!==origin)throw Error(path+' HTTP '+r.status+' or unexpected origin');
 const bytes=Buffer.from(await r.arrayBuffer());
 return {bytes,headers:headers(r)};
}
async function verify(){
 const assetUrls=new Map();
 for(const {route,assets} of expected){
  const result=await fetchPublic(route),html=result.bytes.toString('utf8');
  const deployed=refs(html,route);
  for(const [file,url] of assets){
   if(deployed.get(file)!==url)throw Error(route+' stale reference: '+file+' expected '+url+' got '+deployed.get(file));
   assetUrls.set(url,file);assetUrls.set('/'+file,file);
  }
  console.log('HOME_PUBLIC_HTML '+JSON.stringify({route,headers:result.headers,versionedAssets:assets.size}));
 }
 for(const [url,file] of assetUrls){
  const result=await fetchPublic(url),actual=hash(result.bytes);
  if(actual!==local.get(file))throw Error(url+' SHA-256 mismatch: expected '+local.get(file)+' got '+actual+' headers '+JSON.stringify(result.headers));
  console.log('HOME_PUBLIC_ASSET '+JSON.stringify({url,sha256:actual,headers:result.headers}));
 }
 console.log('HOME_PUBLIC_ASSETS_VERIFIED: both homepage routes and all versioned/canonical assets match.');
}
let failure;
for(let i=1;i<=32;i++){
 try{await verify();failure=null;break;}
 catch(e){failure=e;console.error('Attempt '+i+': '+e.message);if(i<32)await new Promise(r=>setTimeout(r,15000));}
}
if(failure)throw failure;
