import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

const source = (await readFile(new URL("./worker.js", import.meta.url), "utf8")).replace(/^import .*;$/gm, "");
const api = await import("data:text/javascript;base64," + Buffer.from(source + "\nexport { communitySource, ensureCommunitySchema, createCommunityPost, updateCommunityPost, deleteCommunityPost, listCommunityPosts, getCommunityPost, getCommunityPostImage, youtubeMedia, validatedJpeg, previewImage, getCommunitySourceImage };").toString("base64"));

test("source validation accepts only absolute HTTP(S) URLs without credentials", () => {
  const valid = { source_url: "https://www.irobotnews.com/news/articleView.html?idxno=49418", source_name: "로봇신문" };
  assert.deepEqual(api.communitySource("News", valid), { url: valid.source_url, name: valid.source_name });
  assert.deepEqual(api.communitySource("Resources", valid), { url: valid.source_url, name: valid.source_name });
  assert.equal(api.communitySource("Discussion", valid), null);
  for (const url of ["javascript:alert(1)", "data:text/html,hi", "//example.com", "https://user:password@example.com", "https://example.com/" + "a".repeat(2048)]) {
    assert.equal(api.communitySource("News", { ...valid, source_url: url }), false);
  }
  for (const name of ["", " ", undefined, "a".repeat(121)]) assert.equal(api.communitySource("Resources", { ...valid, source_name: name }), false);
});

