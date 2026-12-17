// Admin center audit regression (v4): Operations Center analytics/academy + member admin center.
// Real Worker HTML and real account.js against isolated fixtures; never touches production data or Google.
// Usage: node cloudflare/admin-center-audit.browser.mjs <static-site-origin>
//   env: BROWSERS=chromium,firefox,webkit  CHROME_PATH=…
import { chromium, firefox, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const SITE = process.argv[2] || 'http://127.0.0.1:8765';
const src = await readFile(new URL('./admin-worker.js', import.meta.url), 'utf8');
const { default: admin } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const owner = { access: { getIdentity: async () => ({ email: 'owner@example.test' }) } };
const server = createServer(async (req, res) => {
  const out = await admin.fetch(new Request('http://127.0.0.1' + req.url, { method: req.method }), { ADMIN_EMAIL: 'owner@example.test' }, owner);
  res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const OPS = 'http://127.0.0.1:' + server.address().port;

const day = (i) => new Date(Date.UTC(2026, 11, 17 - i)).toISOString().slice(0, 10);
const stats = (days, total) => ({ date: '2026-12-17', generatedAt: '2026-12-17T07:00:00Z', rangeDays: days,
  summary: { totalVisitors: total, todayVisitors: 21, yesterdayVisitors: 14, totalPageViews: 2736, todayPageViews: 52 },
  deviceSummary: { mobileSharePercent: 41, deviceCoveragePercent: 98, classifiedDevicePageViews: 260, periodPageViews: days * 10, mobilePageViews: 100, geoPageViews: 200, geoCoveragePercent: 80 },
  daily: Array.from({ length: days }, (_, i) => ({ date: day(days - 1 - i), visitors: i % 9 === 4 ? 0 : 20 + ((i * 37) % 90), pageViews: 50 })),
  topPages: [{ path: '/archive/' + 'very-long-technical-article-slug-'.repeat(4) + '/', pageViews: 9 }], languageBreakdown: [{ language: 'Korean', pageViews: 8 }], countries: [{ country: 'KR', visitors: 3, pageViews: 9 }],
  cities: [], devices: [], browsers: [], operatingSystems: [], trafficSources: [], campaigns: [], categoryBreakdown: [], topArticles: [] });

const engines = { chromium, firefox, webkit };
const wanted = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',').filter(Boolean);
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const labelOverlaps = (page, sel) => page.$$eval(sel, (ls) => { const v = ls.filter((l) => l.textContent).map((l) => l.getBoundingClientRect()); let o = 0; for (let i = 1; i < v.length; i++) if (v[i].left < v[i - 1].right + 1) o++; return o; });

for (const name of wanted) {
  const browser = await engines[name].launch(name === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  try {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 860 }, serviceWorkers: 'block' });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      let mode = 'ok', hold = null, analyticsCalls = 0;
      await context.route('**/*', async (route) => {
        const u = new URL(route.request().url());
        if (u.hostname === 'www.sssrobotics.com') return route.fulfill({ status: 204 });
        if (u.origin !== OPS && u.origin !== SITE) return route.abort();
        if (u.origin === OPS && u.pathname === '/api/analytics') {
          analyticsCalls++;
          const days = Number(u.searchParams.get('days'));
          if (hold && days === hold.days) await hold.promise;
          if (mode === 'fail') return route.fulfill({ status: 500, json: { error: 'analytics_query_failed' } });
          return route.fulfill({ json: stats(days, 400 + days) });
        }
        return route.continue();
      });

      /* ---- Operations Center: visitor analytics ---- */
      await page.goto(OPS + '/admin/analytics');
      await page.locator('#total', { hasText: '430' }).waitFor();
      assert.equal(await page.locator('#chart .bar').count(), 30);
      assert.equal(await page.locator('#chart').getAttribute('role'), 'img');
      assert.match(await page.locator('#chartSummary').innerText(), /일 평균 .*최대 .*기간 페이지 조회 300회/);
      assert.match(await page.locator('table').first().innerText(), /국가\s+방문자\s+조회/);
      for (const days of ['7', '90', '30']) {
        await page.selectOption('#days', days);
        await page.locator('#rangeLabel', { hasText: days + '일' }).waitFor();
        await page.waitForFunction((n) => document.querySelectorAll('#chart .bar').length === n, Number(days));
        assert.ok(await page.locator('#chart').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'chart must not scroll horizontally (' + days + 'd)');
        assert.equal(await labelOverlaps(page, '#chart small'), 0, 'date labels overlap (' + days + 'd)');
        assert.ok(await noOverflow(page), 'page overflow ' + days + 'd');
      }
      // Race: a slow 7-day response must not overwrite a newer 90-day selection.
      let release; hold = { days: 7, promise: new Promise((r) => (release = r)) };
      await page.selectOption('#days', '7');
      await page.selectOption('#days', '90');
      await page.locator('#rangeLabel', { hasText: '90일' }).waitFor();
      release(); hold = null;
      await page.waitForTimeout(300);
      assert.equal(await page.locator('#rangeLabel').innerText(), '90일');
      assert.equal(await page.locator('#chart .bar').count(), 90);
      assert.equal(await page.locator('#total').innerText(), '490');
      // Failure keeps the previous figures and explains why.
      mode = 'fail';
      await page.locator('#refresh').click();
      await page.locator('#msg.status-error', { hasText: '이전에 불러온 통계' }).waitFor();
      assert.equal(await page.locator('#total').innerText(), '490');
      assert.ok(await page.locator('#refresh').isEnabled());
      mode = 'ok';

      /* ---- Operations Center: Academy keeps results when a refresh fails ---- */
      const reports = Object.fromEntries(['summary', 'today', 'week', 'month', 'realtime', 'learners', 'returning', 'events', 'devices', 'countries', 'channels', 'lessons', 'accuracy', 'languages', 'd1', 'd7', 'd30'].map((k) => [k, { status: 'ok', rows: [] }]));
      reports.daily = { status: 'ok', rows: Array.from({ length: 90 }, (_, i) => ({ d: [day(89 - i).replaceAll('-', '')], m: [5 + (i % 7), 6] })) };
      reports.d7 = { status: 'immature', rows: [] };
      let academyFail = false;
      await page.route('**/api/academy/analytics?**', (r) => academyFail ? r.fulfill({ status: 502, json: { error: 'academy_analytics_unavailable' } }) : r.fulfill({ json: { state: 'ok', start: '2026-09-19', end: '2026-12-17', chartStart: '2026-09-19', generatedAt: '2026-12-17T07:00:00Z', summary: { users: 36, active: 30, newUsers: 20, today: 2, week: 9, month: 30, realtime: 1, sessions: 50, engagement: 75, returnRate: 0.25, learners: 12, installs: 0, standalone: 0, mockUsers: 0, lessonCompletions: 0, d1: 0.5, d7: null, d30: null }, reports } }));
      await page.goto(OPS + '/admin/academy');
      await page.locator('#status', { hasText: '조회 완료' }).waitFor();
      assert.equal(await page.locator('#metrics .card').count(), 18);
      assert.ok(await page.locator('#trend').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'academy trend must not scroll');
      assert.equal(await labelOverlaps(page, '#trend small'), 0, 'academy labels overlap');
      assert.match(await page.locator('.card', { hasText: 'D7 유지율' }).innerText(), /관찰 기간 부족/);
      academyFail = true;
      await page.locator('#refresh').click();
      await page.locator('#status.status-error', { hasText: '이전 결과 유지' }).waitFor();
      assert.equal(await page.locator('.card', { hasText: '기간 방문 사용자' }).locator('.num').innerText(), '36');
      assert.ok(await noOverflow(page), 'academy overflow');

      /* ---- Member admin center: services hub without extra queries; nav survives loading/errors ---- */
      const calls = {}; let overviewHold = null, overviewFail = false;
      await page.unroute('**/*');
      await context.unroute('**/*');
      await context.route('**/*', async (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== SITE) return route.fulfill({ status: 204 });
        if (!u.pathname.startsWith('/api/')) return route.continue();
        calls[u.pathname] = (calls[u.pathname] || 0) + 1;
        const j = (b, s = 200) => route.fulfill({ status: s, json: b });
        if (u.pathname === '/api/members/me') return j({ user: { id: 'a', name: '운영자', email: 'owner@example.test', role: 'ADMIN', interests: '[]' } });
        if (u.pathname === '/api/members/admin-overview') { if (overviewHold) await overviewHold; if (overviewFail) return j({ error: 'x', message: '일시 오류' }, 500); return j({ total: 3, admins: 1, memberCount: 1, userCount: 1, suspendedCount: 0, openReports: 0, members: [], hasMore: false, analytics: { ...stats(30, 9), total: 9, today: 1, trend: [] } }); }
        if (u.pathname === '/api/members/admin-registration-notifications') return j({ unread: 0 });
        if (u.pathname === '/api/members/admin-inquiries') return j({ items: [], unread: 0, total: 0, hasMore: false });
        return j({ posts: [], comments: [], bookmarks: [], items: [], sessions: [] });
      });
      await page.goto(SITE + '/account/#adminOverview');
      await page.locator('[data-admin-tab="overview"][aria-pressed="true"]').waitFor();
      const before = calls['/api/members/admin-overview'] || 0;
      await page.locator('[data-admin-tab="gallery"]').click();
      await page.locator('.admin-services').waitFor();
      assert.equal(calls['/api/members/admin-overview'] || 0, before, 'services tab must not query member/analytics data');
      assert.equal(await page.locator('[data-admin-tab="gallery"]').innerText(), '서비스 운영');
      const hrefs = await page.locator('.admin-service').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      assert.deepEqual(hrefs, ['https://sssrobotics-admin.acestark-zip.workers.dev/admin/gallery', 'https://sssrobotics-admin.acestark-zip.workers.dev/admin/analytics', 'https://sssrobotics-admin.acestark-zip.workers.dev/admin/academy', '/gallery/']);
      assert.ok(await page.locator('.admin-service').evaluateAll((as) => as.every((a) => a.target === '_blank' && /noopener/.test(a.rel))));
      assert.ok(await noOverflow(page), 'account services overflow');
      // Tabs stay visible while data loads, and an error offers retry instead of wiping the menu.
      let releaseOverview; overviewHold = new Promise((r) => (releaseOverview = r));
      await page.locator('[data-admin-tab="members"]').click();
      await page.locator('.admin-loading').waitFor();
      assert.equal(await page.locator('#adminOverview .admin-tabs button').count(), 5);
      overviewFail = true; releaseOverview(); overviewHold = null;
      await page.locator('.admin-error button').waitFor();
      assert.equal(await page.locator('#adminOverview .admin-tabs button').count(), 5);
      overviewFail = false;
      await page.locator('.admin-error button').click();
      await page.locator('.admin-error').waitFor({ state: 'detached' });
      assert.equal(await page.locator('[data-admin-tab="members"]').getAttribute('aria-pressed'), 'true');
      assert.deepEqual(errors, []);
      console.log('PASS admin center audit ' + name + ' ' + width + 'px: chart scroll/labels, period race, failure retention, academy retention, services hub, persistent tabs');
      await context.close();
    }
  } finally { await browser.close(); }
}
server.close();
