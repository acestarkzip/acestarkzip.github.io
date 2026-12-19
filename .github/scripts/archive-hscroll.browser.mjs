// Archive research notes: horizontal-scroll affordance for wide code/tables (isolated local server; no production calls).
// Usage: node .github/scripts/archive-hscroll.browser.mjs <origin>   env: BROWSERS, CHROME_PATH
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
const origin = process.argv[2] || 'http://127.0.0.1:8765';
const pages = [
  { path: '/archive/llm-01-openai-api-integration-implementation-guide/', lang: 'ko', kind: 'code' },
  { path: '/archive/rotary-pendulum-reward-policy/', lang: 'ko', kind: 'table' },
  { path: '/en/archive/openusd-02-stage-scene-graph/', lang: 'en', kind: 'code' }
];
const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
// KakaoTalk / Naver / Instagram in-app UA strings (layout only; they do not change the code path).
const UA = { kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK/10.9.0' };
for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const p of pages) for (const [w, h] of [[360, 740], [740, 360], [1440, 900]]) {
      const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: name === 'chromium' && w < 900, userAgent: name === 'chromium' && w < 900 ? UA.kakao : undefined, serviceWorkers: 'block' });
      // Layout-shift budget for the article content. Shifts whose sources include the shared site header/nav
      // (pre-existing header re-layout on load, unrelated to this feature) are recorded separately and reported.
      await context.addInitScript(() => { window.__cls = 0; window.__headerCls = 0; window.__shifts = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput) continue; const srcs = (e.sources || []).map((s) => ({ s, n: s.node && s.node.nodeType === 1 ? s.node : s.node && s.node.parentElement })); const header = srcs.some(({ n }) => n && n.closest && n.closest('header, .site-header, .primary-nav, .sss-unified-nav')); if (header) window.__headerCls += e.value; else window.__cls += e.value; window.__shifts.push({ v: +e.value.toFixed(4), header, src: srcs.slice(0, 3).map(({ s, n }) => (n ? n.tagName + '.' + String(n.className).slice(0, 40) : '?') + ' ' + Math.round(s.previousRect.y) + '->' + Math.round(s.currentRect.y)) }); } }).observe({ type: 'layout-shift', buffered: true }); } catch {} });
      await context.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
      const page = await context.newPage(), errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(origin + p.path, { waitUntil: 'load' });
      await page.waitForFunction(() => document.querySelectorAll('.sss-hs').length > 0);
      await page.waitForTimeout(250);
      // Load-time layout stability (measured before any scripted scrolling or viewport rotation).
      const cls = await page.evaluate(() => window.__cls), headerCls = await page.evaluate(() => window.__headerCls);
      const info = await page.evaluate(() => [...document.querySelectorAll('.sss-hs')].map((w) => { const v = w.querySelector('.sss-hs-viewport'); return { over: w.classList.contains('is-overflow'), real: v.scrollWidth - v.clientWidth > 2, hint: w.querySelector('.sss-hs-hint').textContent, tag: v.tagName }; }));
      for (const i of info) assert.equal(i.over, i.real, 'UI state matches real overflow');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no page-level horizontal scroll');
      const over = info.filter((i) => i.over);
      if (w < 400) assert.ok(over.length > 0, 'wide ' + p.kind + ' detected on narrow screens');
      if (over.length) {
        assert.equal(over[0].hint, p.lang === 'ko' ? '좌우로 밀어서 전체 내용 보기' : 'Swipe horizontally to view more');
        const wrap = page.locator('.sss-hs.is-overflow').first();
        await wrap.scrollIntoViewIfNeeded();
        const vp = wrap.locator('.sss-hs-viewport');
        const st = () => vp.evaluate(async (v) => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return ({ x: v.scrollLeft, max: v.scrollWidth - v.clientWidth, cls: v.parentElement.className, t: v.parentElement.querySelector('.sss-hs-thumb').style.transform, prevVis: getComputedStyle(v.parentElement.querySelector('.sss-hs-btn.is-left')).visibility, nextVis: getComputedStyle(v.parentElement.querySelector('.sss-hs-btn.is-right')).visibility, nativeBar: v.offsetHeight - v.clientHeight - parseFloat(getComputedStyle(v).borderTopWidth) - parseFloat(getComputedStyle(v).borderBottomWidth) }); });
        let s = await st();
        assert.equal(s.x, 0); assert.match(s.cls, /can-right/); assert.doesNotMatch(s.cls, /can-left/);
        assert.equal(s.prevVis, 'hidden'); assert.equal(s.nextVis, 'visible'); assert.ok(s.nativeBar <= 0, 'native scrollbar hidden (custom indicator instead)');
        await wrap.locator('.sss-hs-btn.is-right').evaluate((b) => b.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await wrap.locator('.sss-hs-btn.is-right').click();
        await page.waitForFunction((el) => el.scrollLeft > 0, await vp.elementHandle());
        await page.waitForTimeout(500);
        s = await st(); assert.ok(s.x > 0); assert.match(s.cls, /can-left/); assert.match(s.cls, /was-scrolled/); assert.match(s.t, /translateX\((?!0px)/, 'indicator synced: ' + s.t);
        // Track: tap near the start jumps back; dragging the thumb to the far end reaches the end state.
        const track = wrap.locator('.sss-hs-track'); await track.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(300); const tb = await track.boundingBox();
        // Fixed reading controls (TOC pill, back-to-top) must not be what the finger lands on.
        assert.equal(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.classList.contains('sss-hs-track') || e.classList.contains('sss-hs-thumb')); }, [tb.x + 3, tb.y + tb.height / 2]), true, 'track is the hit target');
        // Event trace for diagnosis if an engine behaves differently (kept in the assertion message).
        await wrap.evaluate((w) => { const v = w.querySelector('.sss-hs-viewport'), tr = w.querySelector('.sss-hs-track'); window.__hsTrace = []; const rec = (e) => window.__hsTrace.push(e.type + ':' + (e.target.className || e.target.tagName) + ':' + Math.round(v.scrollLeft) + (e.button !== undefined ? ':b' + e.button : '')); ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach((n) => tr.addEventListener(n, rec)); v.addEventListener('scroll', rec); });
        await page.mouse.click(tb.x + 3, tb.y + tb.height / 2);
        await page.waitForFunction((el) => el.scrollLeft <= 2, await vp.elementHandle(), { timeout: 3000 }).catch(() => {});
        s = await st(); assert.ok(s.x <= 2, 'track tap jumps to the start: ' + JSON.stringify({ s, trace: await page.evaluate(() => window.__hsTrace.slice(0, 20)) })); assert.doesNotMatch(s.cls, /can-left/);
        const th = await wrap.locator('.sss-hs-thumb').boundingBox();
        await page.mouse.move(th.x + th.width / 2, th.y + th.height / 2); await page.mouse.down();
        await page.mouse.move(tb.x + tb.width + 60, th.y + th.height / 2, { steps: 6 }); await page.mouse.up();
        await page.waitForFunction((el) => el.scrollWidth - el.clientWidth - el.scrollLeft <= 2, await vp.elementHandle(), { timeout: 3000 }).catch(() => {});
        s = await st(); assert.ok(s.max - s.x <= 2, 'thumb drag reaches the end: ' + JSON.stringify({ s, trace: await page.evaluate(() => window.__hsTrace.slice(-12)) })); assert.doesNotMatch(s.cls, /can-right/);
        // Keyboard: focusable region, Home returns to start.
        await vp.focus(); await page.keyboard.press('Home'); await page.waitForFunction((el) => el.scrollLeft === 0, await vp.elementHandle(), { timeout: 3000 }).catch(() => {}); s = await st(); assert.equal(s.x, 0);
        await page.keyboard.press('ArrowRight'); await page.waitForFunction((el) => el.scrollLeft > 0, await vp.elementHandle(), { timeout: 3000 }).catch(() => {}); s = await st(); assert.ok(s.x > 0, 'arrow key scrolls');
        // Native swipe/scroll also drives the indicator.
        await vp.evaluate((v) => { v.scrollLeft = v.scrollWidth; }); await page.waitForTimeout(80); s = await st(); assert.doesNotMatch(s.cls, /can-right/);
      }
      // Rotation / resize: state recomputed.
      await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(300);
      const after = await page.evaluate(() => [...document.querySelectorAll('.sss-hs')].every((w) => { const v = w.querySelector('.sss-hs-viewport'); return w.classList.contains('is-overflow') === (v.scrollWidth - v.clientWidth > 2); }));
      assert.ok(after, 'state follows rotation');
      if (cls >= 0.05 || headerCls >= 0.05) console.log('LAYOUT SHIFTS', JSON.stringify(await page.evaluate(() => window.__shifts)));
      assert.ok(cls === undefined || cls < 0.1, 'CLS ' + cls);
      assert.deepEqual(errors, []);
      console.log('PASS archive hscroll ' + name + ' ' + p.path + ' ' + w + 'x' + h + ' overflowing=' + over.length + ' CLS=' + (cls ?? 'n/a') + ' headerCLS(pre-existing)=' + (headerCls ?? 'n/a'));
      await context.close();
    }
  } finally { await browser.close(); }
}
