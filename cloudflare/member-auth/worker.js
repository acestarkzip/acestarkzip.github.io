import { waitUntil } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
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

// Members who leave keep their discussions in the community: their posts and comments move to
// this one shared row. Its email is not an address, so nobody can sign in to it.
const WITHDRAWN_ID = "withdrawn-member";
async function keepWithdrawnContent(env, id) {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt","role") VALUES (?,?,?,0,?,?,?)').bind(WITHDRAWN_ID, "탈퇴한 회원", WITHDRAWN_ID, now, now, "withdrawn"),
    env.DB.prepare("UPDATE community_posts SET author_id=? WHERE author_id=?").bind(WITHDRAWN_ID, id),
    env.DB.prepare("UPDATE community_comments SET author_id=? WHERE author_id=?").bind(WITHDRAWN_ID, id)
  ]);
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
      // Password sign-in is retired: members use one-click methods (Google, email link).
      enabled: false,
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
        enabled: true,
        beforeDelete: async (user, request) => {
          if (await storedRole(env,user.id)==="ADMIN") throw new APIError("FORBIDDEN",{message:"Administrator accounts cannot be deleted through self-service."});
          // Only a page that told the member the content stays sends this; otherwise it is all deleted.
          if (request?.headers.get("X-Community-Content") === "keep") await keepWithdrawnContent(env, user.id);
        }
      },
      additionalFields: {
        bio: { type: "string", required: false, defaultValue: "", input: true },
        interests: { type: "string", required: false, defaultValue: "[]", input: true },
        locale: { type: "string", required: false, defaultValue: "ko", input: true },
        role: { type: "string", required: false, defaultValue: "user", input: false }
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
    // Each account keeps its newest MAX_SESSIONS_PER_USER sessions (phone, PC, app…);
    // older ones are removed atomically (rowid breaks equal creation timestamp ties).
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            await env.DB.prepare(
              'DELETE FROM "session" WHERE "userId" = ? AND "id" NOT IN (SELECT "id" FROM "session" WHERE "userId" = ? ORDER BY "createdAt" DESC, rowid DESC LIMIT ' + MAX_SESSIONS_PER_USER + ')'
            ).bind(session.userId, session.userId).run();
          }
        }
      },
      user: {
        create: {
          // Every sign-up starts as "연구원-xxxx". The Google account name is never published;
          // the welcome screen asks for a nickname.
          before: async (user) => ({ data: Object.assign({}, user, { name: "연구원-" + crypto.randomUUID().slice(0, 4) }) }),
          after: async (user) => {
            try {
              await ensureAppSchema(env);
              await env.DB.prepare("INSERT OR IGNORE INTO member_welcome (user_id) VALUES (?)").bind(user.id).run();
            } catch (error) { console.error("Welcome record failed:", error); }
          }
        },
        update: {
          before: async (data) => {
            if (Object.prototype.hasOwnProperty.call(data, "name") && isReservedName(data.name)) {
              throw new APIError("BAD_REQUEST", { message: "This display name is reserved." });
            }
          }
        }
      }
    },
    session: { freshAge: 600, expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } }
  });
}

// Better Auth reads the whole database schema when an instance starts, so one ready
// instance is reused per isolate. It is stored only after initialization finishes: a
// Worker request must not wait on work that another request started.
let readyAuth = null;
async function authFor(env) {
  if (readyAuth && readyAuth.db === env.DB) return readyAuth.auth;
  const auth = createAuth(env);
  await auth.$context;
  readyAuth = { db: env.DB, auth };
  return auth;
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
    readyAuth = null; // The next request reads the updated schema.

    const sql = [
      "CREATE TABLE IF NOT EXISTS member_bookmarks (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, target_path TEXT NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,target_path), FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_member_bookmarks_user_created ON member_bookmarks(user_id,created_at DESC)",
      "CREATE TABLE IF NOT EXISTS community_posts (id TEXT PRIMARY KEY, author_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, topic TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(author_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_community_posts_created ON community_posts(status,created_at DESC)",
      "CREATE INDEX IF NOT EXISTS idx_community_posts_topic ON community_posts(topic,status,created_at DESC)",
      "CREATE TABLE IF NOT EXISTS community_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author_id TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE, FOREIGN KEY(author_id) REFERENCES user(id) ON DELETE CASCADE)",
      "CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id,created_at ASC)",
      "CREATE TABLE IF NOT EXISTS community_reactions (user_id TEXT NOT NULL, post_id TEXT NOT NULL, reaction TEXT NOT NULL DEFAULT 'like', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,post_id,reaction), FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE, FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE)",
      ...COMMUNITY_SCHEMA,
      ...MEMBER_SCHEMA
    ];
    await env.DB.batch(sql.map(function (statement) { return env.DB.prepare(statement); }));
    return json({ success: true, message: "Member authentication and community tables are ready." });
  } catch (error) {
    console.error("Member database setup failed:", error);
    return json({ error: "database_setup_failed" }, 500);
  }
}

async function storedRole(env,id) {
  const row=await env.DB.prepare("SELECT role FROM user WHERE id=?").bind(id).first();
  const role=String(row?.role||"").toLowerCase();
  return ["admin","administrator"].includes(role)?"ADMIN":role==="member"?"MEMBER":"USER";
}
async function adminRoleChange(request,env,auth){
  if(request.method!=="PATCH")return json({error:"method_not_allowed"},405);
  if(!requireSameOrigin(request))return json({error:"origin_not_allowed"},403);
  const session=await sessionFor(auth,request);
  if(!session?.user)return json({error:"authentication_required"},401);
  if(await storedRole(env,session.user.id)!=="ADMIN")return json({error:"forbidden"},403);
  let body;try{body=await request.json();}catch(e){return json({error:"invalid_json"},400);}
  if(!body||typeof body.id!=="string"||body.id.length>128||!["user","member"].includes(body.role)||!["user","member"].includes(body.previous))return json({error:"invalid_request"},400);
  if(body.id===session.user.id)return json({error:"protected_account"},403);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS member_role_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, target_id TEXT NOT NULL, old_role TEXT NOT NULL, new_role TEXT NOT NULL, changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const results=await env.DB.batch([
    env.DB.prepare("UPDATE user SET role=? WHERE id=? AND lower(role)=? AND EXISTS (SELECT 1 FROM user WHERE id=? AND lower(role) IN ('admin','administrator'))").bind(body.role,body.id,body.previous,session.user.id),
    env.DB.prepare("INSERT INTO member_role_audit(id,actor_id,target_id,old_role,new_role) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.user.id,body.id,body.previous,body.role)
  ]);
  if(!results[0].meta.changes)return json({error:"role_conflict_or_protected"},409);
  const target=await env.DB.prepare("SELECT name FROM user WHERE id=?").bind(body.id).first();
  await audit(env,session.user.id,body.id,target?.name||"","role_change",body.previous+" → "+body.role);
  if(body.role==="member")await env.DB.prepare("UPDATE member_upgrade_requests SET status='approved',decided_by=?,decided_at=CURRENT_TIMESTAMP WHERE user_id=? AND status='pending'").bind(session.user.id,body.id).run();
  return json({ok:true});
}
function kstDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return v.year + "-" + v.month + "-" + v.day;
}
function shiftDate(s, n) {
  const p = s.split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1]-1, p[2]+n)).toISOString().slice(0,10);
}
// Cache aggregate results only; never cache authenticated responses or sessions.
const aggregateCache = new WeakMap();
async function getStats(db, days) {
  let entries = aggregateCache.get(db);
  if (!entries) { entries = new Map(); aggregateCache.set(db, entries); }
  const key = kstDate() + ':' + days;
  const now = Date.now();
  const existing = entries.get(key);
  if (existing && existing.expires > now) return existing.value;
  for (const [k, entry] of entries) if (entry.expires <= now) entries.delete(k);
  const value = await getStatsUncached(db, days);
  entries.set(key, { expires: Date.now() + 120 * 1000, value });
  return value;
}

