/* Public visitor totals: the yearly count runs once per ten minutes, whichever isolate answers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createD1 } from './test-d1.mjs';

const source = await readFile(new URL('./visitor-counter-worker.js', import.meta.url), 'utf8');
let copies = 0;
const isolate = async () => (await import('data:text/javascript;base64,' + Buffer.from(source + '\n//' + copies++).toString('base64'))).default;
const isCount = sql => sql.includes('FROM page_views WHERE visited_at >= ?');

test('isolates share one snapshot, and it expires after ten minutes or at midnight in Korea', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-26T14:45:00Z') }); // 23:45 KST
  const db = createD1([]);
  db.batch = async list => { const out = []; for (const s of list) out.push(await s.all()); return out; };
  db.raw.exec(`CREATE TABLE visitors (visitor_id TEXT, last_seen TEXT);
    CREATE TABLE daily_visitors (visitor_id TEXT, visit_date TEXT);
    CREATE TABLE page_views (visitor_id TEXT, visited_at TEXT)`);
  const view = () => db.raw.prepare('INSERT INTO page_views VALUES (?,?)').run('v', new Date().toISOString());
  const counts = () => db.log.filter(isCount).length;
  const stats = async w => (await w.fetch(new Request('https://counter.test/stats'), { DB: db })).json();
  const a = await isolate(), b = await isolate();

  view();
  assert.equal((await stats(a)).totalPageViews, 1);
  const once = counts();
  assert.ok(once > 0);
  view();
  assert.equal((await stats(a)).totalPageViews, 1);
  assert.equal((await stats(b)).totalPageViews, 1);
  assert.equal(counts(), once);

  t.mock.timers.tick(10 * 60 * 1000 + 1);
  assert.equal((await stats(b)).totalPageViews, 2);
  assert.equal(counts(), once * 2);

  t.mock.timers.tick(5 * 60 * 1000); // Snapshot still valid, but the date changed.
  const next = await stats(await isolate());
  assert.equal(next.date, '2026-12-27');
  assert.equal(next.todayPageViews, 0);
});
