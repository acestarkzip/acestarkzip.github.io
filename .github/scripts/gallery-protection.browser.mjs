// Public gallery image-protection regression (isolated fixture API; never calls production).
// Usage: node .github/scripts/gallery-protection.browser.mjs <origin>   env: BROWSERS, CHROME_PATH, PHOTO
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const origin = process.argv[2] || 'http://127.0.0.1:8765';
const photoBuf = readFileSync(process.env.PHOTO || '/tmp/gallery-fixture/photo.png');
const L = (ko, en) => ({ ko, en });
const id = '11111111-2222-4333-8444-555555555555';
const photo = { type: 'photo', thirdParty: true, src: '/api/gallery/media/' + id + '?v=wm1.br.60.130', thumb: '/api/gallery/media/' + id + '?variant=thumb&v=wm1.br.60.130', alt: L('사진', 'Photo') };
const albums = [
  { id: 'a', title: L('사진 앨범', 'Photo album'), date: '2026-12-18', category: 'simulation', cover: photo.thumb, media: [photo, { type: 'video', src: '/api/gallery/media/video' }, { type: 'youtube', id: 'abcdefghijk' }] },
  { id: 'b', title: L('영상 앨범', 'Video album'), date: '2026-12-17', category: 'events', media: [{ type: 'youtube', id: 'bcdefghijkl' }] }
];
const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const [lang, protect] of [['ko', true], ['en', true], ['ko', false]]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
      const page = await context.newPage(), requested = [], errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.hostname === 'i.ytimg.com') return route.fulfill({ contentType: 'image/png', body: photoBuf });
        if (u.hostname === 'www.youtube-nocookie.com') return route.fulfill({ contentType: 'text/html', body: '<html></html>' });
        if (u.origin !== origin) return route.abort();
        if (u.pathname.startsWith('/api/gallery/media/')) { requested.push(u.pathname + u.search); return u.pathname.endsWith('/video') ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ contentType: 'image/png', body: photoBuf }); }
        if (u.pathname === '/api/gallery/albums') return route.fulfill({ json: albums });
        if (u.pathname === '/api/gallery/config') return route.fulfill({ json: { protect: { enabled: protect, contextmenu: true, longpress: true, drag: true, hotlink: true }, originals: 'private', watermark: 'composited' } });
        if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
        return route.continue();
      });
      await page.goto(origin + (lang === 'ko' ? '/gallery/' : '/en/gallery/'));
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 2);
      if (protect) await page.waitForFunction(() => document.documentElement.classList.contains('gx-protect-callout'));
      else await page.waitForTimeout(400);
      const fire = (sel, type) => page.locator(sel).first().evaluate((el, t) => { const e = new MouseEvent(t, { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; }, type);
      const photoCover = '.gallery-card[data-album-id="a"] img', ytCover = '.gallery-card[data-album-id="b"] img';
      await page.locator(photoCover).waitFor();
      assert.equal(await page.locator(photoCover).getAttribute('src'), origin + photo.thumb, 'card uses the watermarked thumbnail copy');
      assert.equal(await page.locator(photoCover).getAttribute('data-gx-protect'), '1');
      assert.equal(await page.locator(ytCover).getAttribute('data-gx-protect'), null, 'YouTube thumbnails are not restricted');
      assert.equal(await fire(photoCover, 'contextmenu'), protect);
      assert.equal(await fire(ytCover, 'contextmenu'), false);
      // Long-press save sheet suppression: -webkit-touch-callout is iOS-only (not computable in desktop engines), so assert the rule applies.
      assert.equal(await page.locator(photoCover).evaluate((el) => el.matches('.gx-protect-callout img[data-gx-protect]')), protect);
      assert.equal(await page.locator(photoCover).evaluate((el) => { const cs = getComputedStyle(el); return (cs.userSelect || cs.webkitUserSelect) === 'none'; }), protect);
      // In-app WebViews pick their native "save image" menu from the element under the finger:
      // with protection on, a press on any photo surface must land on the transparent shield, not the <img>.
      const hit = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t ? (t.classList.contains('gx-shield') ? 'shield' : t.tagName.toLowerCase()) : null; });
      assert.equal(await hit(photoCover), protect ? 'shield' : 'img', 'card hit target');
      assert.notEqual(await hit(ytCover), 'shield', 'YouTube cover has no shield');
      assert.equal(await page.locator('.gx-shield').first().evaluate((el) => getComputedStyle(el).webkitTouchCallout ?? 'none'), 'none');
      // Viewer: photo (display copy) protected; thumbnails strip uses thumb copies; video/YouTube untouched.
      await page.locator('.gallery-card[data-album-id="a"]').click();
      const stageImg = '#gallery-media img';
      await page.locator(stageImg).waitFor();
      assert.equal(await page.locator(stageImg).getAttribute('src'), origin + photo.src);
      assert.match(await page.locator('#gallery-caption .gx-rights-note').innerText(), lang === 'ko' ? /외부 저작물/ : /Third-party content/);
      assert.equal(await hit(stageImg), protect ? 'shield' : 'img', 'viewer hit target');
      await page.waitForFunction(() => [...document.querySelectorAll('#gallery-thumbs img')].some((i) => i.src && i.complete));
      assert.equal(await hit('#gallery-thumbs .gx-thumb[aria-current="true"] img'), protect ? 'shield' : 'img', 'thumbnail hit target');
      // Gestures still reach the viewer through the shield: double-click zoom, Escape-free reset, swipe to the next item.
      const box = await page.locator('#gallery-media').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await page.mouse.dblclick(cx, cy);
      await page.waitForFunction(() => document.querySelector('#gallery-media').classList.contains('is-zoomed'));
      await page.keyboard.press('0');
      await page.waitForFunction(() => !document.querySelector('#gallery-media').classList.contains('is-zoomed'));
      assert.equal(await fire(stageImg, 'contextmenu'), protect);
      assert.equal(await page.locator(stageImg).evaluate((el) => { const e = new DragEvent('dragstart', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; }), true); // stage always blocked native drag (pre-existing gesture handling)
      await page.waitForFunction(() => [...document.querySelectorAll('#gallery-thumbs img')].some((i) => i.src));
      assert.ok(requested.some((r) => r.includes('variant=thumb')), 'thumbnail copy requested');
      assert.ok(!requested.some((r) => /^\/api\/gallery\/media\/[0-9a-f-]{36}$/.test(r)), 'unversioned original-style URL never requested');
      await page.keyboard.press('ArrowRight');
      await page.locator('#gallery-media video').waitFor();
      // Self-hosted video follows the same setting as photos: native save/cast/PiP paths off, and with protection on
      // a shield covers the whole picture (in-app WebViews) with our own controls replacing the native ones.
      const vid = '#gallery-media video';
      assert.equal(await page.locator(vid).getAttribute('data-gx-protect'), '1');
      assert.match(await page.locator(vid).getAttribute('controlslist'), /nodownload/);
      assert.equal(await page.locator(vid).evaluate((v) => v.disablePictureInPicture === true || !('disablePictureInPicture' in v)), true);
      assert.equal(await page.locator(vid).evaluate((v) => v.controls), !protect, 'native controls only without protection');
      assert.equal(await fire(vid, 'contextmenu'), protect);
      assert.equal(await page.locator(vid).evaluate((el) => el.matches('.gx-protect-callout video[data-gx-protect]')), protect);
      assert.equal(await page.locator('#gallery-media .gx-vguard:not(.is-open)').count(), protect ? 1 : 0);
      // The photo watermark lockup (logo + brand title) rides on the video either way, never catching input.
      assert.equal(await page.locator('#gallery-media .gx-vmark img').getAttribute('src'), '/images/optimized/sss-robotics-logo.webp');
      assert.equal(await page.locator('#gallery-media .gx-vmark-name').innerText(), 'S급로봇연구소');
      assert.equal(await page.locator('#gallery-media .gx-vmark').evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
      if (protect) {
        assert.equal(await hit(vid), 'shield', 'video hit target');
        assert.equal(await fire('#gallery-media .gx-vshield', 'contextmenu'), true);
        assert.equal(await page.locator('#gallery-media .gx-vbar .gx-vplay').count(), 1);
        // Full screen keeps the shield: real Fullscreen on the viewer, or the immersive fallback (iPhone / refused API).
        await page.locator('#gallery-media .gx-vfull').click();
        await page.waitForFunction(() => document.fullscreenElement === document.querySelector('#gallery-dialog .gx-viewer-frame') || document.querySelector('#gallery-dialog').classList.contains('gx-immersive'));
        assert.equal(await page.locator('#gallery-media .gx-vguard:not(.is-open)').count(), 1, 'shield survives full screen');
        await page.locator('#gallery-media .gx-vfull').click();
        await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('#gallery-dialog').classList.contains('gx-immersive'));
      } else assert.equal(await hit(vid), 'video');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !location.search.includes('album=')); // close leaves through the viewer's history entry
      // (viewer rights note for third-party photos was asserted on open below)
      const rights = await page.locator('.gallery-footer .gx-rights').innerText();
      assert.equal(rights.trim(), "© 2026 SSS Robotics. All rights reserved.");
      assert.equal(await page.locator(".gallery-footer a").count(), 0, "redundant footer homepage link removed");
      assert.deepEqual(errors, []);
      // Homepage gallery cards use the 960px watermarked thumbnail copy, never the display/original URL.
      // WebKit applies the homepage CSP upgrade-insecure-requests even on http loopback, so this check runs in Chromium/Firefox.
      if (protect && name !== 'webkit') {
        await page.goto(origin + (lang === 'ko' ? '/' : '/en/'));
        const card = page.locator('#home-gallery-track .sss-gallery-photo-card:not([data-loop-copy]) img').first();
        await card.waitFor({ state: 'attached', timeout: 20000 });
        // The HTML already holds the last synced cards; wait until the live fixture data replaces them.
        await page.waitForFunction((src) => document.querySelector('#home-gallery-track .sss-gallery-photo-card:not([data-loop-copy]) img')?.src === src, origin + photo.thumb, { timeout: 20000 });
        assert.equal(await card.getAttribute('src'), origin + photo.thumb);
        assert.equal(await card.getAttribute('loading'), 'lazy');
        await page.waitForFunction(() => document.querySelector('#home-gallery-track .sss-gallery-photo-card .sss-gallery-shield'));
        // The shield covers the whole photo and stacks above it (page-level hit tests vary with the carousel position).
        const cover = await card.evaluate((img) => { const sh = img.parentElement.querySelector('.sss-gallery-shield'), a = img.getBoundingClientRect(), b = sh.getBoundingClientRect(), cs = getComputedStyle(sh);
          return { covers: b.left <= a.left + 1 && b.top <= a.top + 1 && b.right >= a.right - 1 && b.bottom >= a.bottom - 1, pos: cs.position, z: cs.zIndex, after: !!(img.compareDocumentPosition(sh) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
        assert.deepEqual(cover, { covers: true, pos: 'absolute', z: '1', after: true }, 'homepage card shield');
      }
      console.log('PASS gallery protection ' + name + ' ' + lang + ' protect=' + protect);
      await context.close();
    }
  } finally { await browser.close(); }
}