function koreaMidnightUtc(day) {
  return new Date(Date.parse(day + "T00:00:00+09:00")).toISOString();
}
async function getStatsUncached(db, days) {
  const today = kstDate();
  const yesterday = shiftDate(today, -1);
  const start = shiftDate(today, -(days - 1));
  const rollingCutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

  const categoryExpr = "CASE " +
    "WHEN LOWER(page_path) LIKE '%dli-%' THEN 'NVIDIA DLI' " +
    "WHEN LOWER(page_path) LIKE '%openusd%' THEN 'OpenUSD' " +
    "WHEN LOWER(page_path) LIKE '%isaac-sim%' THEN 'Isaac Sim' " +
    "WHEN LOWER(page_path) LIKE '%ros2%' OR LOWER(page_path) LIKE '%ros-2%' THEN 'ROS 2' " +
    "WHEN LOWER(page_path) LIKE '%physical-ai%' THEN 'Physical AI' " +
    "WHEN LOWER(page_path) LIKE '%deep-learning%' THEN 'Deep Learning' " +
    "WHEN LOWER(page_path) LIKE '%machine-learning%' THEN 'Machine Learning' " +
    "WHEN LOWER(page_path) LIKE '%python%' THEN 'Python' " +
    "WHEN LOWER(page_path) LIKE '%linux%' THEN 'Linux' " +
    "WHEN LOWER(page_path) LIKE '%llm%' THEN 'LLM / AI' " +
    "WHEN LOWER(page_path) LIKE '%cpp%' OR LOWER(page_path) LIKE '%c-plus-plus%' THEN 'C++' " +
    "WHEN LOWER(page_path) LIKE '%project%' THEN 'Projects' " +
    "WHEN LOWER(page_path) LIKE '%nvidia%' THEN 'NVIDIA' " +
    "ELSE 'Other' END";

  const rangeFilter = "visited_at >= ? AND visited_at < ?";
  const rangeStart = koreaMidnightUtc(start), rangeEnd = koreaMidnightUtc(shiftDate(today, 1));
  const archiveFilter = "(page_path LIKE '/archive/%' OR page_path LIKE '/en/archive/%') AND page_path NOT IN ('/archive/','/en/archive/')";
  const q = [
    db.prepare("SELECT COUNT(*) n FROM visitors WHERE last_seen >= ?").bind(rollingCutoff),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(today),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(yesterday),
    db.prepare("SELECT COUNT(*) n FROM page_views WHERE visited_at >= ?").bind(rollingCutoff),
    db.prepare("SELECT COUNT(*) n FROM page_views WHERE visited_at >= ? AND visited_at < ?").bind(koreaMidnightUtc(today), rangeEnd),
    db.prepare("SELECT visit_date d,COUNT(*) n FROM daily_visitors WHERE visit_date>=? AND visit_date<=? GROUP BY visit_date").bind(start,today),
    db.prepare("SELECT date(visited_at,'+9 hours') d,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY date(visited_at,'+9 hours')").bind(rangeStart,rangeEnd),
    db.prepare("SELECT page_path p,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY page_path ORDER BY n DESC LIMIT 12").bind(rangeStart,rangeEnd),
    db.prepare("SELECT CASE WHEN page_path='/en' OR page_path LIKE '/en/%' THEN 'English' ELSE 'Korean' END lang,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY lang").bind(rangeStart,rangeEnd),
    db.prepare("SELECT country,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE country IS NOT NULL AND country<>'XX' AND " + rangeFilter + " GROUP BY country ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT country,region,city,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE city IS NOT NULL AND city<>'' AND " + rangeFilter + " GROUP BY country,region,city ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT device_type device,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE device_type IS NOT NULL AND " + rangeFilter + " GROUP BY device_type ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT browser,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE browser IS NOT NULL AND " + rangeFilter + " GROUP BY browser ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT operating_system os,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE operating_system IS NOT NULL AND " + rangeFilter + " GROUP BY operating_system ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT CASE WHEN utm_source IS NOT NULL AND utm_source<>'' THEN utm_source || CASE WHEN utm_medium IS NOT NULL AND utm_medium<>'' THEN ' / ' || utm_medium ELSE '' END WHEN referrer_host IS NOT NULL AND referrer_host<>'' THEN referrer_host ELSE 'No external referrer / Unattributed' END source,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + rangeFilter + " GROUP BY source ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT utm_source source,utm_medium medium,utm_campaign campaign,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE utm_campaign IS NOT NULL AND utm_campaign<>'' AND " + rangeFilter + " GROUP BY utm_source,utm_medium,utm_campaign ORDER BY pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT " + categoryExpr + " category,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + archiveFilter + " AND " + rangeFilter + " GROUP BY category ORDER BY pageViews DESC,visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT page_path path," + categoryExpr + " category,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + archiveFilter + " AND " + rangeFilter + " GROUP BY page_path ORDER BY pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT COUNT(*) total, SUM(CASE WHEN device_type IS NOT NULL AND device_type<>'' AND device_type<>'unknown' THEN 1 ELSE 0 END) device, SUM(CASE WHEN country IS NOT NULL AND country<>'' AND country<>'XX' THEN 1 ELSE 0 END) geo, SUM(CASE WHEN (referrer_host IS NOT NULL AND referrer_host<>'') OR (utm_source IS NOT NULL AND utm_source<>'') THEN 1 ELSE 0 END) attributed FROM page_views WHERE " + rangeFilter).bind(rangeStart,rangeEnd)
  ];

  const r = await db.batch(q);
  const n = index => Number(r[index].results[0] && r[index].results[0].n || 0);
  const vd = new Map((r[5].results || []).map(x => [x.d, Number(x.n)]));
  const pv = new Map((r[6].results || []).map(x => [x.d, Number(x.n)]));
  const daily = [];
  for (let i = 0; i < days; i++) {
    const date = shiftDate(start, i);
    daily.push({ date, visitors: vd.get(date) || 0, pageViews: pv.get(date) || 0 });
  }
  const deviceRows = (r[11].results || []).map(x => ({
    device: String(x.device || "unknown"),
    visitors: Number(x.visitors || 0),
    pageViews: Number(x.pageViews || 0)
  }));
  const periodPageViews = Number(r[18].results[0] && r[18].results[0].total || 0);
  const classifiedDevicePageViews = Number(r[18].results[0] && r[18].results[0].device || 0);
  const mobilePageViews = deviceRows.filter(row => row.device === "mobile").reduce((sum, row) => sum + row.pageViews, 0);
  const geoPageViews = Number(r[18].results[0] && r[18].results[0].geo || 0);
  const attributedPageViews = Number(r[18].results[0] && r[18].results[0].attributed || 0);

  return {
    date: today, timeZone: "Asia/Seoul", generatedAt: new Date().toISOString(),
    rangeDays: days, retentionDays: 365,
    summary: {
      totalVisitors: n(0), todayVisitors: n(1), yesterdayVisitors: n(2),
      totalPageViews: n(3), todayPageViews: n(4)
    },
    daily,
    topPages: (r[7].results || []).map(x => ({ path: String(x.p || "/"), pageViews: Number(x.n) })),
    languageBreakdown: (r[8].results || []).map(x => ({ language: String(x.lang), pageViews: Number(x.n) })),
    countries: (r[9].results || []).map(x => ({ country: String(x.country || "XX"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    cities: (r[10].results || []).map(x => ({ country: String(x.country || "XX"), region: String(x.region || ""), city: String(x.city || ""), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    devices: deviceRows,
    deviceSummary: {
      periodPageViews,
      classifiedDevicePageViews,
      mobilePageViews,
      mobileSharePercent: classifiedDevicePageViews ? Math.round(mobilePageViews / classifiedDevicePageViews * 100) : 0,
      deviceCoveragePercent: periodPageViews ? Math.round(classifiedDevicePageViews / periodPageViews * 100) : 0,
      geoPageViews,
      geoCoveragePercent: periodPageViews ? Math.round(geoPageViews / periodPageViews * 100) : 0,
      attributedPageViews,
      attributionCoveragePercent: periodPageViews ? Math.round(attributedPageViews / periodPageViews * 100) : 0
    },
    browsers: (r[12].results || []).map(x => ({ browser: String(x.browser || "unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    operatingSystems: (r[13].results || []).map(x => ({ os: String(x.os || "unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    trafficSources: (r[14].results || []).map(x => ({ source: String(x.source || "Direct / Unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    campaigns: (r[15].results || []).map(x => ({ source: String(x.source || ""), medium: String(x.medium || ""), campaign: String(x.campaign || ""), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    categoryBreakdown: (r[16].results || []).map(x => ({ category: String(x.category || "Other"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    topArticles: (r[17].results || []).map(x => ({ path: String(x.path || ""), category: String(x.category || "Other"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) }))
  };
}
// Per-admin durable registration acknowledgement. Existing members are baselined on first use.
async function adminRegistrationNotifications(request,env,auth){
  if(!["GET","POST"].includes(request.method))return json({error:"method_not_allowed"},405);
  const session=await sessionFor(auth,request);
  if(!session?.user)return json({error:"authentication_required"},401);
  if(await storedRole(env,session.user.id)!=="ADMIN")return json({error:"forbidden"},403);
  if(request.method==="POST"&&!requireSameOrigin(request))return json({error:"origin_not_allowed"},403);
  const id=session.user.id;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_registration_seen (admin_id TEXT NOT NULL, member_id TEXT NOT NULL, PRIMARY KEY(admin_id,member_id))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_registration_initialized (admin_id TEXT PRIMARY KEY)").run();
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO admin_registration_seen SELECT ?,id FROM user WHERE NOT EXISTS (SELECT 1 FROM admin_registration_initialized WHERE admin_id=?)").bind(id,id),
    env.DB.prepare("INSERT OR IGNORE INTO admin_registration_initialized(admin_id) VALUES (?)").bind(id)
  ]);
  if(request.method==="POST"){
    const data=await request.json();
    if(!Array.isArray(data.ids)||data.ids.length>50||data.ids.some(x=>typeof x!=="string"||x.length>256))return json({error:"invalid_ids"},400);
    if(data.ids.length)await env.DB.batch(data.ids.map(memberId=>env.DB.prepare("INSERT OR IGNORE INTO admin_registration_seen SELECT ?,id FROM user WHERE id=?").bind(id,memberId)));
  }
  const row=await env.DB.prepare("SELECT COUNT(*) n FROM user u WHERE u.id<>'withdrawn-member' AND NOT EXISTS (SELECT 1 FROM admin_registration_seen s WHERE s.admin_id=? AND s.member_id=u.id)").bind(id).first();
  return json({unread:Number(row?.n||0)});
}

async function adminOverview(request,env,auth){
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const session=await sessionFor(auth,request);
  if(!session?.user)return json({error:"authentication_required"},401);
  if(await storedRole(env,session.user.id)!=="ADMIN")return json({error:"forbidden"},403);
  const counts=await env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN lower(role) IN ('admin','administrator') THEN 1 ELSE 0 END) admins, SUM(CASE WHEN lower(role)='member' THEN 1 ELSE 0 END) member_count FROM user WHERE id<>'withdrawn-member'").first();
  const url=new URL(request.url);
  const q=(url.searchParams.get("q")||"").trim().slice(0,100);
  const page=Math.min(100000,Math.max(0,Math.floor(Number(url.searchParams.get("page"))||0)));
  const filters={all:"1=1",user:"lower(u.role)='user'",member:"lower(u.role)='member'",admin:"lower(u.role) IN ('admin','administrator')",suspended:"sa.user_id IS NOT NULL",pending:"ur.status='pending'"};
  const filter=Object.hasOwn(filters,url.searchParams.get("role"))?url.searchParams.get("role"):"all";
  const members=await env.DB.prepare("SELECT u.id,u.name,u.email,u.emailVerified,u.role,u.createdAt,"+
    "(SELECT MAX(s.\"updatedAt\") FROM \"session\" s WHERE s.\"userId\"=u.id) AS lastActiveAt,"+
    "(SELECT COUNT(*) FROM community_posts p WHERE p.author_id=u.id) AS postCount,"+
    "(SELECT COUNT(*) FROM community_comments c WHERE c.author_id=u.id) AS commentCount,"+
    "(SELECT COUNT(*) FROM community_reports r WHERE (r.target_type='post' AND r.target_id IN (SELECT id FROM community_posts WHERE author_id=u.id)) OR (r.target_type='comment' AND r.target_id IN (SELECT id FROM community_comments WHERE author_id=u.id))) AS reportCount,"+
    "(SELECT GROUP_CONCAT(a.\"providerId\") FROM \"account\" a WHERE a.\"userId\"=u.id) AS providers,"+
    "(sa.user_id IS NOT NULL) AS suspended,sa.until AS suspendedUntil,sa.reason AS suspendReason,ur.status AS requestStatus "+
    "FROM user u LEFT JOIN member_sanctions sa ON sa.user_id=u.id AND (sa.until IS NULL OR sa.until>datetime('now')) LEFT JOIN member_upgrade_requests ur ON ur.user_id=u.id "+
    "WHERE u.id<>'withdrawn-member' AND (instr(lower(u.name),lower(?))>0 OR instr(lower(u.email),lower(?))>0) AND "+filters[filter]+" ORDER BY u.createdAt DESC,u.id LIMIT 51 OFFSET ?").bind(q,q,page*50).all();
  const pending=await env.DB.prepare("SELECT COUNT(*) n FROM member_upgrade_requests WHERE status='pending'").first();
  const suspendedCount=await env.DB.prepare("SELECT COUNT(*) n FROM member_sanctions WHERE until IS NULL OR until>datetime('now')").first();
  const openReports=await env.DB.prepare("SELECT COUNT(*) n FROM (SELECT 1 FROM community_reports WHERE status='open' GROUP BY target_type,target_id)").first();
  let analytics=null;
  if(env.ANALYTICS_DB)try{
    const days=[7,30,90].includes(Number(url.searchParams.get("days")))?Number(url.searchParams.get("days")):30;
    const detail=await getStats(env.ANALYTICS_DB,days);
    analytics={...detail,total:detail.summary.totalVisitors,today:detail.summary.todayVisitors,trend:detail.daily.map(x=>({day:x.date,n:x.visitors}))};
  }catch(e){console.error("Admin analytics unavailable");}
  return json({total:counts.total,admins:Number(counts.admins||0),memberCount:Number(counts.member_count||0),userCount:counts.total-Number(counts.admins||0)-Number(counts.member_count||0),members:members.results.slice(0,50).map(m=>Object.assign(m,{suspended:Boolean(m.suspended)})),hasMore:members.results.length>50,pendingRequests:Number(pending?.n||0),suspendedCount:Number(suspendedCount?.n||0),openReports:Number(openReports?.n||0),analytics});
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

  const role = await storedRole(env, data.user.id);
  const [sanction, upgrade, welcome] = await Promise.all([
    role === "ADMIN" ? null : activeSanction(env, data.user.id),
    role === "USER" ? env.DB.prepare("SELECT status,created_at,decided_at,decision_note FROM member_upgrade_requests WHERE user_id=?").bind(data.user.id).first() : null,
    env.DB.prepare("SELECT 1 AS pending FROM member_welcome WHERE user_id=?").bind(data.user.id).first()
  ]);
  return json({
    authenticated: true,
    role: role,
    user: {
      role: role,
      suspension: sanction ? { until: sanction.until, reason: sanction.reason } : null,
      upgrade_request: upgrade || null,
      welcome_pending: Boolean(welcome),
      id: data.user.id,
      createdAt: data.user.createdAt || null,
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

async function updateProfile(request, auth, env) {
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
  if (Object.prototype.hasOwnProperty.call(body, "bio")) update.bio = cleanMultiline(body.bio, 400);
  // Reserved names: administrators may use them (written directly), everyone else is refused.
  let adminName = null;
  if (update.name && isReservedName(update.name)) {
    if (await storedRole(env, session.user.id) !== "ADMIN") return json({ error: "reserved_name" }, 400);
    adminName = update.name;
    delete update.name;
  }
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
  if (!Object.keys(update).length && !adminName) return json({ error: "no_profile_fields" }, 400);

  try {
    if (adminName) await env.DB.prepare('UPDATE "user" SET "name"=? WHERE "id"=?').bind(adminName, session.user.id).run();
    const named = Boolean(adminName || update.name);
    const result = Object.keys(update).length ? await auth.api.updateUser({ headers: request.headers, body: update }) : null;
    if (named) await env.DB.prepare("DELETE FROM member_welcome WHERE user_id=?").bind(session.user.id).run();
    return json({ success: true, user: result && result.user ? result.user : null });
  } catch (error) {
    console.error("Profile update failed:", error);
    return json({ error: "profile_update_failed" }, 400);
  }
}

// Keeps line breaks and tabs in long-form text; strips other control characters.
function cleanMultiline(value, max) {
  if (typeof value !== "string") return null;
  const valueClean = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\n{4,}/g, "\n\n\n").trim();
  return valueClean ? valueClean.slice(0, max) : "";
}

const COMMUNITY_PAGE_SIZE = 20;
const COMMUNITY_PREVIEW_CHARS = 320;
const COMMUNITY_TOPICS = new Set(["Announcements", "News", "Resources", "Discussion", "Projects", "Collaboration"]);
const COMMUNITY_CATEGORY_ALIASES = {
  Announcements: ["Announcements", "Notice", "공지", "공지사항"],
  News: ["News", "뉴스·동향"],
  Resources: ["Resources", "기술자료"],
  Discussion: ["Discussion", "Physical AI", "Simulation", "ROS 2", "OpenUSD", "Humanoid", "Q&A", "자유토론"],
  Projects: ["Projects", "Showcase", "프로젝트 공유"],
  Collaboration: ["Collaboration", "협업 및 모집"]
};
const REPORT_REASONS = new Set(["spam", "abuse", "privacy", "illegal", "other"]);
const COMMUNITY_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS community_sources (post_id TEXT PRIMARY KEY, source_url TEXT NOT NULL, source_name TEXT NOT NULL, FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE)",
  "CREATE TABLE IF NOT EXISTS community_media (post_id TEXT PRIMARY KEY, image_data TEXT, image_ref TEXT, image_credit TEXT NOT NULL DEFAULT '', image_alt TEXT NOT NULL DEFAULT '', video_id TEXT, video_start INTEGER NOT NULL DEFAULT 0, video_title TEXT NOT NULL DEFAULT '', video_credit TEXT NOT NULL DEFAULT '', FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE)",
  "CREATE TABLE IF NOT EXISTS community_pins (post_id TEXT PRIMARY KEY, pinned_by TEXT NOT NULL, pinned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE)",
  "CREATE TABLE IF NOT EXISTS community_reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL CHECK(target_type IN ('post','comment')), target_id TEXT NOT NULL, post_id TEXT NOT NULL, reason TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved_by TEXT, resolved_at TEXT, UNIQUE(reporter_id,target_type,target_id))",
  "CREATE INDEX IF NOT EXISTS idx_community_reports_status ON community_reports(status,created_at DESC)"
];
let communitySchemaReady = false;

async function ensureCommunitySchema(env) {
  if (communitySchemaReady) return;
  await env.DB.batch(COMMUNITY_SCHEMA.map((statement) => env.DB.prepare(statement)));
  communitySchemaReady = true;
}

async function readJsonBody(request, maxBytes) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > maxBytes) return { error: json({ error: "request_too_large" }, 413) };
  let body;
  try {
    const reader = request.body?.getReader();
    if (!reader) return { error: json({ error: "invalid_json" }, 400) };
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0, text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return { error: json({ error: "request_too_large" }, 413) };
      }
      text += decoder.decode(value, { stream: true });
    }
    body = JSON.parse(text + decoder.decode());
  } catch (_) { return { error: json({ error: "invalid_json" }, 400) }; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: json({ error: "invalid_request_body" }, 400) };
  return { body };
}

// Resolves the caller once per request: session, user id and stored role.
async function communityViewer(env, auth, request) {
  const session = await sessionFor(auth, request).catch(() => null);
  if (!session || !session.user) return { id: null, role: "GUEST" };
  return { id: session.user.id, role: await storedRole(env, session.user.id) };
}

// Any signed-in account (researcher or admin) can write. MEMBER is kept for legacy rows.
function canWrite(viewer) { return Boolean(viewer.id) && ["USER", "MEMBER", "ADMIN"].includes(viewer.role); }

// Shared write guard: same origin, signed in, not suspended.
async function writeViewer(env, auth, request) {
  if (!requireSameOrigin(request)) return { error: json({ error: "origin_not_allowed" }, 403) };
  const viewer = await communityViewer(env, auth, request);
  if (!viewer.id) return { error: json({ error: "authentication_required" }, 401) };
  if (!canWrite(viewer)) return { error: json({ error: "membership_required" }, 403) };
  if (viewer.role !== "ADMIN" && await activeSanction(env, viewer.id)) return { error: json({ error: "account_suspended" }, 403) };
  return { viewer };
}

function communitySource(topic, body) {
  if (!["News", "Resources"].includes(topic)) return null;
  if (typeof body.source_url !== "string" || body.source_url.length > 2048 || typeof body.source_name !== "string" || body.source_name.length > 120) return false;
  const name = cleanText(body.source_name, 120);
  if (!name) return false;
  try {
    const url = new URL(body.source_url.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.href.length > 2048) return false;
    return { url: url.href, name };
  } catch (_) { return false; }
}

function sourceWrite(db, id, source) {
  return source
    ? db.prepare("INSERT INTO community_sources (post_id,source_url,source_name) VALUES (?,?,?) ON CONFLICT(post_id) DO UPDATE SET source_url=excluded.source_url,source_name=excluded.source_name").bind(id,source.url,source.name)
    : db.prepare("DELETE FROM community_sources WHERE post_id=?").bind(id);
}

// Bounded JPEG uploads are stored separately from feed metadata. No new binding is required.
const COMMUNITY_MEDIA_LIMIT = 220 * 1024;
const COMMUNITY_POST_BODY_LIMIT = 360 * 1024;
const JUMPER_POST = "529afca6-a9c5-47fc-ac01-78d4236e4154";

function validatedJpeg(value) {
  if (typeof value !== "string" || !value || value.length > Math.ceil(COMMUNITY_MEDIA_LIMIT / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  try {
    const bytes = Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
    if (bytes.length > COMMUNITY_MEDIA_LIMIT || bytes.length < 16 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[bytes.length-2] !== 255 || bytes[bytes.length-1] !== 217) return null;
    // Require a bounded JPEG frame before any entropy-coded scan.
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i++] !== 255) return null;
      while (bytes[i] === 255) i++;
      const marker = bytes[i++];
      if (marker === 218 || marker === 217 || i + 1 >= bytes.length) return null;
      const len = (bytes[i] << 8) | bytes[i+1];
      if (len < 2 || i + len > bytes.length) return null;
      if (marker === 192 || marker === 194) {
        if (len < 8) return null;
        const height = (bytes[i+3] << 8) | bytes[i+4];
        const width = (bytes[i+5] << 8) | bytes[i+6];
        return width > 0 && height > 0 && width <= 1600 && height <= 1600 ? value : null;
      }
      i += len;
    }
  } catch (_) {}
  return null;
}

function youtubeMedia(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  if (!value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
      else id = /^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})$/.exec(url.pathname)?.[1] || "";
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return false;
    const time = url.searchParams.get("t") || url.searchParams.get("start") || "0";
    let start = 0;
    if (/^\d{1,5}s?$/.test(time)) start = parseInt(time, 10);
    else {
      const match = /^(?:(\d{1,2})h)?(?:(\d{1,2})m)?(?:(\d{1,2})s)?$/.exec(time);
      if (!match || !time) return false;
      start = Number(match[1] || 0)*3600 + Number(match[2] || 0)*60 + Number(match[3] || 0);
    }
    if (start > 86400) return false;
    return { id, start };
  } catch (_) { return false; }
}

async function communityMedia(db, id, media, editing) {
  if (media === undefined) return undefined; // Older clients preserve attached media on edits.
  if (!media || typeof media !== "object" || Array.isArray(media) || !["keep", "replace", "remove"].includes(media.photo_mode)) return false;
  let data = null, ref = null;
  if (media.photo_mode === "replace") {
    data = validatedJpeg(media.image_data);
    if (!data || media.photo_permission !== true) return false;
  } else if (media.photo_mode === "keep") {
    if (!editing) return false;
    const old = await db.prepare("SELECT image_data,image_ref FROM community_media WHERE post_id=?").bind(id).first();
    data = old?.image_data || null;
    ref = old?.image_ref || (!old && id === JUMPER_POST ? "jumper" : null);
    if (!data && !ref) return false;
  }
  const credit = cleanText(media.image_credit || "", 120) || "";
  const alt = cleanText(media.image_alt || "", 200) || "";
  if ((data || ref) && !credit) return false;
  const video = youtubeMedia(media.video_url || "");
  if (video === false) return false;
  return { data, ref, credit: data || ref ? credit : "", alt: data || ref ? alt : "",
    video, title: video ? cleanText(media.video_title || "", 160) || "" : "",
    channel: video ? cleanText(media.video_credit || "", 120) || "" : "" };
}

function mediaWrite(db, id, media) {
  return db.prepare("INSERT INTO community_media (post_id,image_data,image_ref,image_credit,image_alt,video_id,video_start,video_title,video_credit) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(post_id) DO UPDATE SET image_data=excluded.image_data,image_ref=excluded.image_ref,image_credit=excluded.image_credit,image_alt=excluded.image_alt,video_id=excluded.video_id,video_start=excluded.video_start,video_title=excluded.video_title,video_credit=excluded.video_credit")
    .bind(id, media.data, media.ref, media.credit, media.alt, media.video?.id || null, media.video?.start || 0, media.title, media.channel);
}

async function getCommunityPostImage(env, viewer, id) {
  const visibility = viewer.role === "ADMIN" ? "" : " AND p.status='published'";
  const row = await env.DB.prepare("SELECT m.image_data FROM community_media m JOIN community_posts p ON p.id=m.post_id WHERE m.post_id=?" + visibility).bind(id).first();
  if (!row?.image_data) return json({ error: "not_found" }, 404);
  return new Response(Uint8Array.from(atob(row.image_data), ch => ch.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

// The picture an article page offers for link previews (og:image). Only its address is returned; nothing is copied.
function publicPage(value, base) {
  try {
    const url = new URL(value, base);
    const host = url.hostname.toLowerCase();
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port || value.length > 2048) return null;
    if (!host.includes(".") || /^[\d.]+$/.test(host) || host.startsWith("[") || /(^|\.)sssrobotics\.com$|\.(local|internal|localhost)$/.test(host)) return null;
    return url;
  } catch (_) { return null; }
}
function previewImage(html, base) {
  for (const name of ["og:image:secure_url", "og:image", "twitter:image"]) {
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
      const key = /\b(?:property|name)\s*=\s*["']?([^"'\s>]+)/i.exec(tag);
      const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
      if (key?.[1].toLowerCase() !== name || !content) continue;
      const url = publicPage((content[1] ?? content[2]).trim().replace(/&amp;/g, "&"), base);
      if (url && (content[1] ?? content[2]).trim()) { url.protocol = "https:"; return url.href; }
    }
  }
  return null;
}
async function readPreviewImage(source) {
  const page = publicPage(source);
  if (!page) return null;
  try {
    const response = await fetch(page.href, { headers: { "Accept": "text/html", "User-Agent": "Mozilla/5.0 (compatible; SSSRoboticsLinkPreview/1.0; +https://www.sssrobotics.com/)" }, signal: AbortSignal.timeout(6000) });
    if (!response.ok || !/^text\/html|^application\/xhtml/i.test(response.headers.get("Content-Type") || "")) { await response.body?.cancel(); return null; }
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let html = "", size = 0;
    while (size < 512 * 1024) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    await reader.cancel().catch(() => {});
    return previewImage(html, response.url || page.href);
  } catch (_) { return null; }
}
async function getCommunitySourceImage(env, id) {
  const row = await env.DB.prepare("SELECT s.source_url FROM community_sources s JOIN community_posts p ON p.id=s.post_id WHERE s.post_id=? AND p.status='published'").bind(id).first();
  if (!row?.source_url) return json({ image: null });
  // One visit to the article per day at most, kept in the edge cache.
  const cache = globalThis.caches?.default;
  const key = new Request("https://www.sssrobotics.com/api/community/source-image-cache?u=" + encodeURIComponent(row.source_url));
  const hit = await cache?.match(key);
  if (hit) return json(await hit.json());
  const image = await readPreviewImage(row.source_url);
  await cache?.put(key, new Response(JSON.stringify({ image }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + (image ? 86400 : 3600) } }));
  return json({ image });
}

const POST_COLUMNS = "p.id,p.title,p.topic,p.status,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image," +
  "(SELECT source_url FROM community_sources WHERE post_id=p.id) AS source_url," +
  "(SELECT source_name FROM community_sources WHERE post_id=p.id) AS source_name," +
  "(SELECT json_object('has_image',image_data IS NOT NULL,'image_ref',image_ref,'image_credit',image_credit,'image_alt',image_alt,'video_id',video_id,'video_start',video_start,'video_title',video_title,'video_credit',video_credit) FROM community_media WHERE post_id=p.id) AS media_json," +
  "(lower(u.role) IN ('admin','administrator')) AS author_admin," +
  "(p.author_id='withdrawn-member') AS author_withdrawn," +
  "(p.author_id=?1) AS mine," +
  "EXISTS(SELECT 1 FROM community_pins pin WHERE pin.post_id=p.id) AS pinned," +
  "(SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) AS comment_count," +
  "(SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id AND r.reaction='like') AS like_count," +
  "EXISTS(SELECT 1 FROM community_reactions r2 WHERE r2.post_id=p.id AND r2.reaction='like' AND r2.user_id=?1) AS liked";

function normalizePost(row) {
  row.media = row.media_json ? JSON.parse(row.media_json) : null;
  delete row.media_json;
  row.mine = Boolean(row.mine);
  row.pinned = Boolean(row.pinned);
  row.liked = Boolean(row.liked);
  row.author_admin = Boolean(row.author_admin);
  row.author_withdrawn = Boolean(row.author_withdrawn);
  row.comment_count = Number(row.comment_count || 0);
  row.like_count = Number(row.like_count || 0);
  if (row.body_length !== undefined) {
    row.body_length = Number(row.body_length || 0);
    row.truncated = row.body_length > COMMUNITY_PREVIEW_CHARS;
  }
  return row;
}

async function listCommunityPosts(env, viewer, url) {
  const topic = cleanText(url.searchParams.get("topic") || "", 60) || "";
  const q = (cleanText(url.searchParams.get("q") || "", 80) || "").toLowerCase();
  const sort = ["latest", "likes", "comments"].includes(url.searchParams.get("sort")) ? url.searchParams.get("sort") : "latest";
  const page = Math.min(Math.max(parseInt(url.searchParams.get("page") || "0", 10) || 0, 0), 500);
  const viewerId = viewer.id || "";

  const where = ["p.status='published'"];
  const binds = [viewerId];
  if (topic) {
    const values = Object.hasOwn(COMMUNITY_CATEGORY_ALIASES, topic) ? COMMUNITY_CATEGORY_ALIASES[topic] : [topic];
    where.push("p.topic IN (" + values.map(() => "?").join(",") + ")");
    binds.push(...values);
  }
  if (q) {
    where.push("(instr(lower(p.title),?)>0 OR instr(lower(p.body),?)>0 OR instr(lower(u.name),?)>0 OR EXISTS(SELECT 1 FROM community_sources src WHERE src.post_id=p.id AND (instr(lower(src.source_name),?)>0 OR instr(lower(src.source_url),?)>0)))");
    binds.push(q, q, q, q, q);
  }
  // Pinned posts are shown in their own block on the unfiltered first page.
  const showPinned = !q && (!topic || topic === "Announcements");
  if (showPinned) where.push("NOT EXISTS(SELECT 1 FROM community_pins pin WHERE pin.post_id=p.id)");
  const order = sort === "likes" ? "like_count DESC, p.created_at DESC, p.id DESC"
    : sort === "comments" ? "comment_count DESC, p.created_at DESC, p.id DESC"
    : "p.created_at DESC, p.id DESC";

  const sql = "SELECT " + POST_COLUMNS + ",substr(p.body,1," + COMMUNITY_PREVIEW_CHARS + ") AS body,length(p.body) AS body_length " +
    "FROM community_posts p JOIN user u ON u.id=p.author_id WHERE " + where.join(" AND ") +
    " ORDER BY " + order + " LIMIT " + (COMMUNITY_PAGE_SIZE + 1) + " OFFSET " + (page * COMMUNITY_PAGE_SIZE);
  // ?1 is the viewer id; positional ? placeholders after it are numbered from 2.
  const rows = (await env.DB.prepare(sql).bind(...binds).all()).results || [];
  const hasMore = rows.length > COMMUNITY_PAGE_SIZE;
  const posts = rows.slice(0, COMMUNITY_PAGE_SIZE).map(normalizePost);

  let pinned = [];
  if (showPinned && page === 0) {
    const pinnedSql = "SELECT " + POST_COLUMNS + ",substr(p.body,1," + COMMUNITY_PREVIEW_CHARS + ") AS body,length(p.body) AS body_length " +
      "FROM community_pins pin JOIN community_posts p ON p.id=pin.post_id JOIN user u ON u.id=p.author_id " +
      "WHERE p.status='published' ORDER BY pin.pinned_at DESC LIMIT 5";
    pinned = ((await env.DB.prepare(pinnedSql).bind(viewerId).all()).results || []).map(normalizePost);
  }
  return json({ posts, pinned, page, has_more: hasMore, media_supported: true, viewer: { role: viewer.role, can_write: canWrite(viewer) } });
}

async function createCommunityPost(env, auth, request) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const viewer = guard.viewer;
  const parsed = await readJsonBody(request, COMMUNITY_POST_BODY_LIMIT);
  if (parsed.error) return parsed.error;
  const title = cleanText(parsed.body.title, 120);
  const content = cleanMultiline(parsed.body.body, 12000);
  const topic = cleanText(parsed.body.topic, 60);
  if (!title || !content || !COMMUNITY_TOPICS.has(topic)) return json({ error: "invalid_post" }, 400);
  const source = communitySource(topic, parsed.body);
  if (source === false) return json({ error: "invalid_source" }, 400);
  if (topic === "Announcements" && viewer.role !== "ADMIN") return json({ error: "admin_required" }, 403);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_posts WHERE author_id=? AND created_at>=datetime('now','-1 hour')").bind(viewer.id).first();
  if (viewer.role !== "ADMIN" && Number(recent && recent.count || 0) >= 5) return json({ error: "posting_rate_limited" }, 429);
  const id = crypto.randomUUID();
  const media = await communityMedia(env.DB, id, parsed.body.media, false);
  if (media === false) return json({ error: "invalid_media" }, 400);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO community_posts (id,author_id,title,body,topic) VALUES (?,?,?,?,?)").bind(id, viewer.id, title, content, topic),
    sourceWrite(env.DB, id, source),
    ...(media === undefined ? [] : [mediaWrite(env.DB, id, media)])
  ]);
  return json({ success: true, id }, 201);
}

async function getCommunityPost(env, viewer, id) {
  const visibility = viewer.role === "ADMIN" ? "" : " AND p.status='published'";
  const post = await env.DB.prepare("SELECT " + POST_COLUMNS + ",p.body FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.id=?2" + visibility)
    .bind(viewer.id || "", id).first();
  if (!post) return json({ error: "post_not_found" }, 404);
  const comments = await env.DB.prepare("SELECT c.id,c.body,c.created_at,u.name AS author_name,u.image AS author_image,(lower(u.role) IN ('admin','administrator')) AS author_admin,(c.author_id='withdrawn-member') AS author_withdrawn,(c.author_id=?) AS mine FROM community_comments c JOIN user u ON u.id=c.author_id WHERE c.post_id=? ORDER BY c.created_at ASC, c.id ASC LIMIT 300")
    .bind(viewer.id || "", id).all();
  return json({
    post: normalizePost(post),
    comments: (comments.results || []).map((c) => Object.assign(c, { mine: Boolean(c.mine), author_admin: Boolean(c.author_admin), author_withdrawn: Boolean(c.author_withdrawn) })),
    viewer: { role: viewer.role, can_write: canWrite(viewer), can_moderate: viewer.role === "ADMIN" }
  });
}

async function updateCommunityPost(env, auth, request, id) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const viewer = guard.viewer;
  const parsed = await readJsonBody(request, COMMUNITY_POST_BODY_LIMIT);
  if (parsed.error) return parsed.error;
  const existing = await env.DB.prepare("SELECT author_id,topic FROM community_posts WHERE id=?").bind(id).first();
  if (!existing) return json({ error: "post_not_found" }, 404);
  if (existing.author_id !== viewer.id) return json({ error: "forbidden" }, 403);
  const title = cleanText(parsed.body.title, 120);
  const content = cleanMultiline(parsed.body.body, 12000);
  const topic = cleanText(parsed.body.topic, 60);
  if (!title || !content || !COMMUNITY_TOPICS.has(topic)) return json({ error: "invalid_post" }, 400);
  const source = communitySource(topic, parsed.body);
  if (source === false) return json({ error: "invalid_source" }, 400);
  if (topic === "Announcements" && viewer.role !== "ADMIN") return json({ error: "admin_required" }, 403);
  const media = await communityMedia(env.DB, id, parsed.body.media, true);
  if (media === false) return json({ error: "invalid_media" }, 400);
  await env.DB.batch([
    env.DB.prepare("UPDATE community_posts SET title=?,body=?,topic=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND author_id=?").bind(title, content, topic, id, viewer.id),
    sourceWrite(env.DB, id, source),
    ...(media === undefined ? [] : [mediaWrite(env.DB, id, media)])
  ]);
  return json({ success: true });
}

async function deleteCommunityPost(env, auth, request, id) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const viewer = guard.viewer;
  const existing = await env.DB.prepare("SELECT author_id FROM community_posts WHERE id=?").bind(id).first();
  if (!existing) return json({ error: "post_not_found" }, 404);
  if (existing.author_id !== viewer.id && viewer.role !== "ADMIN") return json({ error: "forbidden" }, 403);
  // Explicit cleanup so the result does not depend on foreign-key enforcement.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM community_reports WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM community_pins WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM community_reactions WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM community_comments WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM member_bookmarks WHERE target_path=?").bind("/community/?post=" + id),
    env.DB.prepare("DELETE FROM community_sources WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM community_media WHERE post_id=?").bind(id),
    env.DB.prepare("DELETE FROM community_posts WHERE id=?").bind(id)
  ]);
  return json({ success: true });
}

async function moderateCommunityPost(env, auth, request, id) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  if (guard.viewer.role !== "ADMIN") return json({ error: "admin_required" }, 403);
  const parsed = await readJsonBody(request, 1024);
  if (parsed.error) return parsed.error;
  const action = parsed.body.action;
  const existing = await env.DB.prepare("SELECT id FROM community_posts WHERE id=?").bind(id).first();
  if (!existing) return json({ error: "post_not_found" }, 404);
  if (action === "hide" || action === "unhide") {
    await env.DB.prepare("UPDATE community_posts SET status=? WHERE id=?").bind(action === "hide" ? "hidden" : "published", id).run();
  } else if (action === "pin") {
    await env.DB.prepare("INSERT OR IGNORE INTO community_pins (post_id,pinned_by) VALUES (?,?)").bind(id, guard.viewer.id).run();
  } else if (action === "unpin") {
    await env.DB.prepare("DELETE FROM community_pins WHERE post_id=?").bind(id).run();
  } else {
    return json({ error: "invalid_action" }, 400);
  }
  return json({ success: true });
}

async function createCommunityComment(env, auth, request, postId) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const viewer = guard.viewer;
  const parsed = await readJsonBody(request, 8192);
  if (parsed.error) return parsed.error;
  const content = cleanMultiline(parsed.body.body, 3000);
  if (!content) return json({ error: "invalid_comment" }, 400);
  const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(postId).first();
  if (!post) return json({ error: "post_not_found" }, 404);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_comments WHERE author_id=? AND created_at>=datetime('now','-1 hour')").bind(viewer.id).first();
  if (viewer.role !== "ADMIN" && Number(recent && recent.count || 0) >= 20) return json({ error: "comment_rate_limited" }, 429);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO community_comments (id,post_id,author_id,body) VALUES (?,?,?,?)").bind(id, postId, viewer.id, content).run();
  return json({ success: true, id }, 201);
}

