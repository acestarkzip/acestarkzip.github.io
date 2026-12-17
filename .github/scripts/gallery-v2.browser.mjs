// Public gallery v2 interaction regression (isolated fixture API; never calls production).
// Usage: node .github/scripts/gallery-v2.browser.mjs <origin>   env: BROWSERS, CHROME_PATH, PHOTO, VIDEO
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const origin = process.argv[2] || 'http://127.0.0.1:8765';
const photoBuf = readFileSync(process.env.PHOTO || '/tmp/gallery-fixture/photo.png');
const photoType = (process.env.PHOTO || '.png').endsWith('.webp') ? 'image/webp' : 'image/png';
const L = (ko, en) => ({ ko, en });
const P = (n) => ({ type: 'photo', src: '/api/gallery/media/p' + n, alt: L('사진 ' + n, 'Photo ' + n), caption: L('캡션 ' + n, 'Caption ' + n) });
const albums = [
  { id: 'alpha', title: L('알파 시뮬레이션', 'Alpha simulation'), description: L('Isaac Lab 보행 학습', 'Isaac Lab locomotion'), date: '2026-12-17', category: 'simulation', archive: { ko: '/archive/alpha/', en: '/en/archive/alpha/' }, media: [P(1), P(2), { type: 'youtube', id: 'abcdefghijk', orientation: 'portrait' }] },
  { id: 'beta', title: L('베타 로봇', 'Beta robot'), description: L('그리퍼 실험', 'Gripper test'), date: '2026-11-02', category: 'robotics', media: [P(3)] },
  { id: 'gamma', title: L('감마 행사', 'Gamma event'), description: L('', ''), date: '2025-05-01', category: 'events', media: [{ type: 'youtube', id: 'bcdefghijkl' }] },
  { id: 'broken', title: L('깨진 표지', 'Broken cover'), date: '2024-01-01', category: 'research', cover: '/api/gallery/media/missing', media: [{ type: 'photo', src: '/api/gallery/media/missing', alt: L('없음', 'None') }] }
];
const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
const titles = (page) => page.locator('.gallery-card .gx-card-title').allInnerTexts();
for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const lang of ['ko', 'en']) for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 860 }, serviceWorkers: 'block', hasTouch: width < 500 });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      let mode = 'ok';
      await context.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.hostname === 'www.youtube-nocookie.com') return route.fulfill({ contentType: 'text/html', body: '<html>fixture</html>' });
        if (u.hostname === 'i.ytimg.com') return route.fulfill({ contentType: photoType, body: photoBuf });
        if (u.origin !== origin) return route.abort();
        if (u.pathname === '/api/gallery/albums') return mode === 'fail' ? route.fulfill({ status: 503, json: { error: 'gallery_unavailable' } }) : route.fulfill({ json: albums });
        if (/^\/api\/gallery\/media\/p\d$/.test(u.pathname)) return route.fulfill({ contentType: photoType, body: photoBuf });
        if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
        return route.continue();
      });
      const base = origin + (lang === 'ko' ? '/gallery/' : '/en/gallery/');
      await page.goto(base);
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 4);
      // Stats reflect public data.
      assert.deepEqual(await page.locator('[data-stat]').allInnerTexts(), ['4', '4', '2']);
      // Fallback UI for a broken cover; no skeletons remain.
      // Cover images are lazy-loaded (engine-specific margins), so bring the card into view first.
      await page.locator('[data-album-id="broken"]').scrollIntoViewIfNeeded();
      await page.locator('[data-album-id="broken"] .gx-card-fallback').waitFor();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      assert.equal(await page.locator('.gx-skeleton').count(), 0);
      // Sorting, search (both languages), YouTube filter, reset, empty-results state.
      assert.deepEqual(await titles(page), lang === 'ko' ? ['알파 시뮬레이션', '베타 로봇', '감마 행사', '깨진 표지'] : ['Alpha simulation', 'Beta robot', 'Gamma event', 'Broken cover']);
      await page.selectOption('#gallery-sort', 'oldest');
      assert.equal((await titles(page))[0], lang === 'ko' ? '깨진 표지' : 'Broken cover');
      await page.selectOption('#gallery-sort', 'newest');
      await page.fill('#gallery-search', 'gripper');
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 1);
      await page.fill('#gallery-search', '보행');
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 1 && document.querySelector('.gallery-card').dataset.albumId === 'alpha');
      await page.fill('#gallery-search', 'zzzz-none');
      await page.locator('#gallery-state:not([hidden])').waitFor();
      assert.ok(await page.locator('#gallery-reset').isVisible());
      await page.locator('#gallery-state button').click();
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 4);
      assert.equal(await page.inputValue('#gallery-search'), '');
      await page.locator('[data-type="youtube"]').click();
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 2);
      await page.locator('[data-type="all"]').click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'page overflow');

      // Viewer: scroll position + focus restoration, keyboard, zoom, thumbnails, related note, URL sync.
      await page.evaluate(() => new Promise((r) => { window.scrollTo({ top: 260, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(r)); }));
      const card = page.locator('[data-album-id="alpha"]');
      await card.focus();
      const before = await page.evaluate(() => scrollY); // after focus(), which may scroll the card into view
      await page.keyboard.press('Enter');
      await page.locator('#gallery-dialog[open]').waitFor();
      assert.equal(await page.locator('#gallery-position').innerText(), '1 / 3');
      assert.match(page.url(), /album=alpha&media=0/);
      assert.equal(await page.locator('#gallery-thumbs .gx-thumb').count(), 3);
      assert.ok(await page.locator('#gallery-related').isVisible());
      assert.match(await page.locator('#gallery-related').getAttribute('href'), lang === 'ko' ? /\/archive\/alpha\/$/ : /\/en\/archive\/alpha\/$/);
      await page.waitForFunction(() => document.querySelector('#gallery-media img')?.naturalWidth > 0);
      if (width >= 761) {
        await page.locator('#gallery-zoom-in').click();
        await page.waitForFunction(() => /scale\(1\.5\)/.test(document.querySelector('#gallery-media img').style.transform));
        await page.keyboard.press('0');
        await page.waitForFunction(() => document.querySelector('#gallery-media img').style.transform === '');
      }
      // Double-click zoom then reset.
      const img = page.locator('#gallery-media img');
      await img.dblclick();
      await page.waitForFunction(() => /scale\(2\.5\)/.test(document.querySelector('#gallery-media img').style.transform));
      await img.dblclick();
      await page.waitForFunction(() => document.querySelector('#gallery-media img').style.transform === '');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#gallery-position').innerText(), '2 / 3');
      assert.match(page.url(), /media=1/);
      await page.keyboard.press('End');
      assert.equal(await page.locator('#gallery-position').innerText(), '3 / 3');
      assert.ok(await page.locator('#gallery-media iframe.is-portrait').count() === 1, 'Shorts portrait iframe');
      await page.locator('#gallery-thumbs .gx-thumb').first().click();
      assert.equal(await page.locator('#gallery-position').innerText(), '1 / 3');
      assert.equal(await page.locator('#gallery-thumbs .gx-thumb[aria-current="true"]').count(), 1);
      // Swipe (mouse-driven pointer drag works in every engine).
      await page.waitForFunction(() => document.querySelector('#gallery-media img')?.naturalWidth > 0);
      await page.evaluate(() => { window.__pe = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'dragstart', 'lostpointercapture']) document.querySelector('#gallery-media').addEventListener(t, (e) => { if (window.__pe.length < 40) window.__pe.push(t + ':' + (e.pointerType || '') + ':' + Math.round(e.clientX || 0)); }, true); });
      const box = await page.locator('#gallery-media').boundingBox();
      if (width < 500) {
        // Touch context: Firefox's touch emulation suppresses mouse-derived pointer events, so send touch pointers.
        await page.evaluate(({ x0, x1, y }) => new Promise((done) => {
          const t = document.querySelector('#gallery-media img') || document.querySelector('#gallery-media');
          const fire = (type, x) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
          fire('pointerdown', x0); let i = 0;
          const step = () => { i++; fire('pointermove', x0 + (x1 - x0) * i / 8); if (i < 8) requestAnimationFrame(step); else { fire('pointerup', x1); done(); } };
          requestAnimationFrame(step);
        }), { x0: box.x + box.width * 0.75, x1: box.x + box.width * 0.2, y: box.y + box.height / 2 });
      } else {
        await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2, { steps: 6 });
        await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, { steps: 6 });
        await page.mouse.up();
      }
      try { await page.waitForFunction(() => document.querySelector('#gallery-position').textContent === '2 / 3', null, { timeout: 5000 }); }
      catch (e) { console.log('swipe diagnostics ' + name + ' ' + width + ': ' + JSON.stringify(await page.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); const d = document.querySelector('#gallery-dialog'); return { pe: window.__pe, at: el ? el.tagName + '#' + el.id + '.' + el.className : null, box: JSON.stringify(document.querySelector('#gallery-media').getBoundingClientRect()), dlgScroll: d.scrollTop, vp: innerWidth + 'x' + innerHeight }; }, { x: box.x + box.width * 0.7, y: box.y + box.height / 2 }))); throw e; }
      assert.ok(await page.locator('#gallery-dialog').evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), 'viewer overflow');
      await page.keyboard.press('Escape');
      // The dialog "close" event is dispatched asynchronously after open=false; wait for its cleanup.
      await page.waitForFunction(() => !document.querySelector('#gallery-dialog').open && !location.search.includes('album='));
      assert.equal(await page.evaluate(() => document.activeElement?.dataset?.albumId), 'alpha', 'focus restored to card');
      assert.ok(Math.abs((await page.evaluate(() => scrollY)) - before) <= 2, 'scroll restored');
      assert.doesNotMatch(page.url(), /album=/);
      assert.equal(await page.locator('#gallery-media').evaluate((n) => n.children.length), 0);
      // Deep link (homepage card contract): ?album=&media= opens the exact item.
      await page.goto(base + '?album=alpha&media=1');
      await page.locator('#gallery-dialog[open]').waitFor();
      assert.equal(await page.locator('#gallery-position').innerText(), '2 / 3');
      assert.equal(await page.locator('#gallery-media img').getAttribute('alt'), lang === 'ko' ? '사진 2' : 'Photo 2');
      await page.locator('#gallery-close').click();
      // Error state with retry.
      mode = 'fail';
      await page.goto(base);
      await page.locator('#gallery-state.is-error').waitFor();
      mode = 'ok';
      await page.locator('#gallery-state button').click();
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 4);
      assert.deepEqual(errors, []);
      console.log('PASS gallery v2 ' + name + ' ' + lang + ' ' + width + 'px: stats, sort, search, YouTube filter, empty/error states, viewer keyboard/zoom/swipe/thumbs, Shorts, focus+scroll restore, deep link');
      // Shared gallery-first menu and homepage navigation, in both locales.
      const homePath = lang === 'ko' ? '/' : '/en/';
      const archiveId = lang === 'ko' ? 'blog' : 'library';
      await page.goto(origin + homePath);
      await page.locator('.sss-assistant-launcher').waitFor();
      assert.ok(await page.evaluate(id => document.getElementById('gallery').nextElementSibling === document.getElementById(id), archiveId), 'gallery section precedes archive');
      assert.equal(await page.locator('#gallery .section-kicker span').innerText(), '03');
      assert.equal(await page.locator('#'+archiveId+' .section-kicker span').innerText(), '04');
      assert.ok(await page.evaluate(id => document.querySelector('.primary-nav > [data-gallery-link]').nextElementSibling?.getAttribute('href')?.endsWith('#'+id), archiveId), 'gallery nav precedes archive');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.sss-assistant-launcher').click();
      const panel = page.locator('#sss-assistant-panel');
      const galleryMenu = panel.locator('[data-menu-section="gallery"]');
      await galleryMenu.waitFor();
      assert.equal(await galleryMenu.getAttribute('href'), homePath+'#gallery');
      assert.equal(await galleryMenu.evaluate(el => el.nextElementSibling?.dataset.menuSection), archiveId);
      await galleryMenu.click();
      await panel.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => { const el=document.getElementById('gallery'); const top=el.getBoundingClientRect().top; return top>=-100 && top<innerHeight/2; });
      await page.locator('.sss-assistant-launcher').click();
      await galleryMenu.waitFor();
      assert.equal(await galleryMenu.getAttribute('aria-current'), 'location');
      await panel.locator('.sss-menu-chat').click();
      const question=panel.locator('input,textarea').filter({visible:true}).first();
      await question.fill(lang === 'ko' ? '갤러리 사진' : 'Gallery photos');
      await question.press('Enter');
      await panel.locator('.sss-assistant-inline-link[href="'+homePath+'gallery/"]').waitFor();
      assert.deepEqual(errors, [], 'gallery-first navigation runtime errors');
      console.log('PASS gallery-first homepage, shared header and assistant '+name+' '+lang+' '+width);
      await context.close();
    }
  } finally { await browser.close(); }
}
