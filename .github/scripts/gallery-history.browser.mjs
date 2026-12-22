// Gallery browser Back/Forward regression (isolated fixture API; never calls production).
// Usage: node .github/scripts/gallery-history.browser.mjs <origin>   env: BROWSERS, CHROME_PATH, PHOTO
// Real page.goBack()/goForward() traversal: home -> gallery -> viewer -> Back must land on the gallery list.
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const origin = process.argv[2] || 'http://127.0.0.1:8765';
const photoBuf = readFileSync(process.env.PHOTO || '/tmp/gallery-fixture/photo.png');
const L = (ko, en) => ({ ko, en });
const P = (n) => ({ type: 'photo', src: '/api/gallery/media/p' + n, alt: L('사진 ' + n, 'Photo ' + n) });
const filmAlbumId = '878a2452-5467-4ccd-aec2-351fe67e9eaf';
const filmAlbum = { id: filmAlbumId, title: L('백구', 'BAEKGU'), description: L('', ''), date: '2026-12-21', category: 'simulation', media: Array.from({ length: 13 }, (_, i) => P(i % 4 + 1)) };
const albums = [
  { id: 'alpha', title: L('알파', 'Alpha'), description: L('Isaac Lab 보행', 'Isaac Lab locomotion'), date: '2026-12-17', category: 'simulation', media: [P(1), P(2), P(3)] },
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'f' + i, title: L('채움 ' + i, 'Filler ' + i), description: L('', ''), date: '2025-0' + (i + 1) + '-01', category: 'robotics', media: [P(4)] }))
];
const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
const open = (page) => page.locator('#gallery-dialog[open]').waitFor();
const closed = (page) => page.waitForFunction(() => !document.querySelector('#gallery-dialog').open && !location.search.includes('album='));
const path = (page) => { const u = new URL(page.url()); return u.pathname + u.search; };
for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const lang of ['ko', 'en']) for (const width of [390, 1280]) {
      const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 800 }, serviceWorkers: 'block', hasTouch: width < 500 });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      let releaseProjects;
      const projectGate = new Promise(resolve => { releaseProjects = resolve; });
      let projectMode = 'loaded';
      await context.route('**/*', async (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== origin) return route.abort();
        if (u.pathname === '/api/gallery/projects') {
          await projectGate;
          if (projectMode === 'error') return route.fulfill({ status: 503, json: {} });
          return route.fulfill({ json: projectMode === 'empty' ? [] : [
            { id: 'gallery:alpha', type: 'gallery', title: L('알파', 'Alpha'), url: '/gallery/?album=alpha', count: 3, date: '2026-12-17', addedAt: 1 }
          ] });
        }
        if (u.pathname === '/api/gallery/albums') return route.fulfill({ json: albums });
        if (/^\/api\/gallery\/media\/p\d$/.test(u.pathname)) return route.fulfill({ contentType: 'image/png', body: photoBuf });
        if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
        return route.continue();
      });
      const home = lang === 'ko' ? '/' : '/en/', gal = lang === 'ko' ? '/gallery/' : '/en/gallery/';
      const ready = () => page.waitForFunction(() => document.querySelectorAll('.gallery-card').length > 0);
      const len = () => page.evaluate(() => history.length);

      // 1) Home -> gallery list (sort + scroll) -> viewer -> photo moves -> Back returns to the list.
      await page.goto(origin + home);
      await page.goto(origin + gal); await ready();
      const baseLen = await len();
      await page.selectOption('#gallery-sort', 'oldest');
      await page.locator('[data-album-id="alpha"]').scrollIntoViewIfNeeded();
      const scroll = await page.evaluate(() => scrollY);
      assert.ok(scroll > 100, 'list is scrolled before opening');
      await page.locator('[data-album-id="alpha"]').click(); await open(page);
      assert.equal(await len(), baseLen + 1, 'opening adds one entry');
      await page.locator('#gallery-next').click();
      await page.locator('#gallery-next').click();
      assert.equal(await page.locator('#gallery-position').innerText(), '3 / 3');
      assert.match(path(page), /album=alpha&media=2/);
      assert.equal(await len(), baseLen + 1, 'moving between photos adds no entries');
      await page.goBack({ waitUntil: 'commit' }); await closed(page);
      assert.equal(path(page), gal, 'Back closes the viewer on the gallery list');
      assert.equal(await page.locator('#gallery-sort').inputValue(), 'oldest', 'sort kept');
      await page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, scroll);
      // Forward reopens the same photo; Back closes it again.
      await page.goForward({ waitUntil: 'commit' }); await open(page);
      assert.equal(await page.locator('#gallery-position').innerText(), '3 / 3', 'Forward reopens the same photo');
      await page.goBack({ waitUntil: 'commit' }); await closed(page);
      // One more Back leaves the gallery for the page before it: no duplicate or dead entries.
      await page.goBack();
      assert.equal(new URL(page.url()).pathname, home, 'second Back returns to the homepage');
      // Forward into the gallery document restores the list state saved in its history entry.
      await page.goForward(); await ready();
      assert.equal(path(page), gal);
      assert.equal(await page.locator('#gallery-sort').inputValue(), 'oldest', 'sort restored after cross-page Forward');
      assert.equal(await page.locator('#gallery-dialog').evaluate((d) => d.open), false);

      // 2) Close button and Escape behave like Back: clean URL, and Back afterwards does not reopen the viewer.
      await page.fill('#gallery-search', 'Isaac');
      await page.waitForFunction(() => document.querySelectorAll('.gallery-card').length === 1);
      for (const how of ['button', 'escape']) {
        const before = await len();
        await page.locator('[data-album-id="alpha"]').click(); await open(page);
        if (how === 'button') await page.locator('#gallery-close').click(); else await page.keyboard.press('Escape');
        await closed(page);
        assert.equal(path(page), gal);
        assert.equal(await page.locator('#gallery-search').inputValue(), 'Isaac', 'search kept after ' + how);
        assert.equal(await page.locator('.gallery-card').count(), 1, 'filtered list kept after ' + how);
        assert.ok(await len() <= before + 1, 'no stacked entries after ' + how);
      }
      await page.goBack();
      assert.equal(new URL(page.url()).pathname, home, 'Back after closing goes to the previous page, not into the viewer');

      // 3) Deep link (homepage card / shared URL): first Back shows the gallery list, the next leaves.
      await page.goto(origin + home);
      await page.goto(origin + gal + '?album=alpha&media=1'); await open(page);
      assert.equal(await page.locator('#gallery-position').innerText(), '2 / 3');
      await page.goBack({ waitUntil: 'commit' }); await closed(page);
      assert.equal(path(page), gal, 'deep link Back lands on the gallery list');
      assert.ok(await page.locator('.gallery-card').count() > 1);
      await page.goBack();
      assert.equal(new URL(page.url()).pathname, home, 'next Back leaves the gallery');
      // Deep link closed with the button also stays on the list.
      await page.goto(origin + gal + '?album=alpha&media=0'); await open(page);
      await page.locator('#gallery-close').click(); await closed(page);
      assert.equal(path(page), gal);
      // Invalid deep link opens nothing and adds no entry.
      await page.goto(origin + gal + '?album=nope&media=9'); await ready();
      const l0 = await len();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#gallery-dialog').evaluate((d) => d.open), false);
      assert.equal(await len(), l0, 'invalid deep link pushes nothing');

      // 4) Project-specific deep links: never fabricate a gallery list entry.
      const projects = lang === 'ko' ? '/projects/' : '/en/projects/';
      await page.goto(origin + projects, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#project-items-grid')?.getAttribute('aria-busy') === 'true');
      assert.ok(await page.locator('#project-items-empty').isHidden(), 'empty state must stay hidden while the API is pending');
      assert.ok(/불러오는 중|Loading/.test(await page.locator('#project-items-status').innerText()));
      releaseProjects();
      await page.locator('.pc-card-link').waitFor({state:'visible'});
      assert.equal(await page.locator('.primary-nav > [data-gallery-link]').count(), 1);
      assert.equal(await page.locator('#project-items-grid').getAttribute('aria-busy'), 'false');
      await page.locator('.pc-card-link').click(); await open(page);
      assert.equal(new URL(page.url()).pathname, gal);
      assert.equal(await page.locator('#gallery-position').innerText(), '1 / 3');
      const projectViewerLen = await len();
      await page.locator('#gallery-next').click();
      assert.equal(await len(), projectViewerLen);
      await page.goBack(); await page.locator('.pc-card-link').waitFor();
      assert.equal(new URL(page.url()).pathname, projects, 'one Back returns directly to the project collection');
      await page.goForward(); await open(page);
      assert.equal(await page.locator('#gallery-position').innerText(), '2 / 3');
      await page.locator('#gallery-close').click();
      await page.waitForURL(origin + projects);
      await page.locator('.pc-card-link').waitFor();
      projectMode = 'empty';
      await page.reload();
      await page.locator('#project-items-empty').waitFor({state:'visible'});
      assert.match(await page.locator('#project-items-empty h2').innerText(), /없습니다|No project records/);
      projectMode = 'error';
      await page.reload();
      await page.locator('#project-items-empty').waitFor({state:'visible'});
      assert.match(await page.locator('#project-items-empty h2').innerText(), /불러오지 못했습니다|Could not load/);
      // Project header Archive must reuse the same animated home transition as Gallery.
      projectMode = 'loaded';
      await page.addInitScript(() => {
        const scroll = window.scrollTo.bind(window);
        window.__projectArchiveScroll = [];
        window.scrollTo = (...args) => {
          if (typeof args[0] === 'object') window.__projectArchiveScroll.push(args[0].top);
          return scroll(...args);
        };
      });
      await page.goto(origin + projects);
      const archiveHash = lang === 'ko' ? '#blog' : '#library';
      const archiveNav = page.locator('.primary-nav > a[href="' + home + archiveHash + '"]');
      if (!await archiveNav.isVisible()) await page.locator('.menu-toggle').click();
      await archiveNav.click();
      await page.waitForURL(origin + home + archiveHash);
      await page.waitForFunction(() => new Set(window.__projectArchiveScroll.filter(y => Number.isFinite(y) && y > 0)).size > 2);
      await page.waitForFunction(id => {
        const section = document.getElementById(id);
        const header = document.querySelector('.site-header');
        const offset = matchMedia('(max-width:680px)').matches ? 0 : Math.ceil(header?.getBoundingClientRect().height || 0);
        return section && Math.abs(section.getBoundingClientRect().top - offset) < 8;
      }, archiveHash.slice(1));
      await page.goBack();
      await page.locator('.pc-card-link').waitFor();
      assert.equal(new URL(page.url()).pathname, projects, 'Back returns to projects after Archive navigation');

      // 5) Real homepage film activation -> album -> actual project page -> home.
      projectMode = 'loaded';
      albums.push(filmAlbum);
      try {
        await page.goto(origin + home);
        const film = page.locator('[data-project-film] a.sss-promo-slide');
        await film.scrollIntoViewIfNeeded();
        await film.click();
        await open(page);
        assert.equal(new URL(page.url()).pathname, gal, 'film opens localized gallery');
        assert.equal(await page.locator('#gallery-position').innerText(), '13 / 13');
        assert.ok(!new URL(page.url()).searchParams.has('entry'), 'transient route marker removed');
        const filmLen = await len();
        await page.locator('#gallery-prev').click();
        assert.equal(await len(), filmLen);
        await page.goBack(); await page.locator('.pc-card-link').waitFor();
        assert.equal(new URL(page.url()).pathname, projects, 'film Back loads actual collection');
        await page.goForward(); await open(page);
        assert.equal(await page.locator('#gallery-position').innerText(), '12 / 13');
        await page.locator('#gallery-close').click();
        await page.locator('.pc-card-link').waitFor();
        assert.equal(new URL(page.url()).pathname, projects, 'film close returns to actual collection');
        await page.goBack(); await page.locator('[data-project-film]').waitFor();
        assert.equal(new URL(page.url()).pathname, home, 'next Back returns to the homepage');
      } finally { albums.pop(); }
      assert.deepEqual(errors, []);
      console.log('PASS gallery history', name, lang, width);
      await context.close();
    }
  } finally { await browser.close(); }
}