async function deleteCommunityComment(env, auth, request, postId, commentId) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const viewer = guard.viewer;
  const existing = await env.DB.prepare("SELECT author_id FROM community_comments WHERE id=? AND post_id=?").bind(commentId, postId).first();
  if (!existing) return json({ error: "comment_not_found" }, 404);
  if (existing.author_id !== viewer.id && viewer.role !== "ADMIN") return json({ error: "forbidden" }, 403);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM community_reports WHERE target_type='comment' AND target_id=?").bind(commentId),
    env.DB.prepare("DELETE FROM community_comments WHERE id=?").bind(commentId)
  ]);
  return json({ success: true });
}

async function toggleCommunityLike(env, auth, request, id) {
  const guard = await writeViewer(env, auth, request);
  if (guard.error) return guard.error;
  const user = guard.viewer.id;
  const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
  if (!post) return json({ error: "not_found" }, 404);
  if (request.method === "PUT") await env.DB.prepare("INSERT OR IGNORE INTO community_reactions(user_id,post_id,reaction) VALUES (?,?,'like')").bind(user, id).run();
  else await env.DB.prepare("DELETE FROM community_reactions WHERE user_id=? AND post_id=? AND reaction='like'").bind(user, id).run();
  const count = await env.DB.prepare("SELECT COUNT(*) AS count, MAX(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS liked FROM community_reactions WHERE post_id=? AND reaction='like'").bind(user, id).first();
  return json({ like_count: Number(count?.count || 0), liked: Boolean(count?.liked) });
}

