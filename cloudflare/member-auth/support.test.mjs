/* Contact form limits and admin mail: real SQL on SQLite, stubbed auth and email provider. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createD1 } from '../test-d1.mjs';

const pending = [];
globalThis.testWaitUntil = p => pending.push(p);
const source = (await readFile(new URL('./worker.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '');
const stubs = `const waitUntil=globalThis.testWaitUntil,betterAuth=()=>({options:{},api:{getSession:async()=>null},handler:async()=>new Response()}),APIError=Error,magicLink=()=>({}),getMigrations=async()=>({});\n`;
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(stubs + source).toString('base64'));

function setup({ admins = 1 } = {}) {
  const db = createD1([]);
  db.batch = async list => { const out = []; for (const s of list) out.push(await s.run()); return out; };
  db.raw.exec('CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, email TEXT, role TEXT, emailVerified INTEGER)');
  for (let i = 0; i < admins; i++) db.raw.prepare('INSERT INTO user VALUES (?,?,?,?,1)').run('a' + i, 'Admin', `admin${i}@example.test`, 'admin');
  const mails = [];
  globalThis.fetch = async (url, init) => { assert.equal(url, 'https://api.resend.com/emails'); mails.push(JSON.parse(init.body)); return new Response('{}'); };
  const env = { DB: db, BETTER_AUTH_SECRET: 'x'.repeat(32), RESEND_API_KEY: 'k', RESEND_FROM_EMAIL: 'no-reply@example.test' };
  const post = async (body, ip = '203.0.113.1') => {
    const r = await worker.fetch(new Request('https://www.sssrobotics.com/api/support/inquiries', { method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Origin: 'https://www.sssrobotics.com', 'CF-Connecting-IP': ip } }), env);
    await Promise.all(pending.splice(0));
    return r.status;
  };
  const cron = async () => { const jobs = []; await worker.scheduled({}, env, { waitUntil: p => jobs.push(p) }); await Promise.all(jobs); };
  return { env, db, mails, post, cron };
}
const feedback = { mode: 'feedback', feedback: 'bug', detail: 'login' };
const inquiry = { name: '', email: 'user@example.test', category: 'General', message: 'hello', consent: true, overseasConsent: true };
const saved = t => t.db.raw.prepare('SELECT COUNT(*) n FROM support_inquiries').get().n;

test('one visitor can send five feedbacks an hour and others are not blocked', async () => {
  const t = setup(), codes = [];
  for (let i = 0; i < 7; i++) codes.push(await t.post(feedback));
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429, 429]);
  assert.equal(await t.post(feedback, '203.0.113.2'), 201);
  assert.equal(saved(t), 6);
});
test('feedback sends no mail until the daily summary, which is a single mail per admin', async () => {
  const t = setup({ admins: 2 });
  for (let i = 0; i < 250; i++) await t.post(feedback, '198.51.100.' + i);
  assert.equal(saved(t), 200); // the site-wide hourly limit still applies
  assert.equal(t.mails.length, 0);
  await t.cron();
  assert.equal(t.mails.length, 2);
  assert.match(t.mails[0].subject, /피드백 200건, 문의 0건/);
});
test('inquiries notify at once, but at most 20 times a day; the summary covers the rest', async () => {
  const t = setup();
  assert.equal(await t.post(inquiry), 201);
  assert.equal(t.mails.length, 1);
  assert.match(t.mails[0].subject, /새로운 문의/);
  assert.ok(!JSON.stringify(t.mails).includes('user@example.test'));
  for (let i = 0; i < 30; i++) assert.equal(await t.post(inquiry, '198.51.100.' + i), 201);
  assert.equal(t.mails.length, 20);
  await t.cron();
  assert.equal(t.mails.length, 21);
  assert.match(t.mails[20].subject, /피드백 0건, 문의 31건/);
});
test('feedback and inquiry limits are separate, and inquiries keep their limit of five', async () => {
  const t = setup();
  for (let i = 0; i < 5; i++) assert.equal(await t.post(feedback), 201);
  for (let i = 0; i < 5; i++) assert.equal(await t.post(inquiry), 201);
  assert.equal(await t.post(inquiry), 429);
});
test('a quiet day sends nothing, and the stored rate key does not contain the IP', async () => {
  const t = setup();
  await t.cron();
  assert.equal(t.mails.length, 0);
  await t.post(feedback);
  const keys = t.db.raw.prepare('SELECT bucket FROM support_rate').all().map(r => r.bucket);
  assert.ok(keys.length === 2 && keys.every(k => !k.includes('203.0.113')));
  t.db.raw.exec('UPDATE support_rate SET expires_at=0');
  await t.cron();
  assert.equal(t.db.raw.prepare('SELECT COUNT(*) n FROM support_rate').get().n, 0);
});
