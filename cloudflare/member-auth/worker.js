import { waitUntil } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";
import { getMigrations } from "better-auth/db/migration";

const SITE_URL = "https://www.sssrobotics.com";
const ALLOWED_ORIGINS = new Set(["https://www.sssrobotics.com", "https://sssrobotics.com"]);
const INTERESTS = new Set([
  "Physical AI", "Robot Simulation", "NVIDIA Isaac Sim", "ROS 2",
  "OpenUSD / Omniverse", "Humanoid Robotics", "Robot Vision / AI",
  "Reinforcement Learning"
]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function cleanText(value, max) {
  if (typeof value !== "string") return null;
  const valueClean = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return valueClean ? valueClean.slice(0, max) : "";
}

function requireSameOrigin(request) {
  return ALLOWED_ORIGINS.has(request.headers.get("Origin") || "");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (c) {
    return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
  });
}

async function sendEmail(env, to, subject, html) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    throw new Error("Email delivery is not configured.");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [to], subject, html })
  });
  if (!response.ok) {
    console.error("Email provider returned status:", response.status);
    throw new Error("Email delivery failed.");
  }
}

function createAuth(env) {
  if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET is not configured.");
  const mailEnabled = Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  return betterAuth({
    appName: "SSS ROBOTICS",
    baseURL: SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: [SITE_URL, "https://sssrobotics.com"],
    emailAndPassword: {
      // Do not expose password registration until transactional email is configured.
      // This guarantees every password account can verify its email and reset its password.
      enabled: mailEnabled,
      requireEmailVerification: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      sendResetPassword: mailEnabled ? function ({ user, url }) {
        waitUntil(sendEmail(
          env,
          user.email,
          "SSS ROBOTICS 비밀번호 재설정",
          "<p>비밀번호 재설정을 요청하셨습니다.</p><p><a href=\"" +
            escapeHtml(url) +
            "\">비밀번호 재설정하기</a></p><p>요청하지 않았다면 이 메일을 무시하셔도 됩니다.</p>"
        ).catch((error) => console.error("Password reset email failed:", error)));
      } : undefined
    },
    emailVerification: mailEnabled ? {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: function ({ user, url }) {
        waitUntil(sendEmail(
          env,
          user.email,
          "SSS ROBOTICS 이메일 주소 확인",
          "<p>SSS ROBOTICS 회원가입을 환영합니다.</p><p>아래 링크를 눌러 이메일 주소를 확인해 주세요.</p><p><a href=\"" +
            escapeHtml(url) +
            "\">이메일 인증하기</a></p>"
        ).catch((error) => console.error("Verification email failed:", error)));
      }
    } : undefined,
    socialProviders: googleEnabled ? {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        requireEmailVerification: true
      }
    } : {},
    plugins: mailEnabled ? [magicLink({
      expiresIn: 600,
      sendMagicLink: async ({ email, url }) => {
        await sendEmail(env, email, "SSS ROBOTICS 로그인 / Sign in",
          "<p>아래 링크로 로그인하세요. / Use the link below to sign in.</p><p><a href=\"" + escapeHtml(url) + "\">로그인 / Sign in</a></p><p>10분 후 만료됩니다. / Expires in 10 minutes.</p>");
      }
    })] : [],
    user: {
      deleteUser: {
        enabled: env.MEMBER_SELF_DELETE_ENABLED === "true",
        beforeDelete: async (user) => {
          const row = await env.DB.prepare("SELECT role FROM user WHERE id=?").bind(user.id).first();
          if (!row || row.role === "admin") throw new Error("Administrator accounts require operator review.");
        }
      },
      additionalFields: {
        bio: { type: "string", required: false, defaultValue: "", input: true },
        interests: { type: "string", required: false, defaultValue: "[]", input: true },
        locale: { type: "string", required: false, defaultValue: "ko", input: true },
        role: { type: "string", required: false, defaultValue: "member", input: false }
      }
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      backgroundTasks: { handler: waitUntil },
      useSecureCookies: true
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 8 },
        "/sign-up/email": { window: 3600, max: 5 },
        "/request-password-reset": { window: 3600, max: 3 },
        "/sign-in/social": { window: 60, max: 10 },
        "/sign-in/magic-link": { window: 3600, max: 5 }
      }
    },
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24, freshAge: 300 }
  });
}

async function sessionFor(auth, request) {
  return auth.api.getSession({ headers: request.headers });
}