// Any signed-in account may report; reports are reviewed by administrators.
async function createCommunityReport(env, auth, request) {
  if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const viewer = await communityViewer(env, auth, request);
  if (!viewer.id) return json({ error: "authentication_required" }, 401);
  const parsed = await readJsonBody(request, 4096);
  if (parsed.error) return parsed.error;
  const type = parsed.body.target_type;
  const targetId = typeof parsed.body.target_id === "string" ? parsed.body.target_id : "";
  const reason = parsed.body.reason;
  const detail = cleanMultiline(parsed.body.detail || "", 500) || "";
  if (!["post", "comment"].includes(type) || !/^[0-9a-f-]{36}$/i.test(targetId) || !REPORT_REASONS.has(reason)) return json({ error: "invalid_report" }, 400);
  const target = type === "post"
    ? await env.DB.prepare("SELECT id AS post_id, author_id FROM community_posts WHERE id=?").bind(targetId).first()
    : await env.DB.prepare("SELECT post_id, author_id FROM community_comments WHERE id=?").bind(targetId).first();
  if (!target) return json({ error: "not_found" }, 404);
  if (target.author_id === viewer.id) return json({ error: "cannot_report_own" }, 400);
  const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_reports WHERE reporter_id=? AND created_at>=datetime('now','-1 hour')").bind(viewer.id).first();
  if (Number(recent && recent.count || 0) >= 10) return json({ error: "report_rate_limited" }, 429);
  const result = await env.DB.prepare("INSERT OR IGNORE INTO community_reports (id,reporter_id,target_type,target_id,post_id,reason,detail) VALUES (?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), viewer.id, type, targetId, target.post_id, reason, detail).run();
  return json({ success: true, duplicate: !result.meta.changes });
}

async function communityModeration(env, auth, request, url) {
  const viewer = await communityViewer(env, auth, request);
  if (!viewer.id) return json({ error: "authentication_required" }, 401);
  if (viewer.role !== "ADMIN") return json({ error: "admin_required" }, 403);
  if (request.method === "GET") {
    const [reports, hidden] = await env.DB.batch([
      env.DB.prepare("SELECT r.target_type,r.target_id,r.post_id,COUNT(*) AS report_count,GROUP_CONCAT(DISTINCT r.reason) AS reasons,MAX(r.created_at) AS last_reported_at," +
        "substr(GROUP_CONCAT(NULLIF(r.detail,''),' / '),1,600) AS details," +
        "p.title AS post_title,p.status AS post_status,CASE WHEN r.target_type='comment' THEN (SELECT substr(c.body,1,200) FROM community_comments c WHERE c.id=r.target_id) ELSE substr(p.body,1,200) END AS excerpt " +
        "FROM community_reports r LEFT JOIN community_posts p ON p.id=r.post_id WHERE r.status='open' GROUP BY r.target_type,r.target_id ORDER BY last_reported_at DESC LIMIT 100"),
      env.DB.prepare("SELECT p.id,p.title,p.updated_at,p.created_at,u.name AS author_name FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.status='hidden' ORDER BY p.updated_at DESC LIMIT 100")
    ]);
    return json({ reports: reports.results || [], hidden: hidden.results || [] });
  }
  if (request.method === "POST") {
    if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
    const parsed = await readJsonBody(request, 1024);
    if (parsed.error) return parsed.error;
    const { target_type: type, target_id: targetId } = parsed.body;
    if (!["post", "comment"].includes(type) || typeof targetId !== "string" || !/^[0-9a-f-]{36}$/i.test(targetId)) return json({ error: "invalid_request" }, 400);
    await env.DB.prepare("UPDATE community_reports SET status='resolved',resolved_by=?,resolved_at=CURRENT_TIMESTAMP WHERE target_type=? AND target_id=? AND status='open'")
      .bind(viewer.id, type, targetId).run();
    return json({ success: true });
  }
  return json({ error: "method_not_allowed" }, 405);
}

async function communityPosts(request, env, auth, url) {
  await ensureCommunitySchema(env);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/community/reports" && method === "POST") return createCommunityReport(env, auth, request);
  if (path === "/api/community/moderation") return communityModeration(env, auth, request, url);

  if (path === "/api/community/posts") {
    if (method === "GET") return listCommunityPosts(env, await communityViewer(env, auth, request), url);
    if (method === "POST") return createCommunityPost(env, auth, request);
    return json({ error: "method_not_allowed" }, 405);
  }

  const ID = "([0-9a-f-]{36})";
  const sourceImage = path.match(new RegExp("^/api/community/posts/" + ID + "/source-image$", "i"));
  if (sourceImage) return method === "GET" ? getCommunitySourceImage(env, sourceImage[1]) : json({ error: "method_not_allowed" }, 405);

  let match = path.match(new RegExp("^/api/community/posts/" + ID + "$", "i"));
  if (match) {
    if (method === "GET") return getCommunityPost(env, await communityViewer(env, auth, request), match[1]);
    if (method === "PATCH") return updateCommunityPost(env, auth, request, match[1]);
    if (method === "DELETE") return deleteCommunityPost(env, auth, request, match[1]);
    return json({ error: "method_not_allowed" }, 405);
  }
  match = path.match(new RegExp("^/api/community/posts/" + ID + "/image$", "i"));
  if (match && method === "GET") return getCommunityPostImage(env, await communityViewer(env, auth, request), match[1]);
  match = path.match(new RegExp("^/api/community/posts/" + ID + "/like$", "i"));
  if (match && ["PUT", "DELETE"].includes(method)) return toggleCommunityLike(env, auth, request, match[1]);
  match = path.match(new RegExp("^/api/community/posts/" + ID + "/moderate$", "i"));
  if (match && method === "POST") return moderateCommunityPost(env, auth, request, match[1]);
  match = path.match(new RegExp("^/api/community/posts/" + ID + "/comments$", "i"));
  if (match && method === "POST") return createCommunityComment(env, auth, request, match[1]);
  match = path.match(new RegExp("^/api/community/posts/" + ID + "/comments/" + ID + "$", "i"));
  if (match && method === "DELETE") return deleteCommunityComment(env, auth, request, match[1], match[2]);

  return json({ error: "not_found" }, 404);
}

// ---------- Member management: upgrade requests, sanctions, sessions, audit ----------
const MAX_SESSIONS_PER_USER = 5;
const MEMBER_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS member_upgrade_requests (user_id TEXT PRIMARY KEY, message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, decided_by TEXT, decided_at TEXT, decision_note TEXT NOT NULL DEFAULT '')",
  "CREATE INDEX IF NOT EXISTS idx_member_upgrade_status ON member_upgrade_requests(status,created_at)",
  "CREATE TABLE IF NOT EXISTS member_sanctions (user_id TEXT PRIMARY KEY, until TEXT, reason TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS admin_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, target_id TEXT NOT NULL, target_name TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  // Members who have not chosen a nickname yet. The row goes when they save one.
  "CREATE TABLE IF NOT EXISTS member_welcome (user_id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES user(id) ON DELETE CASCADE)",
  "CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit(created_at DESC)"
];
let memberSchemaReady = false;

