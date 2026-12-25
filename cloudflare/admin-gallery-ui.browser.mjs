// Browser regression for the Gallery Media CMS (admin) page.
// Runs the real admin-worker.js / gallery-public-worker.js against in-memory D1/R2 doubles —
// no Cloudflare account, production data or network access is used.
// Usage: node cloudflare/admin-gallery-ui.browser.mjs   (env: BROWSERS=chromium,firefox,webkit  CHROME_PATH=…  SHOTS=dir)
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createD1, createR2 } from './test-d1.mjs';

const load = async (p) => import('data:text/javascript;base64,' + Buffer.from(await readFile(new URL(p, import.meta.url))).toString('base64'));
const { default: admin } = await load('./admin-worker.js');
const { default: pub } = await load('./gallery-public-worker.js');
const SITE = 'https://www.sssrobotics.com';
let ORIGIN = '';
const owner = { access: { getIdentity: async () => ({ email: 'owner@example.test' }) } };

function makeEnv() {
  // Real SQLite (migrations 0001+0002) behind the D1 API; deterministic, increasing updated_at like production edits.
  const DB = createD1(), bucket = createR2();
  let clock = 0;
  const stamp = () => '2026-12-17 03:' + String(10 + (clock++ % 50)).padStart(2, '0') + ':00';
  const prepare = DB.prepare.bind(DB);
  DB.prepare = (sql) => { const st = prepare(sql); const run = st.run; let args = [];
    const bind = st.bind; st.bind = (...v) => { args = v; bind(...v); return st; };
    st.run = async () => { const r = await run(); if (r.meta.changes && /^(INSERT INTO|UPDATE) gallery_albums/.test(sql)) DB.raw.prepare('UPDATE gallery_albums SET updated_at=? WHERE id=?').run(stamp(), sql.startsWith('INSERT') ? args[0] : args[2]); return r; };
    return st; };
  return { env: { ADMIN_EMAIL: 'owner@example.test', GALLERY_DB: DB, GALLERY_MEDIA: bucket }, objects: bucket.objects };
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
/* The admin Worker proxies the official header logo for the watermark canvas; serve the repository copy (no network). */
const LOGO = await readFile(new URL('../images/optimized/sss-robotics-logo.webp', import.meta.url));
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => String(u) === 'https://www.sssrobotics.com/images/optimized/sss-robotics-logo.webp' ? new Response(LOGO, { headers: { 'Content-Type': 'image/webp' } }) : realFetch(u, o);

// Small valid PNG (solid colour) so createImageBitmap/WebP conversion runs for real.
function png(w, h, rgb) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: w }, () => Buffer.from(rgb)))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}
const MP4 = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0, 105, 115, 111, 109, 109, 112, 52, 49]);

/* Local HTTP server wrapping the real admin Worker: real request bodies in every engine (no interception). */
let currentEnv = null, failList = false, delayWrite = 0, delayVariant = 0;
const server = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  if (failList && req.method === 'GET' && req.url === '/api/admin/gallery/albums') {
    failList = false; res.writeHead(503, {'Content-Type':'application/json'});res.end(JSON.stringify({error:'gallery_unavailable'}));return;
  }
  if (delayWrite && ['POST','PUT'].includes(req.method) && /^\/api\/admin\/gallery\/albums(?:\/|$)/.test(req.url)) {
    const ms=delayWrite;delayWrite=0;await new Promise(r=>setTimeout(r,ms));
  }
  if (delayVariant && req.method === 'PUT' && req.url.startsWith('/api/admin/gallery/variants/')) await new Promise(r=>setTimeout(r,delayVariant));
  const out = await admin.fetch(new Request(ORIGIN + req.url, { method: req.method, headers, body }), currentEnv, owner);
  res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