async function handleAuthRequest(auth, request) {
  const response = await auth.handler(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function setupDatabase(request, env, auth) {
  const expected = env.MEMBER_SETUP_TOKEN;
  const authorization = request.headers.get("Authorization") || "";
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!expected || authorization !== "Bearer " + expected) return json({ error: "unauthorized" }, 401);

  try {
    const migrations = await getMigrations(auth.options);
    await migrations.runMigrations();

    const sql = [
      "CREATE TABLE IF NOT EXISTS member_bookmarks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, target_path TEXT NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,target_path), FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_member_bookmarks_user_created ON member_bookmarks(user_id,created_at DESC)",
      "CREATE TABLE IF NOT EXISTS community_posts (id TEXT PRIMARY KEY, author_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(author_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_community_posts_created ON community_posts(status,created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_community_posts_topic ON community_posts(topic,status,created_at DESC)",
      "CREATE TABLE IF NOT EXISTS community_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE, FOREIGN KEY(author_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id,created_at ASC)",
      "CREATE TABLE IF NOT EXISTS community_reactions (user_id TEXT NOT NULL, post_id TEXT NOT NULL, reaction TEXT NOT NULL DEFAULT 'like', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,post_id,reaction), FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE, FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE)"
    ];
    await env.DB.batch(sql.map(function (statement) { return env.DB.prepare(statement); }));
    return json({ success: true, message: "Member authentication and community tables are ready." });
  } catch (error) {
    console.error("Member database setup failed:", error);
    return json({ error: "database_setup_failed" }, 500);
  }
}

async function memberMe(request, auth, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const data = await sessionFor(auth, request);
  if (!data || !data.user) return json({ authenticated: false, role: "GUEST" });

  let interests = [];
  try {
    const parsed = JSON.parse(data.user.interests || "[]");
    if (Array.isArray(parsed)) interests = parsed.filter(function (item) { return INTERESTS.has(item); });
  } catch (_) {}

  return json({
    authenticated: true,
    role: (await env.DB.prepare("SELECT role FROM user WHERE id=?").bind(data.user.id).first())?.role === "admin" ? "ADMIN" : "MEMBER",
    user: {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      emailVerified: Boolean(data.user.emailVerified),
      image: data.user.image || null,
      bio: data.user.bio || "",
      interests: interests,
      locale: data.user.locale || "ko"
    }
  });
}

async function updateProfile(request, auth) {
  if (request.method !== "PATCH") return json({ error: "method_not_allowed" }, 405);
  if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 16384) return json({ error: "request_too_large" }, 413);
  const session = await sessionFor(auth, request);
  if (!session || !session.user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); }
  catch (_) { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request_body" }, 400);

  const update = {};
  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    const name = cleanText(body.name, 60);
    if (!name) return json({ error: "invalid_name" }, 400);
    update.name = name;
  }
  if (Object.prototype.hasOwnProperty.call(body, "bio")) update.bio = cleanText(body.bio, 400);
  if (Object.prototype.hasOwnProperty.call(body, "locale")) {
    if (!["ko", "en"].includes(body.locale)) return json({ error: "invalid_locale" }, 400);
    update.locale = body.locale;
  }
  if (Object.prototype.hasOwnProperty.call(body, "interests")) {
    if (!Array.isArray(body.interests) || body.interests.length > 8 ||
        body.interests.some(function (item) { return !INTERESTS.has(item); })) {
      return json({ error: "invalid_interests" }, 400);
    }
    update.interests = JSON.stringify(Array.from(new Set(body.interests)));
  }
  if (!Object.keys(update).length) return json({ error: "no_profile_fields" }, 400);

  try {
    const result = await auth.api.updateUser({ headers: request.headers, body: update });
    return json({ success: true, user: result && result.user ? result.user : null });
  } catch (error) {
    console.error("Profile update failed:", error);
    return json({ error: "profile_update_failed" }, 400);
  }
}

