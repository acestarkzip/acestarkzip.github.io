/* Test-only D1/R2 doubles backed by real SQLite (node:sqlite) so Worker SQL and the migrations run as written. */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function createD1(migrations = ['0001_gallery.sql', '0002_gallery_watermark_protection.sql']) {
  const db = new DatabaseSync(':memory:');
  for (const m of migrations) db.exec(readFileSync(new URL('./gallery-migrations/' + m, import.meta.url), 'utf8'));
  const log = [];
  return {
    raw: db, log,
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...v) { args = v.map(x => (x === undefined ? null : x)); return stmt; },
        async run() { log.push(sql); const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
        async first() { log.push(sql); return db.prepare(sql).get(...args) ?? null; },
        async all() { log.push(sql); return { results: db.prepare(sql).all(...args) }; }
      };
      return stmt;
    }
  };
}
export function createR2() {
  const objects = new Map(), writes = [];
  return {
    objects, writes,
    async put(key, data) { writes.push(key); objects.set(key, new Uint8Array(data instanceof ArrayBuffer ? data : data.buffer ? data.slice().buffer : data)); },
    async delete(key) { writes.push('delete:' + key); objects.delete(key); },
    async get(key, options) {
      const data = objects.get(key); if (!data) return null;
      const range = options?.range;
      return { body: range ? data.slice(range.offset, range.offset + range.length) : data.slice() };
    }
  };
}