async function ensureAppSchema(env) {
  if (memberSchemaReady) return;
  await env.DB.batch(MEMBER_SCHEMA.map((statement) => env.DB.prepare(statement)));
  memberSchemaReady = true;
  await ensureCommunitySchema(env);
}

// Display names that could impersonate the site or its operators.
const RESERVED_NAME_KO = ["관리자", "운영자", "운영진", "운영팀", "관리인", "s급로봇연구소", "s급로봇", "sss로봇", "공식계정", "탈퇴한회원"];
const RESERVED_NAME_EN = /\b(admin|administrator|moderator|official|system|sss\s*robotics|sssrobotics)\b/i;
function isReservedName(name) {
  const text = String(name || "").normalize("NFKC").toLowerCase();
  const compact = text.replace(/[\s._\-·•|/\\()[\]{}'"`~!@#$%^&*+=,:;?<>]/g, "");
  return RESERVED_NAME_KO.some((token) => compact.includes(token)) || RESERVED_NAME_EN.test(text) || RESERVED_NAME_EN.test(compact);
}

async function activeSanction(env, userId) {
  return env.DB.prepare("SELECT until,reason,created_at FROM member_sanctions WHERE user_id=? AND (until IS NULL OR until>datetime('now'))").bind(userId).first();
}

async function audit(env, actorId, targetId, targetName, action, detail) {
  await env.DB.prepare("INSERT INTO admin_audit (id,actor_id,target_id,target_name,action,detail) VALUES (?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), actorId, targetId, String(targetName || "").slice(0, 120), action, String(detail || "").slice(0, 500)).run();
}

async function requireAdmin(env, auth, request, mutating) {
  if (mutating && !requireSameOrigin(request)) return { error: json({ error: "origin_not_allowed" }, 403) };
  const session = await sessionFor(auth, request);
  if (!session?.user) return { error: json({ error: "authentication_required" }, 401) };
  if (await storedRole(env, session.user.id) !== "ADMIN") return { error: json({ error: "forbidden" }, 403) };
  return { session };
}

// GET own request, POST create/renew, DELETE cancel. Only researchers (USER role) can apply.
async function upgradeRequest(request, env, auth) {
  if (request.method !== "GET" && !requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const session = await sessionFor(auth, request);
  if (!session?.user) return json({ error: "authentication_required" }, 401);
  const userId = session.user.id;
  const existing = await env.DB.prepare("SELECT status,message,created_at,decided_at,decision_note FROM member_upgrade_requests WHERE user_id=?").bind(userId).first();
  if (request.method === "GET") return json({ request: existing || null });

  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM member_upgrade_requests WHERE user_id=? AND status='pending'").bind(userId).run();
    return json({ success: true });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (await storedRole(env, userId) !== "USER") return json({ error: "already_member" }, 409);
  if (!session.user.emailVerified) return json({ error: "email_not_verified" }, 403);
  if (await activeSanction(env, userId)) return json({ error: "account_suspended" }, 403);
  if (existing?.status === "pending") return json({ error: "request_pending" }, 409);
  if (existing?.status === "rejected") {
    const recent = await env.DB.prepare("SELECT 1 AS r FROM member_upgrade_requests WHERE user_id=? AND decided_at>datetime('now','-3 days')").bind(userId).first();
    if (recent) return json({ error: "request_cooldown" }, 429);
  }
  const parsed = await readJsonBody(request, 4096);
  if (parsed.error) return parsed.error;
  const message = cleanMultiline(parsed.body.message || "", 500) || "";
  await env.DB.prepare("INSERT INTO member_upgrade_requests (user_id,message,status,created_at) VALUES (?,?,'pending',CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET message=excluded.message,status='pending',created_at=CURRENT_TIMESTAMP,decided_by=NULL,decided_at=NULL,decision_note=''")
    .bind(userId, message).run();
  return json({ success: true }, 201);
}

async function adminUpgradeRequests(request, env, auth) {
  const guard = await requireAdmin(env, auth, request, request.method !== "GET");
  if (guard.error) return guard.error;
  if (request.method === "GET") {
    const rows = await env.DB.prepare("SELECT r.user_id,r.message,r.created_at,u.name,u.email,u.createdAt AS joined_at FROM member_upgrade_requests r JOIN user u ON u.id=r.user_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 100").all();
    return json({ requests: rows.results || [] });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const parsed = await readJsonBody(request, 2048);
  if (parsed.error) return parsed.error;
  const { user_id: userId, decision } = parsed.body;
  const note = cleanText(parsed.body.note || "", 300) || "";
  if (typeof userId !== "string" || userId.length > 128 || !["approve", "reject"].includes(decision)) return json({ error: "invalid_request" }, 400);
  const target = await env.DB.prepare("SELECT u.name,u.role FROM member_upgrade_requests r JOIN user u ON u.id=r.user_id WHERE r.user_id=? AND r.status='pending'").bind(userId).first();
  if (!target) return json({ error: "request_not_found" }, 404);
  const adminId = guard.session.user.id;
  const statements = [
    env.DB.prepare("UPDATE member_upgrade_requests SET status=?,decided_by=?,decided_at=CURRENT_TIMESTAMP,decision_note=? WHERE user_id=? AND status='pending'").bind(decision === "approve" ? "approved" : "rejected", adminId, note, userId),
    env.DB.prepare("INSERT INTO admin_audit (id,actor_id,target_id,target_name,action,detail) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(), adminId, userId, target.name || "", decision === "approve" ? "upgrade_approved" : "upgrade_rejected", note)
  ];
  if (decision === "approve") statements.push(env.DB.prepare("UPDATE user SET role='member' WHERE id=? AND lower(role)='user'").bind(userId));
  await env.DB.batch(statements);
  return json({ success: true });
}

async function adminSanction(request, env, auth) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const guard = await requireAdmin(env, auth, request, true);
  if (guard.error) return guard.error;
  const parsed = await readJsonBody(request, 2048);
  if (parsed.error) return parsed.error;
  const { id, action } = parsed.body;
  const days = Number(parsed.body.days);
  const reason = cleanText(parsed.body.reason || "", 300) || "";
  if (typeof id !== "string" || id.length > 128 || !["suspend", "unsuspend"].includes(action)) return json({ error: "invalid_request" }, 400);
  if (action === "suspend" && ![1, 7, 30, 0].includes(days)) return json({ error: "invalid_duration" }, 400);
  const adminId = guard.session.user.id;
  if (id === adminId || id === WITHDRAWN_ID) return json({ error: "protected_account" }, 403);
  const target = await env.DB.prepare("SELECT name FROM user WHERE id=?").bind(id).first();
  if (!target) return json({ error: "user_not_found" }, 404);
  if (await storedRole(env, id) === "ADMIN") return json({ error: "protected_account" }, 403);
  if (action === "suspend") {
    const until = days ? "datetime('now','+" + days + " days')" : "NULL";
    await env.DB.prepare("INSERT INTO member_sanctions (user_id,until,reason,created_by,created_at) VALUES (?," + until + ",?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET until=excluded.until,reason=excluded.reason,created_by=excluded.created_by,created_at=CURRENT_TIMESTAMP")
      .bind(id, reason, adminId).run();
    await audit(env, adminId, id, target.name, "suspend", (days ? days + "d" : "permanent") + (reason ? " · " + reason : ""));
  } else {
    await env.DB.prepare("DELETE FROM member_sanctions WHERE user_id=?").bind(id).run();
    await audit(env, adminId, id, target.name, "unsuspend", reason);
  }
  return json({ success: true });
}

// Removes an account and everything it authored. Confirmation must repeat the account email.
async function adminRemoveMember(request, env, auth) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const guard = await requireAdmin(env, auth, request, true);
  if (guard.error) return guard.error;
  const parsed = await readJsonBody(request, 2048);
  if (parsed.error) return parsed.error;
  const { id, confirm_email: confirmEmail } = parsed.body;
  const reason = cleanText(parsed.body.reason || "", 300) || "";
  if (typeof id !== "string" || id.length > 128) return json({ error: "invalid_request" }, 400);
  const adminId = guard.session.user.id;
  if (id === adminId || id === WITHDRAWN_ID) return json({ error: "protected_account" }, 403);
  const target = await env.DB.prepare("SELECT name,email FROM user WHERE id=?").bind(id).first();
  if (!target) return json({ error: "user_not_found" }, 404);
  if (await storedRole(env, id) === "ADMIN") return json({ error: "protected_account" }, 403);
  if (typeof confirmEmail !== "string" || confirmEmail.trim().toLowerCase() !== String(target.email || "").toLowerCase()) return json({ error: "confirmation_mismatch" }, 400);
  const posts = "SELECT id FROM community_posts WHERE author_id=?";
  await env.DB.batch([
    env.DB.prepare("DELETE FROM community_reports WHERE post_id IN (" + posts + ") OR reporter_id=? OR (target_type='comment' AND target_id IN (SELECT id FROM community_comments WHERE author_id=?))").bind(id, id, id),
    env.DB.prepare("DELETE FROM community_pins WHERE post_id IN (" + posts + ")").bind(id),
    env.DB.prepare("DELETE FROM community_reactions WHERE user_id=? OR post_id IN (" + posts + ")").bind(id, id),
    env.DB.prepare("DELETE FROM community_comments WHERE author_id=? OR post_id IN (" + posts + ")").bind(id, id),
    env.DB.prepare("DELETE FROM community_sources WHERE post_id IN (" + posts + ")").bind(id),
    env.DB.prepare("DELETE FROM community_media WHERE post_id IN (" + posts + ")").bind(id),
    env.DB.prepare("DELETE FROM community_posts WHERE author_id=?").bind(id),
    env.DB.prepare("DELETE FROM member_bookmarks WHERE user_id=?").bind(id),
    env.DB.prepare("DELETE FROM member_upgrade_requests WHERE user_id=?").bind(id),
    env.DB.prepare("DELETE FROM member_sanctions WHERE user_id=?").bind(id),
    env.DB.prepare('DELETE FROM "session" WHERE "userId"=?').bind(id),
    env.DB.prepare('DELETE FROM "account" WHERE "userId"=?').bind(id),
    env.DB.prepare('DELETE FROM "user" WHERE "id"=?').bind(id),
    env.DB.prepare("INSERT INTO admin_audit (id,actor_id,target_id,target_name,action,detail) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(), adminId, id, target.name || "", "remove", reason)
  ]);
  return json({ success: true });
}

async function adminAuditLog(request, env, auth) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const guard = await requireAdmin(env, auth, request, false);
  if (guard.error) return guard.error;
  const rows = await env.DB.prepare("SELECT a.action,a.detail,a.created_at,a.target_name,COALESCE(t.name,a.target_name) AS target_current,actor.name AS actor_name FROM admin_audit a LEFT JOIN user t ON t.id=a.target_id LEFT JOIN user actor ON actor.id=a.actor_id ORDER BY a.created_at DESC, a.rowid DESC LIMIT 100").all();
  return json({ entries: rows.results || [] });
}

// Signed-in devices for the current account. Tokens never leave the server.
async function memberSessions(request, env, auth) {
  if (request.method !== "GET" && !requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const session = await sessionFor(auth, request);
  if (!session?.user) return json({ error: "authentication_required" }, 401);
  const userId = session.user.id;
  const currentId = session.session?.id || "";
  if (request.method === "GET") {
    const rows = await env.DB.prepare('SELECT "id","createdAt","updatedAt","expiresAt","userAgent" FROM "session" WHERE "userId"=? ORDER BY "createdAt" DESC LIMIT 20').bind(userId).all();
    const now = Date.now();
    const sessions = (rows.results || []).filter((s) => {
      const exp = new Date(typeof s.expiresAt === "number" && s.expiresAt < 1e12 ? s.expiresAt * 1000 : s.expiresAt).getTime();
      return !Number.isFinite(exp) || exp > now;
    }).map((s) => ({ id: s.id, created_at: s.createdAt, last_active_at: s.updatedAt, user_agent: String(s.userAgent || "").slice(0, 300), current: s.id === currentId }));
    return json({ sessions, limit: MAX_SESSIONS_PER_USER });
  }
  if (request.method === "DELETE") {
    const parsed = await readJsonBody(request, 1024);
    if (parsed.error) return parsed.error;
    if (parsed.body.others === true) {
      await env.DB.prepare('DELETE FROM "session" WHERE "userId"=? AND "id"<>?').bind(userId, currentId).run();
      return json({ success: true });
    }
    const id = parsed.body.id;
    if (typeof id !== "string" || id.length > 128) return json({ error: "invalid_request" }, 400);
    if (id === currentId) return json({ error: "use_sign_out" }, 400);
    await env.DB.prepare('DELETE FROM "session" WHERE "userId"=? AND "id"=?').bind(userId, id).run();
    return json({ success: true });
  }
  return json({ error: "method_not_allowed" }, 405);
}

async function memberActivity(request, env, auth) {
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const session=await sessionFor(auth,request);
  if(!session?.user)return json({error:"authentication_required"},401);
  const id=session.user.id;
  const [posts,comments,notifications]=await env.DB.batch([
    env.DB.prepare("SELECT id,title,topic,status,created_at FROM community_posts WHERE author_id=? ORDER BY created_at DESC LIMIT 100").bind(id),
    env.DB.prepare("SELECT c.id,c.post_id,c.body,c.created_at,p.title FROM community_comments c JOIN community_posts p ON p.id=c.post_id WHERE c.author_id=? AND p.status='published' ORDER BY c.created_at DESC LIMIT 100").bind(id),
    env.DB.prepare("SELECT c.id,c.post_id,c.created_at,p.title,u.name AS author_name FROM community_comments c JOIN community_posts p ON p.id=c.post_id JOIN user u ON u.id=c.author_id WHERE p.author_id=? AND c.author_id<>? AND p.status='published' ORDER BY c.created_at DESC LIMIT 50").bind(id,id)
  ]);
  return json({posts:posts.results||[],comments:comments.results||[],notifications:notifications.results||[]});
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


async function inquiryTables(env){
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS support_inquiries (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','resolved')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, consent_version TEXT NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_support_inquiries_created ON support_inquiries(created_at DESC)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS support_rate (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL)")
  ]);
}
async function purgeInquiries(env){
  await inquiryTables(env);
  await env.DB.batch([env.DB.prepare("DELETE FROM support_inquiries WHERE created_at <= datetime('now','-90 days')"),env.DB.prepare("DELETE FROM support_rate WHERE expires_at <= ?").bind(Date.now())]);
}
const FEEDBACK_PER_VISITOR_HOUR=5,FEEDBACK_TOTAL_HOUR=200,INQUIRY_PER_VISITOR_HOUR=5;
// Sign-in links and admin notices share one Resend quota (100 emails a day on the free plan), so notices are capped.
const INQUIRY_NOTICES_PER_DAY=20;
async function countHit(env,bucket,expiresAt){
  const row=await env.DB.prepare("INSERT INTO support_rate(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(bucket,expiresAt).first();
  return Number(row.hits);
}
// Counts one visitor's submissions in the current hour. Only a keyed hash of the hour and IP is stored; it expires with the hour.
async function countVisitorHit(env,request,scope){
  const hour=Math.floor(Date.now()/3600000),ip=request.headers.get("CF-Connecting-IP")||"unknown";
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.BETTER_AUTH_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(scope+":"+hour+":"+ip));
  return countHit(env,scope+":"+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""),(hour+1)*3600000);
}
// Send a minimal notification only; inquiry contents remain in the authenticated inbox.
async function notifyAdmins(env,subject,summary){
  if(!env.RESEND_API_KEY||!env.RESEND_FROM_EMAIL){
    console.warn("Support notification email is not configured");
    return;
  }
  const rows=await env.DB.prepare("SELECT DISTINCT lower(trim(email)) AS email FROM user WHERE lower(role) IN ('admin','administrator') AND emailVerified=1 AND email IS NOT NULL AND trim(email)<>''").all();
  const recipients=(rows.results||[]).map(row=>row.email).filter(email=>typeof email==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  if(!recipients.length){console.warn("No verified administrator email recipients");return;}
  for(const to of recipients){
    try{
      await sendEmail(env,to,"[SSS ROBOTICS] "+subject,"<p>"+summary+'</p><p>접수 내용은 관리자 센터에서 확인해 주세요.</p><p><a href="https://www.sssrobotics.com/account/#adminOverview">관리자 센터 열기</a></p>');
    }catch{console.error("Support notification email failed for an administrator");}
  }
}
async function notifyInquiry(env){
  const day=Math.floor(Date.now()/86400000);
  if(await countHit(env,"inquiry-notice:"+day,(day+1)*86400000)>INQUIRY_NOTICES_PER_DAY)return; // The daily summary still reports it.
  await notifyAdmins(env,"새로운 문의가 접수되었습니다","새로운 문의가 접수되었습니다.");
}
// Daily cron: one summary replaces a mail per feedback, so a flood of submissions cannot use up the email quota.
async function sendSupportSummary(env){
  const row=await env.DB.prepare("SELECT SUM(CASE WHEN consent_version LIKE 'structured-feedback%' THEN 1 ELSE 0 END) feedback,SUM(CASE WHEN consent_version NOT LIKE 'structured-feedback%' THEN 1 ELSE 0 END) inquiries FROM support_inquiries WHERE created_at > datetime('now','-1 day')").first();
  const feedback=Number(row?.feedback||0),inquiries=Number(row?.inquiries||0);
  if(!feedback&&inquiries<=INQUIRY_NOTICES_PER_DAY)return;
  await notifyAdmins(env,"하루 접수 요약: 피드백 "+feedback+"건, 문의 "+inquiries+"건","지난 24시간 동안 익명 피드백 "+feedback+"건, 문의 "+inquiries+"건이 접수되었습니다.");
}
async function supportInquiry(request,env,auth,url){
  const admin=url.pathname==="/api/members/admin-inquiries";
  if(!admin){
    if(request.method==="GET")return json({available:true,retentionDays:90,structuredFeedback:true,feedbackDetails:true,inquiryFilters:true});
    if(request.method!=="POST")return json({error:"method_not_allowed"},405);
    if(!requireSameOrigin(request))return json({error:"origin_not_allowed"},403);
    if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"invalid_content_type"},415);
    const reader=request.body?.getReader();if(!reader)return json({error:"invalid_body"},400);
    let bytes=0;const decoder=new TextDecoder();let raw="";
    while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>24000){await reader.cancel();return json({error:"request_too_large"},413);}raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();let data;try{data=JSON.parse(raw);}catch{return json({error:"invalid_body"},400);}
    if(!data||typeof data!=="object"||data.botcheck)return json({error:"invalid_body"},400);
    if(data.mode==="feedback"){
      const choices={"useful":"Useful content","more-tutorials":"More tutorials requested","navigation":"Navigation improvement","mobile":"Mobile layout improvement","bug":"Website issue","performance":"Performance improvement"};
      if(!Object.hasOwn(choices,data.feedback)||Object.keys(data).some(k=>!["mode","feedback","detail","botcheck"].includes(k)))return json({error:"invalid_feedback"},400);
      const details={useful:{articles:"Technical articles",examples:"Code examples",explanations:"Concept explanations"}, "more-tutorials":{simulation:"Isaac Sim / simulation",openusd:"OpenUSD",ros:"ROS 2",physical:"Physical AI / reinforcement learning"},navigation:{menu:"Menu structure",search:"Search",archive:"Archive navigation"},mobile:{layout:"Layout and spacing",keyboard:"Keyboard and input",readability:"Text readability"},bug:{links:"Broken links",login:"Login or account",community:"Community",contact:"Inquiry form"},performance:{loading:"Initial page load",scroll:"Scrolling and animations",images:"Image loading",assistant:"Assistant response or opening",archive:"Archive loading"}};
      const detail=data.detail??"";
      if(typeof detail!=="string"||(detail&&!Object.hasOwn(details[data.feedback],detail)))return json({error:"invalid_feedback_detail"},400);
      await purgeInquiries(env);
      if(await countVisitorHit(env,request,"feedback")>FEEDBACK_PER_VISITOR_HOUR)return json({error:"rate_limited"},429);
      const hour=Math.floor(Date.now()/3600000);
      if(await countHit(env,"feedback-global:"+hour,(hour+1)*3600000)>FEEDBACK_TOTAL_HOUR)return json({error:"rate_limited"},429);
      await env.DB.prepare("INSERT INTO support_inquiries(id,name,email,category,message,consent_version) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),"","","Feedback",choices[data.feedback]+(detail?"\n"+details[data.feedback][detail]:""),"structured-feedback-v2").run();
      return json({success:true},201);
    }
    const name=cleanText(data.name,100)||"",email=cleanText(data.email,254)||"",category=cleanText(data.category,80)||"",message=typeof data.message==="string"?data.message.trim():"";
    if(!category||!message||message.length>4000||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return json({error:"invalid_fields"},400);
    if(data.consent!==true||data.overseasConsent!==true)return json({error:"consent_required"},400);
    await purgeInquiries(env);
    if(await countVisitorHit(env,request,"inquiry")>INQUIRY_PER_VISITOR_HOUR)return json({error:"rate_limited"},429);
    await env.DB.prepare("INSERT INTO support_inquiries(id,name,email,category,message,consent_version) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),name,email,category,message,"2026-12-05-v1").run();
    waitUntil(notifyInquiry(env).catch(()=>console.error("Support notification email failed")));
    return json({success:true},201);
  }
  const session=await sessionFor(auth,request);
  if(!session?.user||await storedRole(env,session.user.id)!=="ADMIN")return json({error:"forbidden"},403);
  await purgeInquiries(env);
  if(request.method==="GET"){
    const count=await env.DB.prepare("SELECT SUM(CASE WHEN status='new' THEN 1 ELSE 0 END) n,SUM(CASE WHEN status!='resolved' THEN 1 ELSE 0 END) pending,SUM(CASE WHEN status='resolved' THEN 1 ELSE 0 END) resolved FROM support_inquiries").first();
    if(url.searchParams.get("count")==="1")return json({unread:Number(count.n||0),pending:Number(count.pending||0),resolved:Number(count.resolved||0)});
    const page=Math.max(0,Math.min(10000,Number.parseInt(url.searchParams.get("page")||"0",10)||0));
    const q=(url.searchParams.get("q")||"").slice(0,100);
    const filter=url.searchParams.get("status")||"all";
    const rows=await env.DB.prepare("SELECT id,name,email,category,message,status,created_at FROM support_inquiries WHERE (instr(lower(name||' '||email||' '||category||' '||message),lower(?))>0 OR ?='') AND (?='all' OR (?='pending' AND status!='resolved') OR (?='resolved' AND status='resolved') OR (?='new' AND status='new')) ORDER BY CASE WHEN status='resolved' THEN 1 ELSE 0 END ASC, created_at DESC,id DESC LIMIT 31 OFFSET ?").bind(q,q,filter,filter,filter,filter,page*30).all();
    return json({unread:Number(count.n||0),pending:Number(count.pending||0),resolved:Number(count.resolved||0),items:rows.results.slice(0,30),hasMore:rows.results.length>30});
  }
  if(!requireSameOrigin(request))return json({error:"origin_not_allowed"},403);
  if(!["PATCH","DELETE"].includes(request.method))return json({error:"method_not_allowed"},405);
  const data=await request.json().catch(()=>null);
  if(!data||typeof data.id!=="string"||data.id.length>64)return json({error:"invalid_fields"},400);
  if(request.method==="DELETE")await env.DB.prepare("DELETE FROM support_inquiries WHERE id=?").bind(data.id).run();
  else{
    if(!["read","resolved"].includes(data.status))return json({error:"invalid_status"},400);
    await env.DB.prepare("UPDATE support_inquiries SET status=? WHERE id=? AND (status!='resolved' OR ?='resolved')").bind(data.status,data.id,data.status).run();
  }
  return json({success:true});
}


// Social scrapers generally do not execute community.js. Render the same public
// metadata for every visitor, on the existing share URL; never use session data.
function socialEscape(value) {
  return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}

function communitySocialMeta(url, post) {
  const english = url.searchParams.get("lang") === "en";
  const siteName = english ? "SSS Robotics" : "S급로봇연구소";
  const listTitle = english ? "Community | SSS ROBOTICS" : "커뮤니티 | SSS ROBOTICS";
  const listDescription = english ? "Share robotics research and experience in the SSS Robotics community." : "로보틱스 연구와 경험을 나누는 S급로봇연구소 커뮤니티입니다.";
  const target = new URL("/community/", SITE_URL);
  if (post) target.searchParams.set("post", post.id);
  if (english) target.searchParams.set("lang", "en");
  const title = post ? post.title + " | " + listTitle : listTitle;
  const description = post ? Array.from(String(post.body || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim()).slice(0, 180).join("") || listDescription : listDescription;
  let image = SITE_URL + "/images/optimized/og-image-1200.jpg";
  let type = "image/jpeg", width = 1200, height = 627;
  let alt = english ? "SSS Robotics brand image" : "S급로봇연구소 브랜드 이미지";
  if (post?.has_image) {
    const photo = new URL("/api/community/posts/" + encodeURIComponent(post.id) + "/image", SITE_URL);
    if (post.updated_at) photo.searchParams.set("v", post.updated_at);
    image = photo.href; width = height = null;
    alt = post.image_alt || post.title;
  } else if (post?.id === JUMPER_POST && (post.image_ref === "jumper" || (!post.media_id && post.source_url === "https://www.digitec.ch/en/page/jumper-the-crab-robot-from-kingkong-technology-is-now-open-source-44021"))) {
    image = SITE_URL + "/images/community/jumper-kingkong-technology.webp";
    type = "image/webp"; width = height = null; alt = post.title;
  } else if (/^[A-Za-z0-9_-]{11}$/.test(post?.video_id || "")) {
    image = "https://i.ytimg.com/vi/" + post.video_id + "/hqdefault.jpg";
    width = 480; height = 360; alt = post.video_title || post.title;
  }
  const escape = socialEscape;
  const meta = (key, value, attr = "property") => "<meta " + attr + '="' + key + '" content="' + escape(value) + '">';
  const tags = [
    meta("description", description, "name"),
    '<link rel="canonical" href="' + escape(target.href) + '">',
    meta("og:type", post ? "article" : "website"),
    meta("og:site_name", siteName), meta("og:title", title), meta("og:description", description),
    meta("og:url", target.href), meta("og:image", image), meta("og:image:secure_url", image),
    meta("og:image:type", type), ...(width ? [meta("og:image:width", width), meta("og:image:height", height)] : []),
    meta("og:image:alt", alt), meta("og:locale", english ? "en_US" : "ko_KR"),
    meta("twitter:card", "summary_large_image", "name"), meta("twitter:title", title, "name"),
    meta("twitter:description", description, "name"), meta("twitter:image", image, "name")
  ];
  return { title, tags: tags.join("\n  "), english };
}

async function communityPage(request, env, url) {
  // Keep the origin HTML and existing browser navigation unchanged. Do not forward
  // cookies, conditional headers or the post query to the static origin.
  const origin = await fetch(new Request(SITE_URL + "/community/", { headers: { Accept: "text/html" } }));
  if (!origin.ok || !/text\/html/i.test(origin.headers.get("Content-Type") || "")) {
    return request.method === "HEAD" ? new Response(null, { status: origin.status, headers: origin.headers }) : origin;
  }
  let post = null;
  const id = url.searchParams.get("post");
  if (id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    try {
      // Published-only lookup: no session, author profile, comments or image bytes.
      post = await env.DB.prepare("SELECT p.id,p.title,substr(p.body,1,1000) AS body,p.updated_at,(SELECT source_url FROM community_sources WHERE post_id=p.id) AS source_url,m.post_id AS media_id,m.image_data IS NOT NULL AS has_image,m.image_ref,m.image_alt,m.video_id,m.video_title FROM community_posts p LEFT JOIN community_media m ON m.post_id=p.id WHERE p.id=? AND p.status='published'").bind(id).first();
    } catch (error) {
      console.error("Community preview lookup failed:", error);
    }
  }
  const social = communitySocialMeta(url, post);
  const html = await origin.text();
  const updated = html
    .replace(/<!-- community-social-preview:start -->[\s\S]*?<!-- community-social-preview:end -->/g, "")
    .replace(/<title>[\s\S]*?<\/title>/i, () => "<title>" + socialEscape(social.title) + "</title>\n  <!-- community-social-preview:start -->\n  " + social.tags + "\n  <!-- community-social-preview:end -->")
    .replace(/<html lang="ko">/i, social.english ? '<html lang="en">' : '<html lang="ko">');
  const headers = new Headers(origin.headers);
  for (const name of ["Content-Length", "Content-Encoding", "ETag", "Last-Modified", "Age", "Set-Cookie"]) headers.delete(name);
  // Hidden/deleted posts must not be exposed through a shared cached HTML response.
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(request.method === "HEAD" ? null : updated, { status: origin.status, headers });
}

export default {
  async scheduled(controller,env,ctx){ctx.waitUntil(purgeInquiries(env).then(()=>sendSupportSummary(env)));},
  async fetch(request, env) {
    const url = new URL(request.url);
    // Route covers query-string URLs as well as the static community assets.
    if (url.pathname.startsWith("/community/")) {
      if ((url.pathname === "/community/" || url.pathname === "/community/index.html") && ["GET", "HEAD"].includes(request.method)) {
        return communityPage(request, env, url);
      }
      return fetch(request);
    }
    if (!env.DB) return json({ error: "database_binding_missing" }, 503);

    if (url.pathname === "/api/members/config" && request.method === "GET") {
      return json({
        magicLinkEnabled: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
        emailPasswordEnabled: false,
        googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
      });
    }

    let auth;
    try { auth = await authFor(env); }
    catch (error) {
      console.error("Member auth initialization failed:", error);
      return json({ error: "member_auth_not_configured" }, 503);
    }

    if (url.pathname === "/api/members/setup-database") return setupDatabase(request, env, auth);
    if (url.pathname.startsWith("/api/auth/")) return handleAuthRequest(auth, request);

    try {
      await ensureAppSchema(env);
      if (["/api/support/inquiries","/api/members/admin-inquiries"].includes(url.pathname)) return await supportInquiry(request,env,auth,url);
      if (url.pathname === "/api/members/upgrade-request") return await upgradeRequest(request, env, auth);
      if (url.pathname === "/api/members/sessions") return await memberSessions(request, env, auth);
      if (url.pathname === "/api/members/admin-upgrade-requests") return await adminUpgradeRequests(request, env, auth);
      if (url.pathname === "/api/members/admin-sanction") return await adminSanction(request, env, auth);
      if (url.pathname === "/api/members/admin-remove") return await adminRemoveMember(request, env, auth);
      if (url.pathname === "/api/members/admin-audit") return await adminAuditLog(request, env, auth);
      if (url.pathname === "/api/members/activity") return await memberActivity(request, env, auth);
      if (url.pathname === "/api/members/admin-role") return await adminRoleChange(request,env,auth);
      if (url.pathname === "/api/members/admin-registration-notifications") return await adminRegistrationNotifications(request,env,auth);
      if (url.pathname === "/api/members/admin-overview") return await adminOverview(request,env,auth);
      if (url.pathname === "/api/members/me") return await memberMe(request, auth, env);
      if (url.pathname === "/api/members/profile") return await updateProfile(request, auth, env);
      if (url.pathname === "/api/community/posts" || url.pathname.startsWith("/api/community/posts/") || url.pathname === "/api/community/reports" || url.pathname === "/api/community/moderation") {
        return await communityPosts(request, env, auth, url);
      }
      if (url.pathname === "/api/community/bookmarks") return await bookmarks(request, env, auth);
      return json({ error: "not_found" }, 404);
    } catch (error) {
      console.error("Member API request failed:", error);
      return json({ error: "request_failed" }, 500);
    }
  }
};