async function communityPosts(request, env, auth, url) {
  if (request.method === "GET" && url.pathname === "/api/community/posts") {
    const topic = cleanText(url.searchParams.get("topic") || "", 60);
    const statement = topic
      ? env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image,(SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) AS comment_count FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.status='published' AND p.topic=? ORDER BY p.created_at DESC LIMIT 30").bind(topic)
      : env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image,(SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) AS comment_count FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.status='published' ORDER BY p.created_at DESC LIMIT 30");
    const result = await statement.all();
    const viewer = await sessionFor(auth, request);
    const owned = viewer?.user ? await env.DB.prepare("SELECT id FROM community_posts WHERE author_id=?").bind(viewer.user.id).all() : {results:[]};
    const ids = new Set(owned.results.map(x=>x.id));
    return json({ posts: (result.results || []).map(p=>({...p,owned:ids.has(p.id)})) });
  }

  if (request.method === "POST" && url.pathname === "/api/community/posts") {
    if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 16384) return json({ error: "request_too_large" }, 413);
    const session = await sessionFor(auth, request);
    if (!session || !session.user) return json({ error: "authentication_required" }, 401);
    let body;
    try { body = await request.json(); }
    catch (_) { return json({ error: "invalid_json" }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request_body" }, 400);

    const title = cleanText(body.title, 120);
    const content = cleanText(body.body, 12000);
    const topic = cleanText(body.topic, 60);
    const allowedTopics = new Set(["Physical AI", "Simulation", "ROS 2", "OpenUSD", "Humanoid", "Q&A", "Showcase"]);
    if (!title || !content || !allowedTopics.has(topic)) return json({ error: "invalid_post" }, 400);

    const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_posts WHERE author_id=? AND created_at>=datetime('now','-1 hour')").bind(session.user.id).first();
    if (Number(recent && recent.count || 0) >= 5) return json({ error: "posting_rate_limited" }, 429);

    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO community_posts (id,author_id,title,body,topic) VALUES (?,?,?,?,?)").bind(id, session.user.id, title, content, topic).run();
    return json({ success: true, id }, 201);
  }

  const detail = url.pathname.match(/^\/api\/community\/posts\/([0-9a-f-]{36})$/i);
  if (detail && request.method === "GET") {
    const post = await env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.id=? AND p.status='published'").bind(detail[1]).first();
    if (!post) return json({ error: "post_not_found" }, 404);
    const comments = await env.DB.prepare("SELECT c.id,c.body,c.created_at,u.name AS author_name,u.image AS author_image FROM community_comments c JOIN user u ON u.id=c.author_id WHERE c.post_id=? ORDER BY c.created_at ASC LIMIT 100").bind(detail[1]).all();
    const viewer = await sessionFor(auth, request);
    const owned = viewer?.user ? await env.DB.prepare("SELECT id FROM community_comments WHERE post_id=? AND author_id=?").bind(detail[1],viewer.user.id).all() : {results:[]};
    const ids = new Set(owned.results.map(x=>x.id));
    return json({ post: post, comments: (comments.results || []).map(c=>({...c,owned:ids.has(c.id)})) });
  }

  const comment = url.pathname.match(/^\/api\/community\/posts\/([0-9a-f-]{36})\/comments$/i);
  if (comment && request.method === "POST") {
    if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 8192) return json({ error: "request_too_large" }, 413);
    const session = await sessionFor(auth, request);
    if (!session || !session.user) return json({ error: "authentication_required" }, 401);
    let body;
    try { body = await request.json(); }
    catch (_) { return json({ error: "invalid_json" }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request_body" }, 400);
    const content = cleanText(body.body, 3000);
    if (!content) return json({ error: "invalid_comment" }, 400);

    const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(comment[1]).first();
    if (!post) return json({ error: "post_not_found" }, 404);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_comments WHERE author_id=? AND created_at>=datetime('now','-1 hour')").bind(session.user.id).first();
    if (Number(recent && recent.count || 0) >= 20) return json({ error: "comment_rate_limited" }, 429);

    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO community_comments (id,post_id,author_id,body) VALUES (?,?,?,?)").bind(id, comment[1], session.user.id, content).run();
    return json({ success: true, id }, 201);
  }

  return json({ error: "not_found" }, 404);
}

async function bookmarks(request, env, auth) {
  if (request.method !== "GET") {
    if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 4096) return json({ error: "request_too_large" }, 413);
  }
  const session = await sessionFor(auth, request);
  if (!session || !session.user) return json({ error: "authentication_required" }, 401);

  if (request.method === "GET") {
    const rows = await env.DB.prepare("SELECT id,target_path,title,created_at FROM member_bookmarks WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(session.user.id).all();
    return json({ bookmarks: rows.results || [] });
  }

  let body;
  try { body = await request.json(); }
  catch (_) { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request_body" }, 400);
  const path = cleanText(body.path, 500);
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("..") || path.startsWith("/api/")) {
    return json({ error: "invalid_bookmark_path" }, 400);
  }

  if (request.method === "POST") {
    const title = cleanText(body.title, 180) || path;
    await env.DB.prepare("INSERT INTO member_bookmarks (id,user_id,target_path,title) VALUES (?,?,?,?) ON CONFLICT(user_id,target_path) DO NOTHING").bind(crypto.randomUUID(), session.user.id, path, title).run();
    return json({ success: true });
  }
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM member_bookmarks WHERE user_id=? AND target_path=?").bind(session.user.id, path).run();
    return json({ success: true });
  }
  return json({ error: "method_not_allowed" }, 405);
}

async function auditedMutation(env, actor, statement, action, target) {
  const results = await env.DB.batch([
    statement,
    env.DB.prepare("INSERT INTO admin_audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()>0").bind(crypto.randomUUID(),actor.id,action,target)
  ]);
  return results[0];
}

async function management(request, env, auth, url) {
  const session = await sessionFor(auth, request);
  if (!session?.user) return json({error:"authentication_required"},401);
  const actor = await env.DB.prepare("SELECT id,role FROM user WHERE id=?").bind(session.user.id).first();
  if (!actor) return json({error:"authentication_required"},401);
  const admin = actor.role === "admin";
  if (request.method !== "GET" && !requireSameOrigin(request)) return json({error:"origin_not_allowed"},403);
  if (url.pathname === "/api/members/admin/audit" && request.method === "GET") {
    if (!admin) return json({error:"forbidden"},403);
    const rows=await env.DB.prepare("SELECT id,actor_id,action,target_id,created_at FROM admin_audit_log ORDER BY created_at DESC,id DESC LIMIT 100").all();
    return json({logs:rows.results || []});
  }
  if (url.pathname === "/api/members/admin/users" && request.method === "GET") {
    if (!admin) return json({error:"forbidden"},403);
    const rows = await env.DB.prepare("SELECT id,name,email,role,createdAt FROM user ORDER BY createdAt DESC LIMIT 100").all();
    return json({users:rows.results || []});
  }
  if (url.pathname === "/api/members/admin/posts" && request.method === "GET") {
    if (!admin) return json({error:"forbidden"},403);
    const rows = await env.DB.prepare("SELECT id,title,status,created_at FROM community_posts ORDER BY created_at DESC LIMIT 100").all();
    return json({posts:rows.results || []});
  }
  if (url.pathname === "/api/members/manage/reports" && request.method === "POST") {
    const raw = await request.text();
    if (raw.length > 4096) return json({error:"request_too_large"},413);
    let body; try { body=JSON.parse(raw); } catch (_) { return json({error:"invalid_json"},400); }
    const reason=cleanText(body?.reason,500);
    if (!reason || typeof body?.postId !== "string") return json({error:"invalid_report"},400);
    const post=await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(body.postId).first();
    if (!post) return json({error:"not_found"},404);
    const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM community_reports WHERE reporter_id=? AND created_at>=datetime('now','-1 hour')").bind(actor.id).first();
    if (count.n>=5) return json({error:"report_rate_limited"},429);
    await env.DB.prepare("INSERT INTO community_reports(id,reporter_id,post_id,reason) VALUES(?,?,?,?) ON CONFLICT(reporter_id,post_id) DO NOTHING").bind(crypto.randomUUID(),actor.id,post.id,reason).run();
    return json({success:true});
  }
  if (url.pathname === "/api/members/admin/reports" && request.method === "GET") {
    if (!admin) return json({error:"forbidden"},403);
    const rows=await env.DB.prepare("SELECT r.id,r.post_id,r.reason,r.status,r.created_at,p.title FROM community_reports r JOIN community_posts p ON p.id=r.post_id ORDER BY r.created_at DESC LIMIT 100").all();
    return json({reports:rows.results || []});
  }
  const report=url.pathname.match(/^\/api\/members\/admin\/reports\/([0-9a-f-]{36})$/i);
  if (report && request.method === "PATCH") {
    if (!admin) return json({error:"forbidden"},403);
    const raw=await request.text();
    if (raw.length>1024) return json({error:"request_too_large"},413);
    let body; try { body=JSON.parse(raw); } catch (_) { return json({error:"invalid_json"},400); }
    if (!["resolved","dismissed"].includes(body?.status)) return json({error:"invalid_status"},400);
    const result=await auditedMutation(env,actor,env.DB.prepare("UPDATE community_reports SET status=? WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM user WHERE id=? AND role='admin')").bind(body.status,report[1],actor.id),"report_"+body.status,report[1]);
    return result.meta.changes ? json({success:true}) : json({error:"not_found_or_closed"},404);
  }
  const match = url.pathname.match(/^\/api\/members\/manage\/(posts|comments)\/([0-9a-f-]{36})$/i);
  if (!match) return json({error:"not_found"},404);
  const isPost = match[1].toLowerCase() === "posts";
  const table = isPost ? "community_posts" : "community_comments";
  const row = await env.DB.prepare("SELECT author_id FROM "+table+" WHERE id=?").bind(match[2]).first();
  if (!row) return json({error:"not_found"},404);
  if (row.author_id !== actor.id && !admin) return json({error:"forbidden"},403);
  if (request.method === "DELETE") {
    const statement=env.DB.prepare("DELETE FROM "+table+" WHERE id=? AND (author_id=? OR EXISTS(SELECT 1 FROM user WHERE id=? AND role='admin'))").bind(match[2],actor.id,actor.id);
    const result=admin ? await auditedMutation(env,actor,statement,match[1]+"_delete",match[2]) : await statement.run();
    return result.meta.changes ? json({success:true}) : json({error:"not_found_or_forbidden"},404);
  }
  if (request.method !== "PATCH") return json({error:"method_not_allowed"},405);
  const raw = await request.text();
  if (raw.length > 16384) return json({error:"request_too_large"},413);
  let body;
  try { body=JSON.parse(raw); } catch (_) { return json({error:"invalid_json"},400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({error:"invalid_request_body"},400);
  if (admin && isPost && ["published","hidden"].includes(body.status)) {
    const result=await auditedMutation(env,actor,env.DB.prepare("UPDATE community_posts SET status=? WHERE id=? AND status<>? AND EXISTS(SELECT 1 FROM user WHERE id=? AND role='admin')").bind(body.status,match[2],body.status,actor.id),"post_"+body.status,match[2]);
    return result.meta.changes ? json({success:true}) : json({error:"not_found_or_unchanged"},409);
  }
  if (row.author_id !== actor.id) return json({error:"forbidden"},403);
  const content=cleanText(body.body,isPost?12000:3000);
  if (!content) return json({error:"invalid_content"},400);
  if (isPost) {
    const title=cleanText(body.title,120);
    if (!title) return json({error:"invalid_title"},400);
    await env.DB.prepare("UPDATE community_posts SET title=?,body=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND author_id=?").bind(title,content,match[2],actor.id).run();
  } else {
    await env.DB.prepare("UPDATE community_comments SET body=? WHERE id=? AND author_id=?").bind(content,match[2],actor.id).run();
  }
  return json({success:true});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.DB) return json({ error: "database_binding_missing" }, 503);

    let auth;
    try { auth = createAuth(env); }
    catch (error) {
      console.error("Member auth initialization failed:", error);
      return json({ error: "member_auth_not_configured" }, 503);
    }

    if (url.pathname === "/api/members/setup-database") return setupDatabase(request, env, auth);
    if (url.pathname.startsWith("/api/auth/")) return handleAuthRequest(auth, request);

    try {
      if (url.pathname === "/api/members/config" && request.method === "GET") {
        return json({
          selfDeleteEnabled: env.MEMBER_SELF_DELETE_ENABLED === "true",
          magicLinkEnabled: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
          emailPasswordEnabled: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
          googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
        });
      }
      if (url.pathname === "/api/members/me") return memberMe(request, auth, env);
      if (url.pathname.startsWith("/api/members/admin/") || url.pathname.startsWith("/api/members/manage/")) return await management(request, env, auth, url);
      if (url.pathname === "/api/members/profile") return updateProfile(request, auth);
      if (url.pathname === "/api/community/posts" || url.pathname.startsWith("/api/community/posts/")) {
        return communityPosts(request, env, auth, url);
      }
      if (url.pathname === "/api/community/bookmarks") return bookmarks(request, env, auth);
      return json({ error: "not_found" }, 404);
    } catch (error) {
      console.error("Member API request failed:", error);
      return json({ error: "request_failed" }, 500);
    }
  }
};
