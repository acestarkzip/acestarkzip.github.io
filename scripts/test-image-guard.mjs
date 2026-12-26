// Browser checks for js/image-guard.js: save menus blocked on every kind of page, and the archive photo viewer closes every way.
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {resolve, join, sep} from 'node:path';
import {chromium} from 'playwright';
const root = process.cwd(), origin = 'https://www.sssrobotics.com';
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
const open = async (path, width, touch = false) => {
  const context = await browser.newContext({viewport: {width, height: 860}, hasTouch: touch, serviceWorkers: 'block'});
  const page = await context.newPage();
  page.on('pageerror', error => { throw error; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.fulfill({status: 404, body: ''});
    let file = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (file !== root && !file.startsWith(root + sep)) return route.abort();
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); await route.fulfill({path: file}); }
    catch { await route.fulfill({status: 404, body: ''}); }
  });
  await page.goto(origin + path, {waitUntil: 'load'});
  return {context, page};
};
const menuBlocked = (page, selector) => page.locator(selector).first().evaluate(el => {
  const b = el.getBoundingClientRect();
  return !el.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2}));
});
try {
  for (const path of ['/', '/en/', '/about/', '/archive/', '/projects/', '/gallery/', '/community/', '/account/', '/privacy/', '/terms/', '/archive/llm-02-design-image-processing-guide/']) {
    const {context, page} = await open(path, 1366);
    assert.ok(await page.evaluate(() => window.__sssImageGuard), 'guard missing on ' + path);
    const total = await page.evaluate(() => [...document.images].filter(i => !i.closest('.gx-media,.gx-card-media,.gx-thumb')).map(el => ({
      menu: !el.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true})),
      drag: !el.dispatchEvent(new DragEvent('dragstart', {bubbles: true, cancelable: true}))})));
    assert.ok(total.every(x => x.menu && x.drag), 'saving allowed on ' + path);
    if (await page.locator('main p').count()) assert.equal(await page.evaluate(() => {
      const p = [...document.querySelectorAll('main p')].find(x => x.offsetHeight && !document.elementsFromPoint(9, 9).includes(x));
      return p ? !p.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: -5, clientY: -5})) : false;
    }), false, 'text menu blocked on ' + path);
    console.log('SAVE_BLOCK', path, total.length);
    await context.close();
  }
  for (const [path, width, touch] of [['/archive/baekgu-rotor-inertia-policy-mujoco-sim2sim/', 1366], ['/archive/baekgu-real-robot-policy-phone-teleop/', 390, true], ['/en/archive/baekgu-c018-servo-gait-physics/', 1366], ['/archive/llm-02-design-image-processing-guide/', 390, true], ['/en/archive/openusd-01-physical-ai-omniverse/', 1366]]) {
    const {context, page} = await open(path, width, touch);
    const viewer = page.locator('#sss-photo-viewer'), photos = page.locator('.sss-photo');
    assert.equal(await photos.count(), await page.locator('.markdown-body img').count());
    assert.equal(await page.locator('.markdown-body a img').count(), 0, 'photo still links to the bare file');
    const photo = photos.last(), url = page.url();
    await photo.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const ways = {
      button: () => viewer.locator('.sss-pv-close').click(),
      escape: () => page.keyboard.press('Escape'),
      outside: () => page.mouse.click(5, 500),
      back: () => page.goBack()
    };
    for (const [name, leave] of Object.entries(ways)) {
      const y = await page.evaluate(() => scrollY);
      touch ? await photo.tap() : await photo.click();
      await viewer.waitFor({state: 'visible'});
      await page.waitForFunction(() => document.querySelector('.sss-pv-frame img')?.complete);
      const button = await viewer.locator('.sss-pv-close').boundingBox();
      assert.ok(button.x + button.width <= width && button.x > width - 90 && button.y < 40 && button.width >= 44, 'close button position');
      assert.ok(await menuBlocked(page, '.sss-pv-frame'), 'saving allowed in viewer');
      const full = await viewer.locator('.sss-pv-full').boundingBox();
      assert.ok(full.width >= 44 && full.x >= 0 && full.x + full.width < button.x, 'full screen button beside close');
      await leave();
      await viewer.waitFor({state: 'hidden'});
      await page.waitForTimeout(120);
      assert.equal(page.url(), url, name + ' left the article');
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - y) < 3, name + ' moved the article');
      assert.equal(await page.evaluate(() => !!history.state?.sssPhoto), false);
    }
    console.log('VIEWER', path, width, await photos.count(), Object.keys(ways).join(' '));
    await context.close();
  }
  // Turning a phone sideways fills the height with the photo, and turning it back restores the upright view.
  for (const last of [false, true]) {
    const {context, page} = await open('/archive/baekgu-rotor-inertia-policy-mujoco-sim2sim/', 390, true);
    const photo = last ? page.locator('.sss-photo').last() : page.locator('.sss-photo').first();
    await photo.scrollIntoViewIfNeeded(); await photo.tap();
    const look = () => page.evaluate(() => {
      const f = document.querySelector('.sss-pv-frame').getBoundingClientRect(), c = document.querySelector('.sss-pv-caption'), b = document.querySelector('.sss-pv-close').getBoundingClientRect();
      return {w: Math.round(f.width), h: Math.round(f.height), top: Math.round(f.top), left: Math.round(f.left), caption: c.offsetHeight > 0, close: b.right <= innerWidth && b.top >= 0};
    });
    await page.waitForTimeout(300);
    const upright = await look();
    await page.setViewportSize({width: 860, height: 390}); await page.waitForTimeout(300);
    const wide = await look();
    assert.ok(wide.h === 390 || wide.w === 860, 'sideways photo does not fill the screen: ' + JSON.stringify(wide));
    assert.ok(!wide.caption && wide.close && wide.top >= 0 && wide.left >= 0);
    await page.setViewportSize({width: 390, height: 860}); await page.waitForTimeout(300);
    assert.deepEqual(await look(), upright);
    await page.locator('.sss-pv-close').tap();
    await page.locator('#sss-photo-viewer').waitFor({state: 'hidden'});
    console.log('ROTATE', JSON.stringify({upright, wide}));
    await context.close();
  }
} finally { await browser.close(); }
console.log('image guard: pass');
