// Run from any directory: node --test tests/seo-discovery.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const read=p=>readFileSync(join(root,p),'utf8');
const aliases=['에스급 로봇 연구소','에스급 로봇연구소','에스급로봇 연구소','에스급로봇연구소','에스급연구소','에스급 연구소','S급 연구소','S급연구소','S급 로봇 연구소','SSS Robotics','SSSRobotics','sssrobotics'];
const pages=['index.html','en/index.html','about/index.html','en/about/index.html','projects/index.html','en/projects/index.html','archive/index.html','en/archive/index.html'];
const data=h=>[...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
const walk=(j,visit)=>{if(j&&typeof j==='object'){visit(j);for(const v of Object.values(j))walk(v,visit)}};
test('brand aliases are present without changing official Organization/WebSite name',()=>{
 for(const p of pages.slice(0,4)){
  let nodes=0;
  for(const doc of data(read(p)))walk(doc,n=>{
   if(!n.alternateName)return;
   nodes++;
   for(const a of aliases)assert.ok(n.alternateName.includes(a),p+': '+a);
   assert.equal(n.name,'S급로봇연구소',p);
   assert.equal(new Set(n.alternateName).size,n.alternateName.length,p);
  });
  assert.ok(nodes>0,p);
 }
});
test('SEO metadata remains valid, unique and language-specific on all landing pages',()=>{
 const descriptions=new Set();
 for(const p of pages){
  const h=read(p);const canonical='https://www.sssrobotics.com/'+p.replace('index.html','');
  assert.ok(h.includes('<link rel="canonical" href="'+canonical+'">'),p);
  assert.ok(h.includes('hreflang="ko"')&&h.includes('hreflang="en"'),p);
  assert.equal((h.match(/<meta name="description" /g)||[]).length,1,p);
  const d=h.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(!descriptions.has(d),p);descriptions.add(d);
  assert.ok(data(h).length,p);
  assert.ok(!/<meta name="robots" content="[^"]*noindex/.test(h),p);
 }
});
test('research anchors resolve to indexed same-language pages and cover all requested topics',()=>{
 const map=read('sitemap.xml');
 const urls=new Set([...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]));
 for(const p of ['about/index.html','en/about/index.html']){
  const h=read(p);
  const links=[...h.matchAll(/class="ab-research-link" href="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(links.length>=5,p);
  assert.ok(links.every(a=>urls.has('https://www.sssrobotics.com'+a)),p);
  assert.ok(links.every(a=>p.startsWith('en/')===a.startsWith('/en/')),p);
 }
 const corpus=pages.filter(p=>!p.startsWith('en/')).map(read).join('\n');
 for(const term of ['Isaac Sim 사용법','Isaac Lab 강화학습','사족보행 로봇 제작','로봇 보행 강화학습','OpenUSD 기초','USD 로봇 모델링','ROS2','Physical AI 연구','Sim-to-Real','NCA-OFW','OpenUSD 자격증'])assert.ok(corpus.includes(term),term);
});
