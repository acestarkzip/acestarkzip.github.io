// Gallery v2.4: whole-photo display (cards, viewer, fullscreen) and no card UI over the photo.
// Isolated fixture API; never calls production. Usage: node .github/scripts/gallery-fit.browser.mjs <origin>  env: BROWSERS, CHROME_PATH
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
const origin = process.argv[2] || 'http://127.0.0.1:8765';
function png(w, h) { // solid PNG with exact pixel size
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let x = 0xffffffff; for (const v of b) x = crcT[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 90)]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}
const imgs = { wide: png(1800, 1132), tall: png(1080, 1920), pano: png(2560, 900) };
const P = (k) => ({ type: 'photo', src: '/api/gallery/media/' + k + '?v=1', thumb: '/api/gallery/media/' + k + '?variant=thumb&v=1', alt: { ko: k, en: k } });
const albums = [
  { id: 'a', title: { ko: '가로', en: 'Wide' }, date: '2026-12-18', category: 'simulation', cover: P('wide').thumb, media: [P('wide'), P('tall'), P('pano'), { type: 'youtube', id: 'abcdefghijk' }] },
  { id: 'b', title: { ko: '세로', en: 'Tall' }, date: '2026-12-17', category: 'robotics', cover: P('tall').thumb, media: [P('tall')] }
];
const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
const inside = (a, b, tol = 1) => a.top >= b.top - tol && a.bottom <= b.bottom + tol && a.left >= b.left - tol && a.right <= b.right + tol;
const overlap = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const [w, h, lang] of [[1440, 900, 'ko'], [1280, 650, 'en'], [820, 1180, 'ko'], [390, 844, 'en'], [844, 390, 'ko']]) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 900 });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.hostname === 'i.ytimg.com') return route.fulfill({ contentType: 'image/png', body: imgs.wide });
        if (u.hostname === 'www.youtube-nocookie.com') return route.fulfill({ contentType: 'text/html', body: '<html></html>' });
        if (u.origin !== origin) return route.abort();
        if (u.pathname === '/api/gallery/albums') return route.fulfill({ json: albums });
        if (u.pathname.startsWith('/api/gallery/media/')) return route.fulfill({ contentType: 'image/png', body: imgs[u.pathname.split('/').pop()] });
        if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
        return route.continue();
      });
      await page.goto(origin + (lang === 'ko' ? '/gallery/' : '/en/gallery/'));
      await page.waitForFunction(() => [...document.querySelectorAll('.gx-card-media img')].length === 2 && [...document.querySelectorAll('.gx-card-media img')].every((i) => i.complete && i.naturalWidth));
      // Cards: whole photo (contain), and category/date/open icon sit outside the photo box.
      const cards = await page.evaluate(() => [...document.querySelectorAll('.gallery-card')].map((c) => {
        const box = c.querySelector('.gx-card-media').getBoundingClientRect().toJSON(), img = c.querySelector('.gx-card-media img');
        return { box, fit: getComputedStyle(img).objectFit, ui: [...c.querySelectorAll('.gx-card-cat,.gx-card-open,.gx-card-date')].map((e) => e.getBoundingClientRect().toJSON()), overlay: c.querySelector('.gx-card-media .gx-card-top,.gx-card-media .gx-card-cat') !== null };
      }));
      for (const c of cards) {
        assert.equal(c.fit, 'contain'); assert.equal(c.overlay, false, 'no UI inside the photo box');
        assert.equal(c.ui.length, 3); for (const r of c.ui) assert.ok(!overlap(r, c.box), 'card UI overlaps the photo');
      }
      // Viewer: each photo fully visible at the default zoom (landscape, portrait, panorama).
      for (const k of [0, 1, 2]) {
        await page.goto(origin + (lang === 'ko' ? '/gallery/' : '/en/gallery/') + '?album=a&media=' + k);
        await page.waitForFunction(() => { const i = document.querySelector('#gallery-media img'); return i && i.complete && i.naturalWidth; });
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => ({ img: document.querySelector('#gallery-media img').getBoundingClientRect().toJSON(), media: document.querySelector('#gallery-media').getBoundingClientRect().toJSON(), vh: innerHeight, vw: innerWidth }));
        assert.ok(inside(m.img, m.media), name + ' ' + w + 'x' + h + ' photo ' + k + ' clipped: ' + JSON.stringify(m));
        assert.ok(m.img.bottom <= m.vh && m.img.right <= m.vw);
        const ratio = (m.img.right - m.img.left) / (m.img.bottom - m.img.top), want = [1800 / 1132, 1080 / 1920, 2560 / 900][k];
        assert.ok(Math.abs(ratio - want) / want < 0.02, 'aspect ratio kept');
      }
      // Zoom still works (pan bounds use the drawn size) and the YouTube item still renders.
      await page.goto(origin + '/gallery/?album=a&media=0');
      await page.locator('#gallery-media img').waitFor();
      if (w >= 761 && h > 600) { await page.locator('#gallery-zoom-in').click(); await page.waitForFunction(() => document.querySelector('#gallery-media').classList.contains('is-zoomed')); await page.keyboard.press('0'); }
      await page.keyboard.press('End');
      await page.locator('#gallery-media iframe').waitFor();
      // Fullscreen (where the engine allows it in automation): whole photo still visible.
      await page.goto(origin + '/gallery/?album=a&media=0');
      await page.locator('#gallery-media img').waitFor();
      let fs = null;
      if (await page.locator('#gallery-fullscreen').isVisible()) {
        await page.locator('#gallery-fullscreen').click(); // real user gesture
        const on = await page.waitForFunction(() => document.fullscreenElement === document.querySelector('#gallery-dialog .gx-viewer-frame'), null, { timeout: 3000 }).then(() => true, () => false);
        if (on) { await page.waitForTimeout(300); fs = await page.evaluate(() => ({ on: true, i: document.querySelector('#gallery-media img').getBoundingClientRect().toJSON(), m: document.querySelector('#gallery-media').getBoundingClientRect().toJSON(), vh: innerHeight })); await page.evaluate(() => document.exitFullscreen().catch(() => {})); }
      }
      if (fs && fs.on) assert.ok(inside(fs.i, fs.m), 'fullscreen clipped');
      // Fullscreen layout (the only CSS difference is the hidden footer), simulated where the API is unavailable to automation.
      const sim = await page.evaluate(async () => { const f = document.querySelector('.gx-viewer-foot'); f.style.display = 'none'; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = { i: document.querySelector('#gallery-media img').getBoundingClientRect().toJSON(), m: document.querySelector('#gallery-media').getBoundingClientRect().toJSON() }; f.style.display = ''; return r; });
      assert.ok(inside(sim.i, sim.m), 'fullscreen-layout clipped');
      assert.deepEqual(errors, []);
      console.log('PASS gallery fit ' + name + ' ' + w + 'x' + h + ' ' + lang + (fs && fs.on ? ' (fullscreen checked)' : ' (fullscreen layout simulated; real fullscreen API unavailable to automation)'));
      await context.close();
    }
    // Turning a phone: sideways fills the screen with the media, upright restores the title and captions.
    if (name === 'chromium') {
      const context = await browser.newContext({ viewport: { width: 390, height: 800 }, screen: { width: 390, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      const page = await context.newPage(), cdp = await context.newCDPSession(page);
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.hostname === 'www.youtube-nocookie.com') return route.fulfill({ contentType: 'text/html', body: '<html></html>' });
        if (u.hostname === 'i.ytimg.com') return route.fulfill({ contentType: 'image/png', body: imgs.wide });
        if (u.origin !== origin) return route.abort();
        if (u.pathname === '/api/gallery/albums') return route.fulfill({ json: albums });
        if (u.pathname.startsWith('/api/gallery/media/')) return route.fulfill({ contentType: 'image/png', body: imgs[u.pathname.split('/').pop()] });
        if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
        return route.continue();
      });
      const turn = async (side) => {
        const [width, height] = side ? [800, 360] : [390, 800];
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: side ? 'landscapePrimary' : 'portraitPrimary', angle: side ? 90 : 0 } });
        await page.waitForTimeout(500);
      };
      const look = () => page.evaluate(() => {
        const r = document.querySelector('#gallery-media img,#gallery-media iframe').getBoundingClientRect(), c = document.querySelector('#gallery-close').getBoundingClientRect(), d = document.querySelector('#gallery-dialog');
        return { open: d.open, immersive: d.classList.contains('gx-immersive'), full: !!document.fullscreenElement, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), title: document.querySelector('#gallery-title').offsetHeight > 0, close: c.width > 0 && c.right <= innerWidth && c.top >= 0 };
      });
      await turn(false);
      await page.goto(origin + '/gallery/');
      await page.locator('.gallery-card[data-album-id="a"]').first().tap();
      await page.waitForFunction(() => document.querySelector('#gallery-media img')?.naturalWidth);
      const upright = await look();
      assert.ok(upright.title && !upright.immersive);
      for (const k of [0, 1, 2, 3]) {
        if (k) { await page.locator('#gallery-next').tap(); await page.waitForTimeout(200); }
        const before = await look();
        await turn(true);
        const wide = await look();
        assert.ok(wide.immersive && !wide.title && wide.close && wide.top >= 0, JSON.stringify(wide));
        assert.ok(wide.h >= 359 || wide.w >= 799, 'media ' + k + ' does not fill the sideways screen: ' + JSON.stringify(wide));
        console.log('ROTATE gallery', k, JSON.stringify(wide));
        await turn(false);
        assert.deepEqual(await look(), before);
      }
      await turn(true);
      await page.locator('#gallery-close').tap();
      await page.waitForFunction(() => !document.querySelector('#gallery-dialog').open && !document.fullscreenElement);
      await page.locator('.gallery-card[data-album-id="a"]').first().tap();
      await page.waitForTimeout(500);
      assert.ok((await look()).immersive, 'opened sideways');
      await page.goBack();
      await page.waitForFunction(() => !document.querySelector('#gallery-dialog').open && !document.fullscreenElement);
      // Album opened by its own link (homepage cards): no touch on this page, and the viewport resizes before the turn event.
      const direct = await context.newPage(), session = await context.newCDPSession(direct);
      await direct.addInitScript(() => {
        let turning = false; window.asked = [];
        Element.prototype.requestFullscreen = function () { asked.push(turning); return Promise.reject(new TypeError('Permissions check failed')); };
        const add = ScreenOrientation.prototype.addEventListener;
        ScreenOrientation.prototype.addEventListener = function (type, run, ...rest) { return add.call(this, type, (e) => setTimeout(() => { turning = true; run.call(this, e); turning = false; }, 100), ...rest); };
      });
      const metrics = (side) => session.send('Emulation.setDeviceMetricsOverride', { width: side ? 800 : 390, height: side ? 360 : 800, screenWidth: side ? 800 : 390, screenHeight: side ? 360 : 800, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: side ? 'landscapePrimary' : 'portraitPrimary', angle: side ? 90 : 0 } });
      await metrics(false);
      await direct.goto(origin + '/gallery/?album=a&media=0');
      await direct.waitForFunction(() => document.querySelector('#gallery-dialog').open);
      await metrics(true);
      await direct.waitForTimeout(600);
      assert.ok(await direct.evaluate(() => asked.includes(true)), 'full screen must be requested during the turn itself');
      const asked = await direct.evaluate(() => asked.length);
      await direct.locator('#gallery-next').tap();
      assert.ok(await direct.evaluate((n) => asked.length > n, asked), 'a touch hides the bars when the turn could not');
      await context.close();
    }
  } finally { await browser.close(); }
}
