// Offline checks for scripts/indexnow.mjs. Nothing is sent. Run: node --test scripts/test-indexnow.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ORIGIN,KEY,parseSitemap,changedPages,waitUntilLive,submit} from './indexnow.mjs';
const map=o=>new Map(Object.entries(o).map(([p,d])=>[ORIGIN+p,d]));
const xml=m=>'<urlset>'+[...m].map(([u,d])=>`<url><loc>${u}</loc><lastmod>${d}</lastmod></url>`).join('')+'</urlset>';
const base={'/':'2026-12-20','/archive/':'2026-12-20','/en/':'2026-12-01','/en/archive/':'2026-12-01','/gallery/':'2026-12-15','/archive/a/':'2026-12-19'};
const reply=(status,text='')=>({ok:status>=200&&status<300,status,text:async()=>text});

test('real sitemap and key file are valid',async()=>{
  assert.ok(parseSitemap(await readFile('sitemap.xml','utf8')).has(ORIGIN+'/'));
  assert.equal((await readFile(KEY+'.txt','utf8')).trim(),KEY);
});
test('a new Korean post also announces the homepage and archive list',()=>{
  const r=changedPages(map(base),map({...base,'/archive/b/':'2026-12-24'}));
  assert.deepEqual(r.updated.sort(),[ORIGIN+'/',ORIGIN+'/archive/',ORIGIN+'/archive/b/'].sort());assert.deepEqual(r.removed,[]);
});
test('a new English post announces only the English lists',()=>{
  const r=changedPages(map(base),map({...base,'/en/archive/b/':'2026-12-24'}));
  assert.deepEqual(r.updated.sort(),[ORIGIN+'/en/',ORIGIN+'/en/archive/',ORIGIN+'/en/archive/b/'].sort());
});
test('later date counts, same or earlier date does not',()=>{
  assert.deepEqual(changedPages(map(base),map({...base,'/gallery/':'2026-12-24'})).updated,[ORIGIN+'/gallery/']);
  assert.deepEqual(changedPages(map(base),map(base)),{updated:[],removed:[]});
  assert.deepEqual(changedPages(map(base),map({...base,'/gallery/':'2026-12-01'})).updated,[]);
});
test('a removed page is announced',()=>{
  const {'/archive/a/':_,...rest}=base;assert.deepEqual(changedPages(map(base),map(rest)).removed,[ORIGIN+'/archive/a/']);
});
test('another host in the sitemap is refused',()=>assert.throws(()=>parseSitemap('<url><loc>https://example.com/</loc></url>'),/Unexpected host/));
test('waits for deployment, then continues; gives up when it never arrives',async()=>{
  const target=map({'/archive/b/':'2026-12-24'}),done={...base,'/archive/b/':'2026-12-24'};let calls=0;
  await waitUntilLive(target,[],{pause:0,fetcher:async()=>reply(200,xml(map(++calls<3?base:done)))});assert.equal(calls,3);
  await assert.rejects(waitUntilLive(target,[],{pause:0,tries:2,fetcher:async()=>reply(200,xml(map(base)))}),/did not update in time/);
});
test('sends the documented body, retries server errors, stops on a refusal',async()=>{
  const run=statuses=>{const sent=[];return {sent,fetcher:async(url,o={})=>{if(o.method!=='POST')return reply(200,KEY);sent.push([url,JSON.parse(o.body)]);return reply(statuses[sent.length-1]);}};};
  const ok=run([503,202]);assert.equal(await submit([ORIGIN+'/'],{pause:0,fetcher:ok.fetcher}),202);assert.equal(ok.sent.length,2);
  assert.deepEqual(ok.sent[1],['https://api.indexnow.org/indexnow',{host:'www.sssrobotics.com',key:KEY,keyLocation:`${ORIGIN}/${KEY}.txt`,urlList:[ORIGIN+'/']}]);
  const bad=run([403]);await assert.rejects(submit([ORIGIN+'/'],{pause:0,fetcher:bad.fetcher}),/HTTP 403/);assert.equal(bad.sent.length,1);
  await assert.rejects(submit([ORIGIN+'/'],{fetcher:async()=>reply(404)}),/key file is not public/);
});
