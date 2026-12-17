import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
const load=async p=>import('data:text/javascript;base64,'+Buffer.from(await readFile(new URL(p,import.meta.url))).toString('base64'));
const {default:admin}=await load('./admin-worker.js'),{default:pub}=await load('./gallery-public-worker.js');
const origin='https://admin.example.test', site='https://www.sssrobotics.com';
const owner={access:{getIdentity:async()=>({email:'owner@example.test'})}};
const assets=new Map(),albums=new Map(),objects=new Map();
const DB={prepare(sql){let args=[];const stmt={bind(...v){args=v;return stmt},async run(){let changes=1;
 if(sql.startsWith('INSERT INTO gallery_assets'))assets.set(args[0],{mime:args[1],bytes:args[2]});
 else if(sql.startsWith('INSERT INTO gallery_albums'))albums.set(args[0],{id:args[0],status:args[1],payload:args[2],revision:1});
 else if(sql.startsWith('UPDATE gallery_albums')){const a=albums.get(args[2]);if(!a||a.revision!==args[3])changes=0;else Object.assign(a,{status:args[0],payload:args[1],revision:a.revision+1})}
 else if(sql.startsWith('DELETE FROM gallery_albums')){const a=albums.get(args[0]);if(!a||a.revision!==args[1])changes=0;else albums.delete(args[0])}
 else throw Error(sql);return {meta:{changes}}},async first(){const a=assets.get(args[0]);if(sql.includes('EXISTS'))return a&&[...albums.values()].some(x=>x.status==='published'&&JSON.parse(x.payload).media.some(m=>m.assetId===args[0]))?a:null;
 if(sql.startsWith('SELECT mime FROM'))return a||null;throw Error(sql)},async all(){return {results:[...albums.values()].filter(a=>!sql.includes("status='published'")||a.status==='published')}}};return stmt}};
