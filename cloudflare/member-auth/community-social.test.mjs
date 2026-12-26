import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = (await readFile(new URL("./worker.js", import.meta.url), "utf8")).replace(/^import .*;$/gm, "");
const { communitySocialMeta, communityPage, default: worker } = await import("data:text/javascript;base64," + Buffer.from(source + "\nexport { communitySocialMeta, communityPage };").toString("base64"));
const staticPage = await readFile(new URL("../../community/index.html", import.meta.url), "utf8");
const base = "https://www.sssrobotics.com";
const id = "de60d83b-e319-4f58-9d0b-db03adfb6879";
const url = (q = "") => new URL(base + "/community/" + q);
const post = { id, title: 'Robotics & "AI" <script>', body: "**A**\npublic post", updated_at: "2026-12-26 10:14:00" };

test("static Korean fallback and English list metadata use the verified brand JPEG", () => {
  assert.match(staticPage, /property="og:image" content="https:\/\/www\.sssrobotics\.com\/images\/optimized\/og-image-1200\.jpg"/);
  assert.match(staticPage, /name="robots" content="noindex,follow"/);
  const en = communitySocialMeta(url("?lang=en"), null);
  assert.match(en.title, /^Community/);
  assert.match(en.tags, /og:locale" content="en_US"/);
  assert.match(en.tags, /og:url" content="https:\/\/www\.sssrobotics\.com\/community\/\?lang=en"/);
});

test("uploaded photo, legacy editorial photo, YouTube still and brand fallback use distinct metadata", () => {
  const query = url("?post=" + id + "&lang=en");
  const photo = communitySocialMeta(query, { ...post, has_image: 1, video_id: "RYVbMafGMTc" }).tags;
  assert.match(photo, /og:image" content="https:\/\/www\.sssrobotics\.com\/api\/community\/posts\/de60d83b-e319-4f58-9d0b-db03adfb6879\/image\?v=/);
  assert.doesNotMatch(photo, /og:image:width/);
  assert.match(photo, /Robotics &amp; &quot;AI&quot; &lt;script&gt;/);
  assert.match(photo, /og:type" content="article"/);
  const jumper = communitySocialMeta(query, { ...post, id:"529afca6-a9c5-47fc-ac01-78d4236e4154", image_ref:"jumper" }).tags;
  assert.match(jumper, /og:image" content="[^"]+jumper-kingkong-technology.webp"/);
  const video = communitySocialMeta(query, { ...post, video_id:"RYVbMafGMTc" }).tags;
  assert.match(video, /og:image" content="https:\/\/i\.ytimg\.com\/vi\/RYVbMafGMTc\/hqdefault\.jpg"/);
  const fallback = communitySocialMeta(query, post).tags;
  assert.match(fallback, /og:image" content="[^"]+og-image-1200.jpg"/);
  assert.match(fallback, /og:url" content="[^"]+\?post=[^"]+&amp;lang=en"/);
  assert.match(fallback, /og:description" content="A public post"/);
});

test("existing page response rewrites only metadata, strips private request and stale cache headers", async () => {
  const original = globalThis.fetch;
  const calls = [];
  let dbCalls = 0;
  const env = { DB: { prepare(sql) {
    ++dbCalls; assert.match(sql, /p.status='published'/);
    return { bind(value) { assert.equal(value, id); return { first: async () => post }; } };
  } } };
  globalThis.fetch = async request => {
    calls.push(request);
    return new Response(staticPage, { headers: { "Content-Type":"text/html", "ETag":"old", "Cache-Control":"public,max-age=600", "Content-Length":"1" } });
  };
  try {
    const request = new Request(url("?post=" + id + "&lang=en"), { headers: { Cookie: "private=secret", "If-None-Match":"old" } });
    const result = await worker.fetch(request, env);
    const html = await result.text();
    assert.match(html, /<html lang="en">/);
    assert.match(html, /<title>Robotics &amp; &quot;AI&quot; &lt;script&gt;/);
    assert.equal((html.match(/property="og:image"/g) || []).length, 1);
    assert.equal((html.match(/name="description"/g) || []).length, 1);
    assert.match(html, /id="postList"/);
    assert.match(html, /name="robots" content="noindex,follow"/);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(result.headers.get("etag"), null);
    assert.equal(result.headers.get("content-length"), null);
    assert.equal(calls[0].url, base + "/community/");
    assert.equal(calls[0].headers.get("cookie"), null);
    assert.equal(calls[0].headers.get("if-none-match"), null);
    assert.equal(dbCalls, 1);
    const list = await worker.fetch(new Request(url("?lang=en")), env);
    assert.match(await list.text(), /<title>Community \| SSS ROBOTICS<\/title>/);
    assert.equal(dbCalls, 1);
    const hidden = await communityPage(request, { DB: { prepare() { return { bind() { return { first: async () => null }; } }; } } }, url("?post=" + id + "&lang=en"));
    assert.doesNotMatch(await hidden.text(), /public post/);
    assert.equal(hidden.headers.get("cache-control"), "no-store");
    const head = await worker.fetch(new Request(url("?post=" + id), {method:"HEAD"}), env);
    assert.equal(await head.text(), "");
    const asset = new Request(base + "/community/community.js?v=1");
    await worker.fetch(asset, env);
    assert.equal(calls.at(-1), asset);
  } finally { globalThis.fetch = original; }
});
