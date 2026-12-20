/* Gallery watermark & image protection: admin API, public Worker and D1 migration (real SQLite). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { createD1, createR2 } from './test-d1.mjs';
const load = async p => import('data:text/javascript;base64,' + Buffer.from(await readFile(new URL(p, import.meta.url))).toString('base64'));
const { default: admin } = await load('./admin-worker.js'), { default: pub } = await load('./gallery-public-worker.js');
const origin = 'https://admin.example.test', site = 'https://www.sssrobotics.com', route = '/api/admin/gallery/';
const owner = { access: { getIdentity: async () => ({ email: 'owner@example.test' }) } };
const sha = b => createHash('sha256').update(b).digest('hex');
const webp = tag => { const b = new Uint8Array(32); b.set([82, 73, 70, 70], 0); b.set([87, 69, 66, 80], 8); b.set(new TextEncoder().encode(tag).slice(0, 16), 16); return b; };

function setup() {
  const env = { ADMIN_EMAIL: 'owner@example.test', GALLERY_DB: createD1(), GALLERY_MEDIA: createR2() };
  const req = (path, method = 'GET', body, headers = {}) => new Request(origin + path, { method, ...(body === undefined ? {} : { body }), headers: { ...(method === 'GET' ? {} : { Origin: origin, 'X-Gallery-Request': '1', 'Content-Type': 'application/json' }), ...headers } });
  const call = (path, method = 'GET', data, headers) => admin.fetch(req(route + path, method, data === undefined ? undefined : typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data), headers), env, owner);
  const read = (path, headers = {}) => pub.fetch(new Request(site + path, { headers }), env, {});
  return { env, req, call, read };
}
async function seed(t, { publish = true } = {}) {
  const jpg = new Uint8Array([255, 216, 255, 224, ...Array.from({ length: 60 }, (_, i) => i)]);
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...Array.from({ length: 40 }, (_, i) => 255 - i)]);
  const up = async (b, type) => (await (await t.call('upload', 'POST', b, { 'Content-Type': type })).json()).assetId;
  const a1 = await up(jpg, 'image/jpeg'), a2 = await up(png, 'image/png');
  const body = { title: { ko: '연구', en: 'Research' }, date: '2026-12-18', category: 'simulation', status: publish ? 'published' : 'draft', coverIndex: 0,
    media: [{ type: 'photo', assetId: a1, alt: { ko: '사진1', en: 'Photo 1' }, caption: { ko: '사진 설명 1', en: 'Photo description 1' } }, { type: 'photo', assetId: a2, alt: { ko: '사진2', en: 'Photo 2' }, caption: { ko: '사진 설명 2', en: 'Photo description 2' } }, { type: 'youtube', url: 'https://youtu.be/abcdefghijk', caption: { ko: '영상 설명', en: 'Video description' } }] };
  const r = await t.call('albums', 'POST', body); assert.equal(r.status, 201);
  const { id } = await r.json();
  return { a1, a2, album: id, jpg, png, body };
}
const state = async t => (await t.call('protection')).json();
const putVariant = (t, id, variant, fp, bytes = webp(variant + fp), type = 'image/webp') => t.call('variants/' + id + '/' + variant + '?fp=' + encodeURIComponent(fp) + '&w=1280&h=720', 'PUT', bytes, { 'Content-Type': type });

test('D1 migration 0002 is additive, idempotent and leaves gallery_assets / gallery_albums untouched', async () => {
  const db = createD1(['0001_gallery.sql']);
  db.raw.exec("INSERT INTO gallery_assets(id,mime,bytes) VALUES('00000000-0000-4000-8000-000000000001','image/jpeg',10)");
  db.raw.exec("INSERT INTO gallery_albums(id,status,payload) VALUES('00000000-0000-4000-8000-000000000002','published','{\"media\":[]}')");
  const before = JSON.stringify([db.raw.prepare('SELECT * FROM gallery_assets').all(), db.raw.prepare('SELECT * FROM gallery_albums').all()]);
  const sql = await readFile(new URL('./gallery-migrations/0002_gallery_watermark_protection.sql', import.meta.url), 'utf8');
  db.raw.exec(sql); db.raw.exec(sql);
  assert.equal(JSON.stringify([db.raw.prepare('SELECT * FROM gallery_assets').all(), db.raw.prepare('SELECT * FROM gallery_albums').all()]), before);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /\b(DROP|DELETE|UPDATE|ALTER|INSERT)\b/i);
  assert.throws(() => db.raw.exec("INSERT INTO gallery_public_variants(asset_id,variant,r2_key,mime,bytes,fingerprint) VALUES('x','display','x','image/webp',1,'f')"));
});

test('admin protection API requires Access identity and same-origin writes', async () => {
  const t = setup();
  for (const path of [route + 'protection', route + 'original/00000000-0000-4000-8000-000000000000', route + 'brand/logo']) {
    assert.equal((await admin.fetch(t.req(path), t.env, {})).status, 403);
    assert.equal((await admin.fetch(t.req(path), t.env, { access: { getIdentity: async () => ({ email: 'visitor@example.test' }) } })).status, 403);
  }
  assert.equal((await admin.fetch(t.req(route + 'protection/global', 'PUT', '{}', { Origin: 'https://evil.test' }), t.env, owner)).status, 403);
  assert.equal((await admin.fetch(t.req(route + 'protection/global', 'PUT', '{}', { 'X-Gallery-Request': '0' }), t.env, owner)).status, 403);
});

test('settings: defaults, strict validation (range/type/injection) and optimistic revision', async () => {
  const t = setup(); await seed(t);
  const s = await state(t);
  assert.deepEqual(s.global.watermark, { enabled: true, opacity: 60, scale: 130, position: 'br', thumb: true, viewer: true, fullscreen: true });
  assert.deepEqual(s.global.protect, { enabled: true, contextmenu: true, longpress: true, drag: true, hotlink: true });
  for (const bad of [{ opacity: 5 }, { opacity: 101 }, { opacity: '60' }, { opacity: 60.5 }, { scale: 49 }, { scale: 201 }, { position: 'center' }, { position: 'br;background:url(//evil)' }, { enabled: 'yes' }, { thumb: 1 }])
    assert.equal((await t.call('protection/global', 'PUT', { watermark: bad, revision: 0 })).status, 400, JSON.stringify(bad));
  assert.equal((await t.call('protection/global', 'PUT', { protect: { hotlink: 'off' }, revision: 0 })).status, 400);
  assert.equal((await t.call('protection/global', 'PUT', { watermark: [], revision: 0 })).status, 400);
  assert.equal((await t.call('protection/global', 'PUT', { revision: -1 })).status, 400);
  assert.equal((await t.call('protection/global', 'PUT', '{bad json')).status, 400);
  const ok = await t.call('protection/global', 'PUT', { watermark: { opacity: 80, position: 'tl' }, revision: 0 }); assert.equal(ok.status, 200);
  assert.equal((await ok.json()).revision, 1);
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { opacity: 70 }, revision: 0 })).status, 409);
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { opacity: 70 }, revision: 5 })).status, 409);
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { opacity: 70 }, revision: 1 })).status, 200);
  const after = await state(t); assert.equal(after.global.watermark.opacity, 70); assert.equal(after.global.watermark.position, 'br'); assert.equal(after.revision, 2);
  // overrides: unknown target and bad modes are rejected
  assert.equal((await t.call('protection/album/00000000-0000-4000-8000-000000000000', 'PUT', { mode: 'inherit' })).status, 404);
  assert.equal((await t.call('protection/album/not-a-uuid', 'PUT', { mode: 'inherit' })).status, 404);
  assert.equal((await t.call('protection/album/' + (await state(t)).photos[0].albumId, 'PUT', { mode: 'exclude' })).status, 400);
});

test('precedence photo > album > gallery, exclusion for third-party material, fingerprints track settings', async () => {
  const t = setup(); const { a1, a2, album } = await seed(t);
  let s = await state(t); const p = id => s.photos.find(x => x.assetId === id);
  assert.equal(s.photos.length, 2); assert.equal(p(a1).want.display, 'wm2.br.60.130'); assert.equal(p(a1).want.thumb, 'wm2.br.60.130');
  assert.equal((await t.call('protection/album/' + album, 'PUT', { mode: 'custom', position: 'bl', opacity: 40 })).status, 200);
  assert.equal((await t.call('protection/asset/' + a2, 'PUT', { mode: 'custom', scale: 90 })).status, 200);
  s = await state(t);
  assert.equal(p(a1).want.display, 'wm2.bl.40.130'); assert.equal(p(a1).effective.source, 'album');
  assert.equal(p(a2).want.display, 'wm2.bl.40.90'); assert.equal(p(a2).effective.source, 'photo');
  assert.equal((await t.call('protection/asset/' + a2, 'PUT', { mode: 'exclude' })).status, 200);
  s = await state(t); assert.equal(p(a2).want.display, 'wm2.off'); assert.equal(p(a2).effective.source, 'excluded');
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { thumb: false }, revision: 0 })).status, 200);
  s = await state(t); assert.equal(p(a1).want.thumb, 'wm2.off'); assert.equal(p(a1).want.display, 'wm2.bl.40.130');
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { thumb: true, viewer: false, fullscreen: false }, revision: 1 })).status, 200);
  s = await state(t); assert.equal(p(a1).want.display, 'wm2.off');
  assert.equal((await t.call('protection/album/' + album, 'PUT', { mode: 'inherit' })).status, 200);
  assert.equal((await t.call('protection/asset/' + a2, 'PUT', { mode: 'inherit' })).status, 200);
  s = await state(t); assert.deepEqual(s.albums, {}); assert.deepEqual(s.assets, {});
});

test('public copies: originals are byte-identical (SHA-256) before/after and never written, read or served publicly', async () => {
  const t = setup(); const { a1, a2, jpg, png } = await seed(t);
  const bucket = t.env.GALLERY_MEDIA, origHash = { [a1]: sha(bucket.objects.get(a1)), [a2]: sha(bucket.objects.get(a2)) };
  assert.equal(origHash[a1], sha(jpg)); assert.equal(origHash[a2], sha(png));
  const writesBefore = bucket.writes.length;
  // stale fingerprint, wrong type and bad signature are refused
  assert.equal((await putVariant(t, a1, 'display', 'wm2.tl.10.50')).status, 409);
  assert.equal((await putVariant(t, a1, 'display', 'wm2.br.60.130', jpg, 'image/png')).status, 415);
  assert.equal((await putVariant(t, a1, 'display', 'wm2.br.60.130', new Uint8Array([1, 2, 3]))).status, 415);
  assert.equal((await putVariant(t, a1, 'huge', 'wm2.br.60.130')).status, 404);
  for (const id of [a1, a2]) for (const v of ['display', 'thumb']) assert.equal((await putVariant(t, id, v, 'wm2.br.60.130')).status, 201);
  // settings change → regenerate → old public copy removed, original untouched
  assert.equal((await t.call('protection/global', 'PUT', { watermark: { position: 'tr' }, revision: 0 })).status, 200);
  assert.equal((await putVariant(t, a1, 'display', 'wm2.tr.60.130')).status, 201);
  assert.ok(!bucket.objects.has('public/' + a1 + '/display.wm2.br.60.130.webp'));
  assert.ok(bucket.objects.has('public/' + a1 + '/display.wm2.tr.60.130.webp'));
  for (const key of bucket.writes.slice(writesBefore)) assert.match(key, /^(delete:)?public\//, 'only public/ keys may be written: ' + key);
  assert.equal(sha(bucket.objects.get(a1)), origHash[a1]); assert.equal(sha(bucket.objects.get(a2)), origHash[a2]);
  assert.deepEqual(t.env.GALLERY_DB.raw.prepare('SELECT id,mime,bytes FROM gallery_assets ORDER BY id').all().map(x => ({ ...x })), [{ id: a1, mime: 'image/jpeg', bytes: jpg.length }, { id: a2, mime: 'image/png', bytes: png.length }].sort((x, y) => x.id.localeCompare(y.id)));

  // public album JSON exposes only versioned public-copy URLs
  const albums = await (await t.read('/api/gallery/albums')).json(), text = JSON.stringify(albums);
  assert.equal(albums[0].media.length, 3);
  assert.equal(albums[0].media[0].src, '/api/gallery/media/' + a1 + '?v=wm2.tr.60.130');
  assert.equal(albums[0].media[0].thumb, '/api/gallery/media/' + a1 + '?variant=thumb&v=wm2.br.60.130');
  assert.equal(albums[0].cover, albums[0].media[0].thumb);
  assert.doesNotMatch(text, /assetId|original|public\//);
  // every public byte stream differs from the originals
  for (const url of [albums[0].media[0].src, albums[0].media[0].thumb, albums[0].media[1].src, '/api/gallery/media/' + a1, '/api/gallery/media/' + a2 + '?variant=thumb']) {
    const r = await t.read(url); assert.equal(r.status, 200, url);
    const body = new Uint8Array(await r.arrayBuffer()); assert.equal(r.headers.get('content-type'), 'image/webp');
    assert.notEqual(sha(body), origHash[a1]); assert.notEqual(sha(body), origHash[a2]);
    assert.match(r.headers.get('content-disposition'), /^inline; filename="sssrobotics-/);
    assert.equal(r.headers.get('cross-origin-resource-policy'), 'same-origin');
  }
  const cur = await t.read(albums[0].media[0].src); assert.equal(cur.headers.get('cache-control'), 'private, max-age=31536000, immutable');
  const old = await t.read('/api/gallery/media/' + a1 + '?v=wm2.br.60.130'); assert.equal(old.headers.get('cache-control'), 'private, max-age=300');
  const ranged = await t.read(albums[0].media[0].src, { Range: 'bytes=0-3' }); assert.equal(ranged.status, 200); // images: whole public copy, no byte-range probing of anything else
  const head = await pub.fetch(new Request(site + albums[0].media[0].src, { method: 'HEAD' }), t.env, {}); assert.equal(head.status, 200); assert.equal(head.headers.get('content-length'), '32');
  assert.equal(sha(bucket.objects.get(a1)), origHash[a1]);
});

test('photos without a public copy are hidden; drafts/unpublished stay private; admin-only original download', async () => {
  const t = setup(); const { a1, a2, album, body, jpg } = await seed(t);
  assert.equal((await putVariant(t, a1, 'display', 'wm2.br.60.130')).status, 201);
  let albums = await (await t.read('/api/gallery/albums')).json();
  assert.equal(albums[0].media.filter(m => m.type === 'photo').length, 1);
  assert.equal(albums[0].media[0].thumb, albums[0].media[0].src); // no thumb yet → display copy
  assert.equal((await t.read('/api/gallery/media/' + a2)).status, 404);
  // unpublish → public copy no longer served
  assert.equal((await t.call('albums/' + album, 'PUT', { ...body, status: 'draft', revision: 1 })).status, 200);
  assert.equal((await t.read('/api/gallery/media/' + a1 + '?v=wm2.br.60.130')).status, 404);
  assert.deepEqual(await (await t.read('/api/gallery/albums')).json(), []);
  // admin original: exact bytes, attachment on request, never cached
  const o = await t.call('original/' + a1 + '?download=1'); assert.equal(o.status, 200);
  assert.equal(sha(new Uint8Array(await o.arrayBuffer())), sha(jpg));
  assert.match(o.headers.get('content-disposition'), /^attachment; filename="sssrobotics-original-/); assert.equal(o.headers.get('cache-control'), 'private, no-store');
  assert.match((await t.call('original/' + a1)).headers.get('content-disposition'), /^inline/);
  assert.equal((await t.call('original/not-a-uuid')).status, 404);
  const pv = await t.call('variants/' + a1 + '/display'); assert.equal(pv.status, 200); assert.equal(pv.headers.get('cache-control'), 'private, no-store');
  assert.equal((await t.call('variants/' + a2 + '/display')).status, 404);
});

test('hotlink protection, admin toggle, config endpoint and best-effort rate limit', async () => {
  const t = setup(); const { a1 } = await seed(t);
  await putVariant(t, a1, 'display', 'wm2.br.60.130');
  const url = '/api/gallery/media/' + a1 + '?v=wm2.br.60.130';
  assert.equal((await t.read(url)).status, 200);
  assert.equal((await t.read(url, { Referer: 'https://www.sssrobotics.com/gallery/' })).status, 200);
  assert.equal((await t.read(url, { 'Sec-Fetch-Site': 'same-origin' })).status, 200);
  assert.equal((await t.read(url, { Referer: 'https://evil.example/page' })).status, 403);
  assert.equal((await t.read(url, { Referer: 'https://www.sssrobotics.com.evil.example/' })).status, 403);
  assert.equal((await t.read(url, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  const cfg = await (await t.read('/api/gallery/config')).json();
  assert.deepEqual(cfg, { protect: { enabled: true, contextmenu: true, longpress: true, drag: true, hotlink: true }, originals: 'private', watermark: 'composited' });
  // a fresh binding (new isolate cache) sees the disabled toggle
  const t2 = setup(); const s2 = await seed(t2); await putVariant(t2, s2.a1, 'display', 'wm2.br.60.130');
  assert.equal((await t2.call('protection/global', 'PUT', { protect: { hotlink: false, contextmenu: false }, revision: 0 })).status, 200);
  assert.equal((await t2.read('/api/gallery/media/' + s2.a1 + '?v=wm2.br.60.130', { Referer: 'https://evil.example/' })).status, 200);
  assert.equal((await (await t2.read('/api/gallery/config')).json()).protect.contextmenu, false);
  // rate limit (per IP)
  let last; for (let i = 0; i < 601; i++) last = await t.read(url, { 'CF-Connecting-IP': '203.0.113.9' });
  assert.equal(last.status, 429); assert.equal(last.headers.get('retry-after'), '60');
  assert.equal((await t.read(url, { 'CF-Connecting-IP': '203.0.113.10' })).status, 200);
});

test('missing migration fails closed (no originals), videos unaffected, brand logo proxy, admin page wiring', async () => {
  const env = { ADMIN_EMAIL: 'owner@example.test', GALLERY_DB: createD1(['0001_gallery.sql']), GALLERY_MEDIA: createR2() };
  const jpg = new Uint8Array([255, 216, 255, 0, 1, 2]);
  const up = await admin.fetch(new Request(origin + route + 'upload', { method: 'POST', body: jpg, headers: { Origin: origin, 'X-Gallery-Request': '1', 'Content-Type': 'image/jpeg' } }), env, owner);
  const { assetId } = await up.json();
  const r = await admin.fetch(new Request(origin + route + 'albums', { method: 'POST', body: JSON.stringify({ title: { ko: 'a', en: 'a' }, date: '2026-12-18', category: 'events', status: 'published', media: [{ type: 'photo', assetId, alt: { ko: 'a', en: 'a' }, caption: { ko: '설명', en: 'Description' } }] }), headers: { Origin: origin, 'X-Gallery-Request': '1', 'Content-Type': 'application/json' } }), env, owner);
  assert.equal(r.status, 201);
  assert.deepEqual((await (await pub.fetch(new Request(site + '/api/gallery/albums'), env, {})).json())[0].media, []);
  const m = await pub.fetch(new Request(site + '/api/gallery/media/' + assetId), env, {}); assert.equal(m.status, 404);
  assert.equal((await pub.fetch(new Request(site + '/api/gallery/config'), env, {})).status, 200);
  // brand logo proxy (official header logo, same-origin for canvas)
  const realFetch = globalThis.fetch; let asked;
  globalThis.fetch = async u => { asked = String(u); return new Response(new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]), { headers: { 'Content-Type': 'image/webp' } }); };
  try {
    const t = setup(); const logo = await t.call('brand/logo');
    assert.equal(logo.status, 200); assert.equal(asked, 'https://www.sssrobotics.com/images/optimized/sss-robotics-logo.webp'); assert.equal(logo.headers.get('content-type'), 'image/webp');
  } finally { globalThis.fetch = realFetch; }
  // admin page: panel present, embedded brand font allowed, scripts parse
  const t = setup(); const page = await admin.fetch(t.req('/admin/gallery'), t.env, owner); const html = await page.text();
  assert.match(page.headers.get('content-security-policy'), /font-src data:/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /script-src[^;]*https?:/);
  for (const id of ['wmPanel', 'wmEnabled', 'wmOpacity', 'wmScale', 'wmPosition', 'wmThumb', 'wmViewer', 'wmFullscreen', 'pEnabled', 'pContext', 'pLongpress', 'pDrag', 'pHotlink', 'wmSave', 'wmReset', 'wmStage', 'wmGenerate', 'wmHash', 'wmAlbum', 'wmPhotos']) assert.match(html, new RegExp('id="' + id + '"'), id);
  assert.match(html, /@font-face\{font-family:SSSBrand;src:url\(data:font\/woff2;base64,/);
  assert.match(html, /gallery:saved/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]; assert.equal(scripts.length, 2); for (const [, s] of scripts) new Script(s);
});

test('edge cache never outlives unpublish; third-party photos carry a rights flag', async () => {
  const store = new Map();
  globalThis.caches = { default: { async match(r) { const x = store.get(r.url); return x ? x.clone() : undefined; }, async put(r, res) { store.set(r.url, res.clone()); } } };
  try {
    const t = setup(); const { a1, a2, album, body } = await seed(t);
    for (const id of [a1, a2]) await putVariant(t, id, 'display', 'wm2.br.60.130');
    assert.equal((await t.call('protection/asset/' + a2, 'PUT', { mode: 'exclude' })).status, 200);
    await putVariant(t, a2, 'display', 'wm2.off');
    const albums = await (await t.read('/api/gallery/albums')).json();
    assert.equal(albums[0].media[0].thirdParty, undefined); assert.equal(albums[0].media[1].thirdParty, true);
    const url = albums[0].media[0].src;
    assert.equal((await t.read(url)).status, 200); assert.equal([...store.keys()].filter((k) => k.includes('/api/gallery/media/')).length, 1);
    const hit = await t.read(url); assert.equal(hit.status, 200); assert.equal(hit.headers.get('cache-control'), 'private, max-age=31536000, immutable');
    assert.equal((await t.read(url, { Referer: 'https://evil.example/' })).status, 403, 'hotlink check also applies to cached copies');
    assert.equal((await t.call('albums/' + album, 'PUT', { ...body, status: 'draft', revision: 1 })).status, 200);
    assert.equal((await t.read(url)).status, 404, 'cached copy must not be served after unpublish');
  } finally { delete globalThis.caches; }
});

test('video posters: one watermarked thumb per video, served like a photo variant; album list and video bytes are cacheable', async () => {
  const store = new Map();
  globalThis.caches = { default: { async match(r) { const x = store.get(r.url); return x ? x.clone() : undefined; }, async put(r, res) { store.set(r.url, res.clone()); } } };
  try {
    const t = setup();
    const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, ...Array.from({ length: 56 }, (_, i) => i)]);
    const vid = (await (await t.call('upload', 'POST', mp4, { 'Content-Type': 'video/mp4' })).json()).assetId;
    const r = await t.call('albums', 'POST', { title: { ko: '영상', en: 'Video' }, date: '2026-12-18', category: 'simulation', status: 'published', coverIndex: 0, media: [{ type: 'video', assetId: vid, caption: { ko: '설명', en: 'Caption' } }] });
    assert.equal(r.status, 201);
    const s = await state(t);
    assert.equal(s.videos.length, 1); assert.equal(s.videos[0].assetId, vid); assert.equal(s.videos[0].have.thumb, null);
    const fp = s.videos[0].want.thumb;
    assert.equal((await putVariant(t, vid, 'display', fp)).status, 404, 'a video has no display variant');
    assert.equal((await putVariant(t, vid, 'thumb', 'stale')).status, 409);
    assert.equal((await putVariant(t, vid, 'thumb', fp)).status, 201);
    assert.equal((await state(t)).videos[0].have.thumb.fingerprint, fp);
    const list = await t.read('/api/gallery/albums');
    assert.match(list.headers.get('cache-control'), /^public, max-age=60/);
    const [album] = await list.json();
    const m = album.media[0];
    assert.equal(m.assetId, undefined); assert.equal(m.src, '/api/gallery/media/' + vid);
    assert.equal(m.poster, '/api/gallery/media/' + vid + '?variant=thumb&v=' + encodeURIComponent(fp));
    const poster = await t.read(m.poster);
    assert.equal(poster.status, 200); assert.equal(poster.headers.get('content-type'), 'image/webp');
    assert.equal(poster.headers.get('cache-control'), 'private, max-age=31536000, immutable');
    const clip = await t.read(m.src, { Range: 'bytes=0-9' });
    assert.equal(clip.status, 206); assert.equal(clip.headers.get('content-type'), 'video/mp4');
    assert.equal(clip.headers.get('cache-control'), 'private, max-age=86400');
    assert.ok(store.has(site + '/api/gallery/albums'), 'album list has an edge copy');
  } finally { delete globalThis.caches; }
});