test("create, filter, search, detail, edit and delete source links preserve old posts", async () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, image TEXT, role TEXT);
    INSERT INTO user VALUES ('a','Author',NULL,'user'),('b','Other',NULL,'user');
    CREATE TABLE community_posts (id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, title TEXT NOT NULL, body TEXT NOT NULL, topic TEXT NOT NULL, status TEXT DEFAULT 'published', created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE community_comments (id TEXT PRIMARY KEY, post_id TEXT, author_id TEXT, body TEXT, created_at TEXT);
    CREATE TABLE community_reactions (user_id TEXT, post_id TEXT, reaction TEXT);
    CREATE TABLE member_sanctions (user_id TEXT, until TEXT, reason TEXT, created_at TEXT);
    CREATE TABLE member_bookmarks (target_path TEXT);
    INSERT INTO community_posts (id, author_id, title, body, topic) VALUES ('legacy','a','Legacy','Old post','Discussion');`);
  // D1 number-indexed placeholders (e.g. reused ?1) are normalized for node:sqlite.
  const DB = {
    prepare(sql) {
      let args = [];
      const indexes = []; let max = 0;
      const normalized = sql.replace(/\?(\d*)/g, (_, n) => { const idx = n ? Number(n) : max + 1; max = Math.max(max, idx); indexes.push(idx - 1); return "?"; });
      const values = () => indexes.map(i => args[i]);
      return { bind(...v) { args = v; return this; }, async run() { return raw.prepare(normalized).run(...values()); }, async first() { return raw.prepare(normalized).get(...values()); }, async all() { return { results: raw.prepare(normalized).all(...values()) }; } };
    },
    async batch(statements) { raw.exec("BEGIN"); try { for (const stmt of statements) await stmt.run(); raw.exec("COMMIT"); } catch (err) { raw.exec("ROLLBACK"); throw err; } }
  };
  const env = { DB };
  const auth = id => ({ api: { getSession: async () => id ? { user: { id } } : null } });
  const req = (method, body) => new Request("https://www.sssrobotics.com/api/community/posts", { method, headers: { Origin: "https://www.sssrobotics.com", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  await api.ensureCommunitySchema(env);
  const post = { title: "RBQ demonstration", body: "Research bookmark", topic: "News", source_url: "https://www.irobotnews.com/news/articleView.html?idxno=49418", source_name: "로봇신문" };
  assert.equal((await api.createCommunityPost(env, auth(null), req("POST", post))).status, 401);
  assert.equal((await api.createCommunityPost(env, auth("a"), req("POST", { ...post, source_url: "javascript:alert(1)" }))).status, 400);
  const response = await api.createCommunityPost(env, auth("a"), req("POST", post));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const viewer = { id: null, role: "GUEST" };
  const list = async query => (await (await api.listCommunityPosts(env, viewer, new URL("https://www.sssrobotics.com/api/community/posts" + query))).json()).posts;
  assert.equal((await list("?topic=News"))[0].source_url, post.source_url);
  assert.equal((await list("?q=" + encodeURIComponent("로봇신문")))[0].id, id);
  assert.equal((await list("?topic=Discussion"))[0].source_url, null);
  assert.equal((await (await api.getCommunityPost(env, viewer, id)).json()).post.source_name, post.source_name);
  assert.equal((await api.updateCommunityPost(env, auth("b"), req("PATCH", post), id)).status, 403);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, topic: "Resources", source_name: "New source" }), id)).status, 200);
  assert.equal((await list("?topic=Resources"))[0].source_name, "New source");
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, topic: "Discussion" }), id)).status, 200);
  assert.equal(raw.prepare("SELECT count(*) AS n FROM community_sources").get().n, 0);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", post), id)).status, 200);
  const jpeg = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlaKKK4j5s/9k=";
  const media = { photo_mode: "replace", image_data: jpeg, image_credit: "Author", photo_permission: true, video_url: "https://youtu.be/9V_IjaDfesg?t=2s", video_title: "Example", video_credit: "Channel" };
  assert.equal(api.validatedJpeg(jpeg), jpeg);
  assert.equal(api.validatedJpeg("not-jpeg"), null);
  assert.equal(api.youtubeMedia("https://youtube.com.evil.test/watch?v=9V_IjaDfesg"), false);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, media: {...media, photo_permission:false} }), id)).status, 400);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, media }), id)).status, 200);
  let saved = (await list("?topic=News"))[0].media;
  assert.equal(saved.has_image, 1);
  assert.equal(saved.video_id, "9V_IjaDfesg");
  assert.equal(saved.video_start, 2);
  assert.equal(saved.image_data, undefined);
  assert.equal(saved.image_credit, "Author");
  const image = await api.getCommunityPostImage(env, viewer, id);
  assert.equal(image.headers.get("Content-Type"), "image/jpeg");
  assert.equal(Buffer.from(await image.arrayBuffer()).toString("base64"), jpeg);
  raw.prepare("UPDATE community_posts SET status='hidden' WHERE id=?").run(id);
  assert.equal((await api.getCommunityPostImage(env, viewer, id)).status, 404);
  raw.prepare("UPDATE community_posts SET status='published' WHERE id=?").run(id);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", post), id)).status, 200);
  assert.equal((await list("?topic=News"))[0].media.has_image, 1);
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, media: {...media, photo_mode:"keep", image_data:undefined, image_credit:"Updated"} }), id)).status, 200);
  assert.equal((await list("?topic=News"))[0].media.image_credit, "Updated");
  assert.equal((await api.updateCommunityPost(env, auth("a"), req("PATCH", { ...post, media: {photo_mode:"remove"} }), id)).status, 200);
  assert.equal((await list("?topic=News"))[0].media.has_image, 0);
  assert.equal((await api.getCommunityPostImage(env, viewer, id)).status, 404);
  assert.equal((await api.deleteCommunityPost(env, auth("a"), req("DELETE"), id)).status, 200);
  assert.equal(raw.prepare("SELECT count(*) AS n FROM community_media").get().n, 0);
  assert.equal(raw.prepare("SELECT count(*) AS n FROM community_sources").get().n, 0);
  assert.equal((await list("?topic=Discussion"))[0].id, "legacy");
});


test("the article card uses only the preview picture of the post's own source page", async () => {
  const image = api.previewImage;
  assert.equal(image('<meta property="og:image" content="https://cdn.example.com/a.jpg?w=1&amp;h=2">', "https://example.com/n"), "https://cdn.example.com/a.jpg?w=1&h=2");
  assert.equal(image("<meta content='/photo/b.jpg' property='og:image'/>", "http://news.example.com/n/1"), "https://news.example.com/photo/b.jpg");
  for (const value of ["", "javascript:alert(1)", "data:image/png;base64,AA", "http://127.0.0.1/a.jpg", "http://localhost/a.jpg", "https://u:p@example.com/a.jpg"]) {
    assert.equal(image(`<meta property="og:image" content="${value}">`, "https://example.com/n"), null);
  }
  const visited = [], original = globalThis.fetch;
  globalThis.fetch = async (url) => { visited.push(url); return new Response('<head><meta property="og:image" content="https://cdn.example.com/a.jpg"></head>', { headers: { "Content-Type": "text/html; charset=utf-8" } }); };
  const env = (source_url) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => source_url ? { source_url } : null }) }) } });
  try {
    const get = async (value) => (await (await api.getCommunitySourceImage(env(value), "id")).json()).image;
    assert.equal(await get("https://example.com/n"), "https://cdn.example.com/a.jpg");
    assert.equal(await get(null), null);
    assert.equal(await get("https://www.sssrobotics.com/api/x"), null);
    assert.equal(await get("http://169.254.169.254/latest"), null);
    assert.deepEqual(visited, ["https://example.com/n"]);
  } finally { globalThis.fetch = original; }
});