ORIGIN = 'http://127.0.0.1:' + server.address().port;
async function wire(context, env) {
  currentEnv = env;
  await context.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.href === 'https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp') return route.fulfill({ contentType: 'image/png', body: png(64, 64, [120, 185, 0]) });
    if (u.hostname === 'i.ytimg.com') return route.fulfill({ contentType: 'image/png', body: png(32, 18, [40, 40, 40]) });
    if (u.origin !== ORIGIN) return route.abort();
    return route.continue();
  });
}
const publicAlbums = async (env) => (await pub.fetch(new Request(SITE + '/api/gallery/albums'), env)).json();
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').map((s) => s.trim()).filter(Boolean);
const shots = process.env.SHOTS;
if (shots) await mkdir(shots, { recursive: true });

for (const name of wanted) {
  const type = engines[name];
  const browser = await type.launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const width of [1440, 390]) {
      const { env, objects } = makeEnv();
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
      await wire(context, env);
      const page = await context.newPage();
      await page.addInitScript(() => {
        const revoke=URL.revokeObjectURL.bind(URL);window.revokedPreviews=[];
        URL.revokeObjectURL=url=>{window.revokedPreviews.push(url);return revoke(url)};
      });
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      const confirm = async (expect) => { const d = page.locator('#confirm'); await d.waitFor({ state: 'visible' }); if (expect) assert.match(await page.locator('#cTitle').innerText(), expect); await page.locator('#cOk').click(); await d.waitFor({ state: 'hidden' }); };
      const toast = (re) => page.locator('.toast', { hasText: re }).first().waitFor();
      const act = (k) => page.locator(width < 900 ? '.actionbar [data-act="' + k + '"]' : '.desk [data-act="' + k + '"]').click();

      // Real Worker HTML for both analytics pages, isolated representative API responses.
      const ok={status:'ok',rows:[]};
      const reports=Object.fromEntries(['summary','today','week','month','realtime','learners','returning','events','daily','devices','countries','channels','lessons','accuracy','languages','d1','d7','d30'].map(k=>[k,ok]));
      reports.daily={status:'ok',rows:[{d:['20261212'],m:[10,10]},{d:['20261213'],m:[0,0]},{d:['20261214'],m:[5,5]}]};
      reports.d1={status:'incompatible',httpStatus:400,rows:[]};reports.d7={status:'immature',rows:[]};reports.d30={status:'no_data',rows:[]};reports.languages={status:'custom_field',httpStatus:400,rows:[]};
      let partial=true;
      await page.route('**/api/academy/analytics?**',r=>r.fulfill({json:{state:partial?'partial':'ok',start:'2026-12-12',end:'2026-12-17',chartStart:'2026-12-12',generatedAt:'2026-12-17T07:00:00Z',summary:{users:36,active:36,newUsers:36,today:2,week:36,month:36,realtime:1,learners:15,sessions:90,engagement:894,returnRate:.278,installs:2,standalone:6,mockUsers:0,lessonCompletions:6,d1:partial?null:0,d7:null,d30:null},reports:partial?reports:{...reports,d1:{status:'ok',rows:[],sampleUsers:10},languages:ok}}}));
      await page.route('**/api/analytics?**',r=>r.fulfill({json:{summary:{totalVisitors:416,todayVisitors:21,yesterdayVisitors:14,totalPageViews:2736,todayPageViews:52},deviceSummary:{mobileSharePercent:41,deviceCoveragePercent:98,classifiedDevicePageViews:2674,periodPageViews:2736},daily:Array.from({length:30},(_,i)=>({date:'2026-11-'+String(i+1).padStart(2,'0'),visitors:i%7===0?0:i})),topPages:[{path:'/archive/'+('long-path-'.repeat(25)),pageViews:1}],generatedAt:'2026-12-17T07:00:00Z'}}));
      const checkBrand=async()=>{
        assert.equal(await page.locator('.admin-brand-name').innerText(),'S급로봇연구소');
        assert.match(await page.locator('.admin-brand-caption').innerText(),/운영 관리 센터/);
        assert.equal(await page.locator('.admin-account-return').getAttribute('href'),'https://www.sssrobotics.com/account/#adminOverview');
        await page.waitForFunction(()=>document.querySelector('.admin-logo')?.naturalWidth>0);
        assert.ok(await noOverflow(page),'shared header overflow');
      };
      await page.goto(ORIGIN+'/admin/analytics');await page.locator('#total',{hasText:'416'}).waitFor();await checkBrand();
      assert.equal(await page.locator('nav.tabs a[aria-current]').getAttribute('href'),'/admin/analytics');
      assert.ok(await noOverflow(page),'analytics overflow');assert.equal(await page.locator('#chart .bar').count(),30);
      await page.locator('nav.tabs a[href="/admin/academy"]').click();
      await page.locator('#status',{hasText:'일부 조회 실패'}).waitFor();await checkBrand();
      assert.equal(await page.locator('.metric-group').count(),4);assert.equal(await page.locator('#metrics .card').count(),18);
      assert.ok(await noOverflow(page),'academy overflow');
      await page.locator('#diagnostics summary').click();
      assert.match(await page.locator('#diagnosticList').innerText(),/D1 유지율 · GA4 항목 조합 호환성 확인/);
      assert.match(await page.locator('#diagnosticList').innerText(),/D7 유지율 · 관찰 기간 부족/);
      assert.match(await page.locator('#diagnosticList').innerText(),/D30 유지율 · 관측 데이터 없음/);
      partial=false;await page.locator('#refresh').click();await page.locator('#status',{hasText:'조회 완료'}).waitFor();
      assert.match(await page.locator('.card',{hasText:'D1 유지율'}).innerText(),/0\.0%/);
      assert.ok(await noOverflow(page),'academy refreshed overflow');
      await page.locator('nav.tabs a[href="/admin/gallery"]').click();
      assert.equal(await page.locator('nav.tabs a[aria-current]').getAttribute('href'),'/admin/gallery');await checkBrand();
      console.log('PASS unified analytics shell and report states '+name+' '+width+'px');

      await page.locator('.empty', { hasText: '아직 등록된 앨범이 없습니다' }).waitFor();
      assert.equal(await page.locator('[data-k="total"]').innerText(), '0');
      assert.ok(await noOverflow(page), 'list overflow');

      // New album: validation blocks an empty publish.
      await page.locator('#newAlbum').click();
      await page.locator('#editView').waitFor();
      await act('publish');
      await toast(/확인이 필요한 항목/);
      assert.ok(await page.locator('#f-titleKo.invalid').isVisible());
      await page.fill('#titleKo', '양팔 로봇 조립');
      assert.match(await page.locator('#enState').innerText(), /Missing/);
      await page.fill('#titleEn', 'Dual-arm assembly');
      await page.fill('#descriptionKo', '관절 캘리브레이션 기록');
      assert.ok(await page.locator('#descriptionEn.missing').count() === 1, 'EN description missing indicator');
      await page.fill('#descriptionEn', 'Joint calibration log');
      await page.selectOption('#category', 'robotics');
      assert.ok(await page.locator('#dirtyBadge').isVisible());

      // Multi-file upload (2 photos + 1 video) with progress queue.
      await page.setInputFiles('#files', [
        { name: 'arm-a.png', mimeType: 'image/png', buffer: png(64, 40, [120, 185, 0]) },
        { name: 'arm-b.png', mimeType: 'image/png', buffer: png(64, 40, [60, 120, 200]) },
        { name: 'clip.mp4', mimeType: 'video/mp4', buffer: MP4 }
      ]);
      await page.waitForFunction(() => document.querySelectorAll('#tiles .tile').length === 3 || document.querySelector('.q.fail'));
      assert.equal(await page.locator('.q.fail').count(), 0, 'upload failed: ' + (await page.locator('#queue').innerText().catch(() => '')));
      await page.setInputFiles('#files', [{ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }]);
      await page.locator('.q.fail', { hasText: '지원하지 않는' }).waitFor();
      // YouTube: invalid then Shorts.
      await page.fill('#youtube', 'https://youtube.com.evil.test/watch?v=abcdefghijk');
      await page.locator('#addYoutube').click();
      assert.ok(await page.locator('#f-yt.invalid').isVisible());
      await page.fill('#youtube', 'https://www.youtube.com/shorts/abcdefghijk');
      await page.locator('#youtube').press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('#tiles .tile').length === 4);
      assert.equal(await page.locator('#tiles .tile').nth(3).locator('.row span').innerText(), 'Shorts');
      assert.equal(await page.locator('#tiles .tile .cov').count(), 1);
      await page.waitForFunction(() => { const i = document.querySelector('#tiles .tile img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });

      // Media descriptions are required in both languages; alt text stays optional.
      await act('draft');
      await toast(/미디어 설명/);
      for (const i of [0, 1, 2, 3]) {
        await page.locator('#tiles .tile').nth(i).click();
        const descriptions = page.locator('#detail .lang textarea');
        await descriptions.nth(0).fill('미디어 설명 ' + (i + 1));
        await descriptions.nth(1).fill('Media description ' + (i + 1));
      }
      assert.equal(await page.locator('#tiles .warn').count(), 0);
      await page.locator('#tiles .tile').nth(0).click();
      assert.equal(await page.locator('#detail .field em.opt').count(), 2);
      // Reorder: buttons (kept) and drag-and-drop; cover change.
      await page.locator('#tiles .tile').nth(0).locator('button[aria-label$="뒤로 이동"]').click();
      assert.match(await page.locator('#tiles .tile').nth(0).locator('img').getAttribute('src'), /^blob:/);
      if (width >= 900) {
        await page.locator('#tiles .tile').nth(3).dragTo(page.locator('#tiles .tile').nth(0), { targetPosition: { x: 5, y: 20 } });
        assert.equal(await page.locator('#tiles .tile').nth(0).locator('.row span').innerText(), 'Shorts');
      }
      const target = await page.locator('#tiles .tile').evaluateAll((ts) => ts.findIndex((t) => !t.querySelector('.cov')));
      await page.locator('#tiles .tile').nth(target).click();
      await page.locator('#detail button', { hasText: '대표로 지정' }).click();
      assert.equal(await page.locator('#tiles .tile').nth(target).locator('.cov').count(), 1);
      assert.equal(await page.locator('#tiles .tile .cov').count(), 1);

      if (shots) { await page.locator('#tiles .tile').nth(0).click(); await page.locator('#tiles').scrollIntoViewIfNeeded(); await page.screenshot({ path: shots + '/admin-media-' + width + '.png' }); }
      // A successful POST followed by an unavailable list must keep the saved ID and editor.
      failList=true;
      await act('draft');
      await toast(/목록을 다시 불러오지 못했지만/);
      assert.equal(await page.locator('#titleKo').inputValue(),'양팔 로봇 조립');
      assert.equal(await page.locator('#tiles .tile').count(),4);
      assert.ok(await page.locator('#dirtyBadge').isHidden());
      const savedId=new URL(page.url()).searchParams.get('album');
      assert.notEqual(savedId,'new');
      assert.match(await page.locator('#saveMeta').innerText(),/리비전 1/);
      // Simulate a queued input event arriving after the request snapshot, despite the inert form.
      delayWrite=800;
      await page.fill('#descriptionKo','저장 전 입력');
      await act('draft');
      await page.waitForFunction(()=>document.querySelector('#form').inert);
      assert.ok(await page.locator('#back').isDisabled());
      await page.evaluate(()=>{const n=document.querySelector('#descriptionKo');n.value='저장 중 새 입력';n.dispatchEvent(new Event('input',{bubbles:true}))});
      await page.waitForFunction(()=>!document.querySelector('#form').inert);
      assert.equal(new URL(page.url()).searchParams.get('album'),savedId);
      assert.equal(await page.locator('#descriptionKo').inputValue(),'저장 중 새 입력');
      assert.ok(await page.locator('#dirtyBadge').isVisible());
      const backup=await page.evaluate(id=>JSON.parse(sessionStorage.getItem('sss-gallery-draft:'+id)),savedId);
      assert.equal(backup.rev,2);assert.equal(backup.state.description.ko,'저장 중 새 입력');
      assert.equal((await (await admin.fetch(new Request(ORIGIN+'/api/admin/gallery/albums'),env,owner)).json()).length,1);
      await page.fill('#descriptionKo','관절 캘리브레이션 기록');
      await act('draft');
      await page.waitForFunction(()=>!document.querySelector('#form').inert&&document.querySelector('#dirtyBadge').hidden);
      await toast(/임시 저장했습니다/);
      assert.deepEqual(await publicAlbums(env), []);
      if (shots) await page.screenshot({ path: shots + '/admin-editor-' + width + '.png', fullPage: false });

      // Unsaved-change guard.
      await page.fill('#titleKo', '양팔 로봇 조립 v2');
      await page.locator('#back').click();
      await page.locator('#confirm').waitFor({ state: 'visible' });
      assert.match(await page.locator('#cTitle').innerText(), /저장하지 않고/);
      await page.locator('#confirm button[value="cancel"]').click();
      assert.ok(await page.locator('#editView').isVisible());

      // Preview then publish.
      await act('preview');
      await page.locator('#preview .pv-card').waitFor();
      assert.ok((await page.locator('#pvBody').boundingBox()).height > 100, 'preview body collapsed');
      assert.match(await page.locator('#preview .pv-card').innerText(), /양팔 로봇 조립 v2/);
      await page.locator('#preview [data-pv="en"]').click();
      assert.match(await page.locator('#preview .pv-card').innerText(), /Dual-arm assembly/);
      await page.locator('#pvClose').click();
      await act('publish');
      await confirm(/게시/);
      await toast(/게시했습니다/);
      // Photos appear publicly once the admin centre has rendered their watermarked public copies (automatic after save).
      let live = await publicAlbums(env);
      for (let i = 0; i < 150 && live[0]?.media.length !== 4; i++) { await page.waitForTimeout(200); live = await publicAlbums(env); }
      assert.equal(live.length, 1); assert.equal(live[0].title.ko, '양팔 로봇 조립 v2'); assert.equal(live[0].media.length, 4);
      assert.ok(live[0].media.every((m) => !('assetId' in m)));
      assert.ok(live[0].media.some((m) => m.orientation === 'portrait'));
      assert.match(await page.locator('#editStatus').innerText(), /공개 중/);

      // Revision conflict is reported, not overwritten.
      // Simulate another editor saving first.
      const id = live[0].id;
      const listRes = await admin.fetch(new Request(ORIGIN + '/api/admin/gallery/albums'), env, owner);
      const srv = (await listRes.json()).find((a) => a.id === id);
      const other = await admin.fetch(new Request(ORIGIN + '/api/admin/gallery/albums/' + id, { method: 'PUT', headers: { Origin: ORIGIN, 'X-Gallery-Request': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ ...srv, status: 'published', media: srv.media.map((m) => m.type === 'youtube' ? { type: 'youtube', url: 'https://www.youtube.com/shorts/' + m.id, caption: m.caption } : m), revision: srv.revision }) }), env, owner);
      assert.equal(other.status, 200);
      await page.fill('#descriptionKo', '충돌 테스트');
      await act('publish');
      await confirm();
      await toast(/먼저 수정/);
      await page.locator('.toast button', { hasText: '최신 내용 불러오기' }).click();
      await confirm(/최신 내용/);
      await page.waitForFunction(() => document.querySelector('#descriptionKo').value === '관절 캘리브레이션 기록');

      // Back to list: dashboard, filters, unpublish from list, delete.
      // A pending backup from a discarded edit must not write to a new editor.
      await page.fill('#descriptionKo','discarded old album edit');
      await page.locator('#back').click();await confirm(/저장하지 않고/);
      await page.locator('#newAlbum').click();
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('sss-gallery-draft:new')),null);
      await page.setInputFiles('#files',[{name:'cleanup.png',mimeType:'image/png',buffer:png(16,16,[1,2,3])}]);
      await page.waitForFunction(()=>document.querySelector('#tiles .tile img')?.src.startsWith('blob:'));
      const removed=await page.locator('#tiles .tile img').getAttribute('src');
      await page.locator('#tiles .tile button[aria-label$="삭제"]').click();await confirm(/미디어를/);
      await page.waitForFunction(u=>window.revokedPreviews.includes(u)&&document.querySelectorAll('#tiles .tile').length===0,removed);
      await page.setInputFiles('#files',[{name:'cleanup2.png',mimeType:'image/png',buffer:png(16,16,[3,2,1])}]);
      await page.waitForFunction(()=>document.querySelector('#tiles .tile img')?.src.startsWith('blob:'));
      const closed=await page.locator('#tiles .tile img').getAttribute('src');
      await page.locator('#back').click();await confirm(/저장하지 않고/);
      await page.waitForFunction(u=>window.revokedPreviews.includes(u)&&document.querySelector('#editView').hidden,closed);
      await page.locator('.acard .acts button',{hasText:'편집'}).click();
      await page.locator('#back').click();
      await page.locator('#listView').waitFor();
      assert.equal(await page.locator('[data-k="published"]').innerText(), '1');
      assert.equal(await page.locator('[data-k="photos"]').innerText(), '2');
      assert.equal(await page.locator('[data-k="videos"]').innerText(), '2');
      await page.locator('[data-st="draft"]').click();
      await page.locator('.empty', { hasText: '조건에 맞는' }).waitFor();
      await page.locator('[data-st="all"]').click();

      // Watermark & image protection: auto-generated public copies, live preview, settings, precedence, originals intact.
      const originals = new Map([...objects].filter(([k]) => !k.startsWith('public/')).map(([k, v]) => [k, sha(v)]));
      const wait4 = () => page.waitForFunction(() => /공개 이미지 4 \/ 4 최신/.test(document.querySelector('#wmStat')?.textContent || ''), null, { timeout: 30000 });
      await page.locator('#wmPanel > summary').click();
      await wait4();
      await page.locator('#wmStage canvas').waitFor();
      assert.equal(await page.locator('#wmOpacityOut').innerText(), '60%'); assert.equal(await page.locator('#wmScaleOut').innerText(), '130%');
      assert.equal(await page.locator('#wmPosition').inputValue(), 'br');
      const photosOf = async () => (await publicAlbums(env))[0].media.filter((m) => m.type === 'photo');
      let ph = await photosOf();
      assert.ok(ph.every((m) => /\?v=wm2\.br\.60\.130$/.test(m.src) && /variant=thumb&v=wm2\.br\.60\.130$/.test(m.thumb)), JSON.stringify(ph));
      for (const m of ph) for (const u of [m.src, m.thumb]) {
        const r = await pub.fetch(new Request(SITE + u), env, {}); assert.equal(r.status, 200);
        const b = new Uint8Array(await r.arrayBuffer()); assert.ok([...originals.values()].every((h) => h !== sha(b)), 'public copy equals an original');
        const isWebp = b[0] === 82 && b[8] === 87, isJpeg = b[0] === 255 && b[1] === 216; assert.ok(isWebp || isJpeg, 'public copy format');
      }
      const setRange = (sel, v) => page.locator(sel).evaluate((e, val) => { e.value = val; e.dispatchEvent(new Event('input', { bubbles: true })); }, String(v));
      await setRange('#wmOpacity', 80); await page.locator('#wmPosition').selectOption('tl');
      assert.equal(await page.locator('#wmOpacityOut').innerText(), '80%');
      await page.waitForFunction(() => /좌측 상단 · 불투명도 80%/.test(document.querySelector('#wmSampleInfo').textContent));
      await page.locator('[data-wmview="original"]').click();
      await page.waitForFunction(() => /^원본/.test(document.querySelector('#wmSampleInfo').textContent));
      await page.locator('[data-wmview="public"]').click();
      await page.locator('#pHotlink').uncheck();
      await page.locator('#wmSave').click();
      await page.waitForFunction(() => /저장했습니다|실패|생성/.test(document.querySelector('#wmJob').textContent));
      assert.doesNotMatch(await page.locator('#wmJob').innerText(), /실패/);
      await page.waitForFunction(() => /공개 이미지 4 \/ 4 최신/.test(document.querySelector('#wmStat')?.textContent || '') && /좌측 상단/.test(document.querySelector('#wmMeta').textContent), null, { timeout: 30000 });
      ph = await photosOf(); assert.ok(ph.every((m) => /v=wm2\.tl\.80\.130$/.test(m.src)), JSON.stringify(ph));
      const st = await (await admin.fetch(new Request(ORIGIN + '/api/admin/gallery/protection'), env, owner)).json();
      assert.equal(st.global.protect.hotlink, false); assert.equal(st.global.watermark.opacity, 80);
      // Saving again while public copies are still being generated must queue another run, not drop it.
      delayVariant = 400;
      await page.locator('#wmPosition').selectOption('tr'); await page.locator('#wmSave').click();
      await page.waitForFunction(() => /생성 중/.test(document.querySelector('#wmJob').textContent) && !document.querySelector('#wmSave').disabled);
      await page.locator('#wmPosition').selectOption('bl'); await page.locator('#wmSave').click();
      await page.waitForFunction(() => /좌측 하단/.test(document.querySelector('#wmMeta').textContent));
      assert.ok(await page.locator('#wmGenerate').isDisabled(), 'second save must land while generation is running');
      delayVariant = 0;
      await page.waitForFunction(() => /공개 이미지 4 \/ 4 최신/.test(document.querySelector('#wmStat').textContent) && /좌측 하단/.test(document.querySelector('#wmMeta').textContent), null, { timeout: 30000 });
      ph = await photosOf(); assert.ok(ph.length === 2 && ph.every((m) => /v=wm2\.bl\.80\.130$/.test(m.src)), JSON.stringify(ph));
      // Photo-level exclusion (e.g. NVIDIA DLI material) beats the gallery setting.
      await page.locator('#wmPhotos .wm-photo select').first().selectOption('exclude');
      await page.waitForFunction(() => /사진 설정을 저장|생성|실패/.test(document.querySelector('#wmJob').textContent));
      assert.doesNotMatch(await page.locator('#wmJob').innerText(), /실패/);
      for (let i = 0; i < 150; i++) { ph = await photosOf(); if (ph.some((m) => /v=wm2\.off$/.test(m.src)) && (await page.locator('#wmStat').innerText()).includes('4 / 4')) break; await page.waitForTimeout(200); }
      assert.equal(ph.filter((m) => /v=wm2\.off$/.test(m.src)).length, 1, JSON.stringify(ph));
      // Back to defaults.
      await page.locator('#wmReset').click(); assert.equal(await page.locator('#wmPosition').inputValue(), 'br'); assert.ok(await page.locator('#pHotlink').isChecked());
      await page.locator('#wmSave').click();
      await page.waitForFunction(() => /우측 하단 · 60%/.test(document.querySelector('#wmMeta').textContent), null, { timeout: 30000 });
      // Originals: byte-identical (SHA-256), and only public/ keys were added.
      for (const [k, h] of originals) assert.equal(sha(objects.get(k)), h, 'original changed: ' + k);
      assert.deepEqual([...objects.keys()].filter((k) => !k.startsWith('public/')).sort(), [...originals.keys()].sort());
      assert.ok(await noOverflow(page), 'watermark panel overflow');
      if (shots) await page.locator('#wmPanel').screenshot({ path: shots + '/admin-watermark-' + width + '.png' });
      await page.locator('#wmPanel > summary').click();
      await page.locator('[data-view="table"]').click();
      assert.ok(await page.locator('#albums.table').isVisible());
      assert.ok(await noOverflow(page), 'table overflow');
      if (shots) await page.screenshot({ path: shots + '/admin-list-' + width + '.png' });
      await page.locator('.acard .acts button', { hasText: '공개 해제' }).click();
      await confirm(/공개를 해제/);
      await toast(/공개를 해제했습니다/);
      assert.deepEqual(await publicAlbums(env), []);
      await page.locator('.acard .acts button', { hasText: '삭제' }).click();
      await confirm(/삭제/);
      await page.locator('.empty', { hasText: '아직 등록된 앨범이 없습니다' }).waitFor();
      assert.deepEqual(errors, []);
      console.log('PASS admin CMS ' + name + ' ' + width + 'px: validation, multi-upload, YouTube/Shorts, optional alt text, reorder, cover, draft, dirty guard, preview, publish, conflict, unpublish, delete, watermark/protection panel');
      await context.close();
    }
  } finally { await browser.close(); }
}
server.close();
