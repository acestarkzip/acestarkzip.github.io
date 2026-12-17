import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { webcrypto } from 'node:crypto';
const source=await readFile(new URL('./admin-worker.js',import.meta.url),'utf8');
const {default:worker,aRetention}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {aRetention};').toString('base64'));
const env={ADMIN_EMAIL:'owner@example.test'};
const ctx={access:{getIdentity:async()=>({email:'owner@example.test'})}};
const req=(path,method='GET')=>new Request('https://admin.example.test'+path,{method});
test('all admin routes require trusted Access identity and allowlist',async()=>{
 for(const path of ['/','/api/analytics','/admin/academy','/api/academy/analytics']){
  assert.equal((await worker.fetch(req(path),env,{})).status,403);
  assert.equal((await worker.fetch(req(path),env,{access:{getIdentity:async()=>({email:'other@example.test'})}})).status,403);
 }
});
test('existing dashboard stays available; both pages share navigation and valid inline scripts',async()=>{
 for(const path of ['/admin/analytics','/admin/academy','/admin/gallery']){
  const response=await worker.fetch(req(path),env,ctx);
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  const html=await response.text();assert.match(html,/href="\/admin\/academy"/);assert.match(html,/href="\/admin\/analytics"/);
  assert.match(html,/<nav class="tabs" aria-label="서비스">/);assert.match(html,new RegExp('aria-current="page" href="'+path+'"'));assert.equal((html.match(/aria-current="page"/g)||[]).length,1);assert.doesNotMatch(html,/__ADMIN_SHELL__|__ADMIN_EMAIL__/);assert.match(html,/class="admin-brand-name">S급로봇연구소/);assert.match(html,/운영 관리 센터/);assert.ok(html.includes('href="https://www.sssrobotics.com/account/#adminOverview"'));assert.ok(html.includes('src="https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp"'));assert.ok(response.headers.get('content-security-policy').includes('https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp'));
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(script);
 }
 assert.equal((await worker.fetch(req('/api/analytics'),env,ctx)).status,503);
});
test('invalid periods, missing secret, non-GET and unknown paths fail closed',async()=>{
 for(const [path,method,status] of [['/api/academy/analytics?days=1','GET',400],['/api/academy/analytics','GET',503],['/api/academy/analytics','POST',405],['/unknown','GET',404]]){
  assert.equal((await worker.fetch(req(path,method),env,ctx)).status,status);
 }
});
test('GA4 requests are signed read-only and fixed to Academy; limited and failed reports are not zero',async()=>{
 const keys=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pem='-----BEGIN PRIVATE KEY-----\n'+Buffer.from(await webcrypto.subtle.exportKey('pkcs8',keys.privateKey)).toString('base64')+'\n-----END PRIVATE KEY-----';
 const e={...env,ACADEMY_GA_SERVICE_ACCOUNT:JSON.stringify({type:'service_account',client_email:'test@example.test',private_key:pem})};
 const original=globalThis.fetch;
 let calls=0, redirectToken=false, redirectReport=false;
 globalThis.fetch=async(url,opts)=>{
  calls++;
  assert.equal(opts.redirect,"manual","must not follow redirects or require a new compatibility flag");
  if(url==='https://oauth2.googleapis.com/token'){
   const jwt=opts.body.get('assertion');const [h,p,s]=jwt.split('.');
   const claims=JSON.parse(Buffer.from(p,'base64url').toString());assert.equal(claims.scope,'https://www.googleapis.com/auth/analytics.readonly');
   assert.equal(await webcrypto.subtle.verify('RSASSA-PKCS1-v1_5',keys.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p)),true);
   if(redirectToken)return new Response(null,{status:302,headers:{Location:'https://untrusted.example.test/token'}});
   return Response.json({access_token:'test-token'});
  }
  assert.match(url,/^https:\/\/analyticsdata\.googleapis\.com\/v1beta\/properties\/569371648:run(Realtime)?Report$/);
  assert.equal(opts.headers.Authorization,'Bearer test-token');
  const body=JSON.parse(opts.body);assert.match(JSON.stringify(body.dimensionFilter),/"streamId".*?"16535027363"/);
  if(redirectReport)return new Response(null,{status:307,headers:{Location:'https://untrusted.example.test/report'}});
  if(body.dimensions?.some(x=>x.name==='country'))return Response.json({metadata:{subjectToThresholding:true}});
  if(body.dimensions?.some(x=>x.name==='customEvent:question_id'))return new Response('',{status:403});
  if(body.dimensions?.some(x=>x.name==='customEvent:language'))return Response.json({error:{message:'Unknown customEvent:language private-fixture-detail'}},{status:400});
  if(body.cohortSpec){assert.equal(body.cohortSpec.cohortsRange.startOffset,0);assert.equal(body.keepEmptyRows,true);return Response.json({error:{message:'Incompatible cohort dimensions private-fixture-detail'}},{status:400});}
  return Response.json({rows:[],metadata:{timeZone:'Asia/Seoul'}});
 };
 try {
  const response=await worker.fetch(req('/api/academy/analytics?days=7&property=999'),e,ctx);
  assert.equal(response.status,200);const d=await response.json();assert.equal(d.summary.users,0);assert.equal(d.reports.countries.status,'limited');assert.equal(d.reports.accuracy.status,'permission');assert.ok(calls>1);assert.equal(d.reports.languages.status,'custom_field');assert.equal(d.reports.languages.httpStatus,400);assert.ok(['incompatible','immature'].includes(d.reports.d1.status));assert.equal(d.summary.d1,null);assert.doesNotMatch(JSON.stringify(d),/test-token|PRIVATE KEY|private-fixture-detail/);
  redirectToken=true;const before=calls;
  const denied=await worker.fetch(req("/api/academy/analytics?days=7"),{...e},ctx);
  assert.equal(denied.status,502);assert.equal(calls,before+1);assert.deepEqual(await denied.json(),{error:"academy_analytics_unavailable"});
  redirectToken=false;redirectReport=true;
  const partial=await worker.fetch(req("/api/academy/analytics?days=7"),{...e},ctx);
  assert.equal(partial.status,200);const limited=await partial.json();assert.equal(limited.reports.summary.status,"unavailable");assert.equal(limited.summary.users,null);assert.doesNotMatch(JSON.stringify(limited),/untrusted\.example|test-token|PRIVATE KEY/);
 }finally{globalThis.fetch=original;}
});

test('retention uses matching observed cohorts; explicit zero differs from missing rows and API errors',()=>{
 const row=(cohort,day,active,total)=>({d:[cohort,String(day).padStart(4,'0')],m:[active,total]});
 const report=rows=>({status:'ok',rows});
 const observed=aRetention(report([row('a',0,10,10),row('a',1,2,10),row('b',0,5,5),row('b',1,1,5)]),1);
 assert.equal(observed.rate,0.2);assert.equal(observed.sampleUsers,15);assert.equal(observed.status,'ok');
 const zero=aRetention(report([row('a',0,10,10),row('a',1,0,10)]),1);assert.equal(zero.rate,0);assert.equal(zero.status,'ok');
 assert.equal(aRetention(report([]),1).status,'no_data');assert.equal(aRetention(report([row('a',0,10,10)]),1).status,'incomplete_data');
 assert.equal(aRetention(report([row('a',0,10,10),row('a',1,2,9)]),1).status,'incomplete_data');
 assert.deepEqual(aRetention({status:'permission',rows:[]},1),{status:'permission',rows:[]});
});