const bucket={async put(id,data){objects.set(id,new Uint8Array(data))},async delete(id){objects.delete(id)},async get(id,options){const data=objects.get(id);if(!data)return null;const range=options?.range;return {body:range?data.slice(range.offset,range.offset+range.length):data}}};
const env={ADMIN_EMAIL:'owner@example.test',GALLERY_DB:DB,GALLERY_MEDIA:bucket};
function req(path,method='GET',body,extra={}){return new Request(origin+path,{method,...(body===undefined?{}:{body}),headers:{...(method==='GET'?{}:{Origin:origin,'X-Gallery-Request':'1','Content-Type':'application/json'}),...extra}})}
const route='/api/admin/gallery/';
const read=path=>pub.fetch(new Request(site+path),env);
const call=(path,method='GET',data)=>admin.fetch(req(route+path,method,data===undefined?undefined:JSON.stringify(data)),env,owner);
test('admin access, existing navigation, script syntax and missing bindings fail closed',async()=>{
 for(const path of ['/admin/gallery',route+'albums',route+'upload']){
 assert.equal((await admin.fetch(req(path),env,{})).status,403);
 assert.equal((await admin.fetch(req(path),env,{access:{getIdentity:async()=>({email:'other@example.test'})}})).status,403)}
 for(const path of ['/admin/analytics','/admin/academy','/admin/gallery']){
 const r=await admin.fetch(req(path),env,owner);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const html=await r.text();assert.match(html,/href="\/admin\/gallery"/);
 for(const [,s] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(s);}
 assert.equal((await admin.fetch(req(route+'albums'),{ADMIN_EMAIL:env.ADMIN_EMAIL},owner)).status,503);
 assert.equal((await pub.fetch(new Request(site+'/api/gallery/albums'),{})).status,503);
 assert.equal((await admin.fetch(req(route+'albums','POST','{}',{Origin:'https://evil.test'}),env,owner)).status,403);
 assert.equal((await pub.fetch(new Request(site+'/api/gallery/albums',{method:'POST'}),env)).status,405);
});
test('upload, draft isolation, publish, range playback, edit conflict, unpublish and delete',async()=>{
 const jpg=new Uint8Array([255,216,255,0,1,2,3,4]);
 const bad=await admin.fetch(req(route+'upload','POST','<svg/>',{'Content-Type':'image/svg+xml'}),env,owner);assert.equal(bad.status,415);
 assert.equal((await admin.fetch(req(route+'upload','POST','not an image',{'Content-Type':'image/jpeg'}),env,owner)).status,415);
 const r=await admin.fetch(req(route+'upload','POST',jpg,{'Content-Type':'image/jpeg'}),env,owner);assert.equal(r.status,201);const {assetId}=await r.json();
 assert.equal((await read('/api/gallery/media/'+assetId)).status,404);
 const base={title:{ko:'연구',en:'Research'},description:{ko:'설명',en:'Description'},date:'2026-12-15',category:'simulation',status:'draft',media:[{type:'photo',assetId,alt:{ko:'사진',en:'Photo'}},{type:'youtube',url:'https://youtu.be/abcdefghijk'}],coverIndex:0};
 assert.equal((await call('albums','POST',{...base,media:[{type:'youtube',url:'https://youtube.com.evil.test/watch?v=abcdefghijk'}]})).status,400);
 assert.equal((await call('albums','POST',{...base,media:[{type:'photo',assetId}]})).status,400);
 const d=await call('albums','POST',base);assert.equal(d.status,201);const {id,revision}=await d.json();
 assert.deepEqual(await (await read('/api/gallery/albums')).json(),[]);
 assert.equal((await read('/api/gallery/media/'+assetId)).status,404);
 const p=await call('albums/'+id,'PUT',{...base,status:'published',revision});assert.equal(p.status,200);
 const data=await (await read('/api/gallery/albums')).json();assert.equal(data.length,1);assert.equal(data[0].media[1].id,'abcdefghijk');assert.equal(data[0].media[0].assetId,undefined);
 const range=await pub.fetch(new Request(site+'/api/gallery/media/'+assetId,{headers:{Range:'bytes=2-4'}}),env);assert.equal(range.status,206);assert.equal(range.headers.get('content-range'),'bytes 2-4/8');assert.deepEqual(new Uint8Array(await range.arrayBuffer()),jpg.slice(2,5));
 assert.equal((await pub.fetch(new Request(site+'/api/gallery/media/'+assetId,{headers:{Range:'bytes=100-200'}}),env)).status,416);
 assert.equal((await call('albums/'+id,'PUT',{...base,revision})).status,409);
 assert.equal((await call('albums/'+id,'PUT',{...base,revision:2})).status,200);
 assert.equal((await read('/api/gallery/media/'+assetId)).status,404);
 assert.equal((await call('albums/'+id+'?revision=3','DELETE')).status,200);
 assert.deepEqual(await (await call('albums')).json(),[]);
});
test('v2 CMS: admin-only draft image preview, Shorts orientation, updatedAt and CSP',async()=>{
 const png=new Uint8Array([137,80,78,71,13,10,26,10,1,2]);
 const up=await admin.fetch(req(route+'upload','POST',png,{'Content-Type':'image/png'}),env,owner);assert.equal(up.status,201);const {assetId}=await up.json();
 const mp4=new Uint8Array([0,0,0,24,102,116,121,112,1,2,3,4]);
 const vu=await admin.fetch(req(route+'upload','POST',mp4,{'Content-Type':'video/mp4'}),env,owner);assert.equal(vu.status,201);const video=(await vu.json()).assetId;
 // Preview requires Access identity and is images only; public worker still hides drafts.
 assert.equal((await admin.fetch(req(route+'media/'+assetId),env,{})).status,403);
 assert.equal((await admin.fetch(req(route+'media/'+assetId),env,{access:{getIdentity:async()=>({email:'other@example.test'})}})).status,403);
 const pv=await call('media/'+assetId);assert.equal(pv.status,200);assert.equal(pv.headers.get('content-type'),'image/png');assert.match(pv.headers.get('cache-control'),/no-store/);assert.equal(pv.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(new Uint8Array(await pv.arrayBuffer()),png);
 assert.equal((await call('media/'+video)).status,404);
 assert.equal((await call('media/not-a-uuid')).status,404);
 assert.equal((await call('media/00000000-0000-4000-8000-000000000000')).status,404);
 assert.equal((await read('/api/gallery/media/'+assetId)).status,404);
 assert.equal((await admin.fetch(req(route+'media/'+assetId,'POST','x'),env,owner)).status,404);
 const base={title:{ko:'쇼츠',en:'Shorts'},date:'2026-12-17',category:'events',status:'draft',media:[{type:'youtube',url:'https://www.youtube.com/shorts/abcdefghijk'},{type:'youtube',url:'https://youtu.be/bcdefghijkl'},{type:'photo',assetId,alt:{ko:'사진',en:'Photo'}}],coverIndex:2};
 const c=await call('albums','POST',base);assert.equal(c.status,201);const {id}=await c.json();
 const list=await (await call('albums')).json();const a=list.find(x=>x.id===id);
 assert.equal(a.media[0].orientation,'portrait');assert.equal(a.media[1].orientation,undefined);assert.ok('updatedAt' in a);assert.equal(a.cover,'/api/gallery/media/'+assetId);
 const r=await admin.fetch(req('/admin/gallery'),env,owner);const csp=r.headers.get('content-security-policy');
 assert.match(csp,/img-src 'self' blob: https:\/\/i\.ytimg\.com/);assert.match(csp,/frame-ancestors 'none'/);assert.doesNotMatch(csp,/script-src[^;]*https?:/);
 const html=await r.text();assert.match(html,/owner@example\.test/);assert.doesNotMatch(html,/__ADMIN_EMAIL__/);
 const xss=await admin.fetch(req('/admin/gallery'),{...env,ADMIN_EMAIL:'<b>@x.test'},{access:{getIdentity:async()=>({email:'<b>@x.test'})}});assert.doesNotMatch(await xss.text(),/<small><b>@/);
 assert.equal((await call('albums/'+id+'?revision=1','DELETE')).status,200);
});
