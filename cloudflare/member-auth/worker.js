import { waitUntil } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import { getMigrations } from "better-auth/db/migration";
import { firebasePhonePlugin } from "./firebase-phone-plugin.js";
import { phoneTestPage, phoneTestScript } from "./phone-test-page.js";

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
    baseURL: env.PHONE_TEST_ORIGIN || SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: env.PHONE_TEST_ORIGIN ? [env.PHONE_TEST_ORIGIN] : [SITE_URL, "https://sssrobotics.com"],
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
    plugins: [...(mailEnabled ? [magicLink({
      expiresIn: 600,
      ...(env.PHONE_TEST_ORIGIN ? { disableSignUp: !env.PHONE_TEST_SIGNUP_EMAIL } : {}),
      sendMagicLink: async ({ email, url }) => {
        if (env.PHONE_TEST_ORIGIN) {
          const normalized = String(email).trim().toLowerCase();
          const existing = await env.DB.prepare('SELECT id FROM "user" WHERE lower(email)=? LIMIT 1').bind(normalized).first();
          if (!existing && (!env.PHONE_TEST_SIGNUP_EMAIL || normalized !== env.PHONE_TEST_SIGNUP_EMAIL.trim().toLowerCase())) return;
        }
        await sendEmail(env, email, "SSS ROBOTICS 로그인 / Sign in",
          "<p>아래 링크로 로그인하세요. / Use the link below to sign in.</p><p><a href=\"" + escapeHtml(url) + "\">로그인 / Sign in</a></p><p>10분 후 만료됩니다. / Expires in 10 minutes.</p>");
      }
    })] : []), ...(env.PHONE_AUTH_ENABLED === "true" && env.FIREBASE_WEB_API_KEY ? [firebasePhonePlugin(env, mailEnabled && env.PHONE_TEST_ORIGIN ? async ({email,token}) => {
      await sendEmail(env,email,"SSS ROBOTICS 복구 이메일 인증 / Recovery email verification",
        "<p>복구 이메일 인증 코드 / Recovery email verification code:</p><p><code>"+escapeHtml(token)+"</code></p><p>10분 이내에 요청한 화면에서 입력해 주세요. / Enter this code in the requesting screen within 10 minutes.</p><p>요청하지 않았다면 무시해 주세요. / Ignore this email if you did not request it.</p>");
    } : undefined)] : [])],
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          if (await storedRole(env,user.id)==="ADMIN") throw new APIError("FORBIDDEN",{message:"Administrator accounts cannot be deleted through self-service."});
          // Until coordinated Firebase deletion is implemented, fail closed for linked accounts.
          // Check persisted mappings even when the feature flag is disabled.
          const phoneTable = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='member_phone_identities'").first();
          if (phoneTable) {
            const linked = await env.DB.prepare("SELECT 1 AS linked FROM member_phone_identities WHERE user_id=?").bind(user.id).first();
            if (linked) throw new APIError("FORBIDDEN",{message:"Phone-linked account deletion requires assisted processing."});
          }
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
    // New sign-ins replace prior sessions for the same account.
    // A single atomic DELETE keeps the newest persisted row, including
    // concurrent sign-ins (rowid breaks equal creation timestamp ties).
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            await env.DB.prepare(
              'DELETE FROM "session" WHERE "userId" = ? AND "id" <> (SELECT "id" FROM "session" WHERE "userId" = ? ORDER BY "createdAt" DESC, rowid DESC LIMIT 1)'
            ).bind(session.userId, session.userId).run();
          }
        }
      }
    },
    session: { freshAge: 600, expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } }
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
    sql.push("CREATE TABLE IF NOT EXISTS member_phone_identities (firebase_uid TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL UNIQUE REFERENCES user(id) ON DELETE CASCADE, phone_number TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK(length(phone_number)=13 AND substr(phone_number,1,5)=\'+8210\' AND substr(phone_number,6) NOT GLOB \'*[^0-9]*\'))");
    sql.push("CREATE TABLE IF NOT EXISTS member_phone_recovery_challenges (user_id TEXT PRIMARY KEY NOT NULL REFERENCES user(id) ON DELETE CASCADE,email TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL CHECK(expires_at>created_at),CHECK(email=lower(trim(email))));");
    sql.push("CREATE INDEX IF NOT EXISTS idx_phone_recovery_expiry ON member_phone_recovery_challenges(expires_at);");
    sql.push("CREATE TABLE IF NOT EXISTS member_phone_consents (user_id TEXT PRIMARY KEY NOT NULL REFERENCES user(id) ON DELETE CASCADE, policy_version TEXT NOT NULL, consented_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);");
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
  const row=await env.DB.prepare("SELECT COUNT(*) n FROM user u WHERE NOT EXISTS (SELECT 1 FROM admin_registration_seen s WHERE s.admin_id=? AND s.member_id=u.id)").bind(id).first();
  return json({unread:Number(row?.n||0)});
}

async function adminOverview(request,env,auth){
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const session=await sessionFor(auth,request);
  if(!session?.user)return json({error:"authentication_required"},401);
  if(await storedRole(env,session.user.id)!=="ADMIN")return json({error:"forbidden"},403);
  const counts=await env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN lower(role) IN ('admin','administrator') THEN 1 ELSE 0 END) admins, SUM(CASE WHEN lower(role)='member' THEN 1 ELSE 0 END) member_count FROM user").first();
  const url=new URL(request.url);
  const q=(url.searchParams.get("q")||"").trim().slice(0,100);
  const page=Math.min(100000,Math.max(0,Math.floor(Number(url.searchParams.get("page"))||0)));
  const members=await env.DB.prepare("SELECT id,name,email,emailVerified,role,createdAt FROM user WHERE instr(lower(name),lower(?))>0 OR instr(lower(email),lower(?))>0 ORDER BY createdAt DESC,id LIMIT 51 OFFSET ?").bind(q,q,page*50).all();
  let analytics=null;
  if(env.ANALYTICS_DB)try{
    const days=[7,30,90].includes(Number(url.searchParams.get("days")))?Number(url.searchParams.get("days")):30;
    const detail=await getStats(env.ANALYTICS_DB,days);
    analytics={...detail,total:detail.summary.totalVisitors,today:detail.summary.todayVisitors,trend:detail.daily.map(x=>({day:x.date,n:x.visitors}))};
  }catch(e){console.error("Admin analytics unavailable");}
  return json({total:counts.total,admins:Number(counts.admins||0),memberCount:Number(counts.member_count||0),userCount:counts.total-Number(counts.admins||0)-Number(counts.member_count||0),members:members.results.slice(0,50),hasMore:members.results.length>50,analytics});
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
    role: await storedRole(env,data.user.id),
    user: {
      role: await storedRole(env,data.user.id),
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
    const categoryAliases = {Announcements:["Announcements","Notice","공지","공지사항"],Discussion:["Discussion","Physical AI","Simulation","ROS 2","OpenUSD","Humanoid","Q&A","자유토론"],Projects:["Projects","Showcase","프로젝트 공유"],Collaboration:["Collaboration","협업 및 모집"]};
    const values = Object.hasOwn(categoryAliases,topic) ? categoryAliases[topic] : [topic];
    const statement = topic
      ? env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image,(SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id AND r.reaction='like') AS like_count FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.status='published' AND p.topic IN ("+values.map(()=>"?").join(",")+") ORDER BY p.created_at DESC LIMIT 30").bind(...values)
      : env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image,(SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id AND r.reaction='like') AS like_count FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.status='published' ORDER BY p.created_at DESC LIMIT 30");
    const result = await statement.all();
    const posts = result.results || [];
    const session = await sessionFor(auth, request).catch(() => null);
    if (session?.user && posts.length) {
      const liked = await env.DB.prepare("SELECT post_id FROM community_reactions WHERE user_id=? AND reaction='like' AND post_id IN ("+posts.map(()=>"?").join(",")+")").bind(session.user.id,...posts.map(p=>p.id)).all();
      const ids = new Set((liked.results||[]).map(r=>r.post_id));
      for (const p of posts) p.liked=ids.has(p.id);
    }
    return json({ posts });
  }

  if (request.method === "POST" && url.pathname === "/api/community/posts") {
    if (!requireSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > 16384) return json({ error: "request_too_large" }, 413);
    const session = await sessionFor(auth, request);
    if (!session || !session.user) return json({ error: "authentication_required" }, 401);
    if(!["MEMBER","ADMIN"].includes(await storedRole(env,session.user.id)))return json({error:"membership_required"},403);
    let body;
    try { body = await request.json(); }
    catch (_) { return json({ error: "invalid_json" }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_request_body" }, 400);

    const title = cleanText(body.title, 120);
    const content = cleanText(body.body, 12000);
    const topic = cleanText(body.topic, 60);
    const allowedTopics = new Set(["Announcements", "Discussion", "Projects", "Collaboration"]);
    if (topic === "Announcements" && await storedRole(env,session.user.id) !== "ADMIN") return json({error:"admin_required"},403);
    if (!title || !content || !allowedTopics.has(topic)) return json({ error: "invalid_post" }, 400);

    const recent = await env.DB.prepare("SELECT COUNT(*) AS count FROM community_posts WHERE author_id=? AND created_at>=datetime('now','-1 hour')").bind(session.user.id).first();
    if (Number(recent && recent.count || 0) >= 5) return json({ error: "posting_rate_limited" }, 429);

    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO community_posts (id,author_id,title,body,topic) VALUES (?,?,?,?,?)").bind(id, session.user.id, title, content, topic).run();
    return json({ success: true, id }, 201);
  }

  const like = url.pathname.match(/^\/api\/community\/posts\/([0-9a-f-]{36})\/like$/i);
  if (like && ["PUT","DELETE"].includes(request.method)) {
    if (!requireSameOrigin(request)) return json({error:"origin_not_allowed"},403);
    const session=await sessionFor(auth,request);
    if (!session?.user) return json({error:"authentication_required"},401);
    if (!["MEMBER","ADMIN"].includes(await storedRole(env,session.user.id))) return json({error:"membership_required"},403);
    const id=like[1], user=session.user.id;
    const post=await env.DB.prepare("SELECT id FROM community_posts WHERE id=? AND status='published'").bind(id).first();
    if (!post) return json({error:"not_found"},404);
    if (request.method==="PUT") await env.DB.prepare("INSERT OR IGNORE INTO community_reactions(user_id,post_id,reaction) VALUES (?,?,'like')").bind(user,id).run();
    else await env.DB.prepare("DELETE FROM community_reactions WHERE user_id=? AND post_id=? AND reaction='like'").bind(user,id).run();
    const count=await env.DB.prepare("SELECT COUNT(*) AS count, MAX(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS liked FROM community_reactions WHERE post_id=? AND reaction='like'").bind(user,id).first();
    return json({like_count:Number(count?.count||0),liked:Boolean(count?.liked)});
  }

  const detail = url.pathname.match(/^\/api\/community\/posts\/([0-9a-f-]{36})$/i);
  if (detail && request.method === "GET") {
    const post = await env.DB.prepare("SELECT p.id,p.title,p.body,p.topic,p.created_at,p.updated_at,u.name AS author_name,u.image AS author_image FROM community_posts p JOIN user u ON u.id=p.author_id WHERE p.id=? AND p.status='published'").bind(detail[1]).first();
    if (!post) return json({ error: "post_not_found" }, 404);
    const comments = await env.DB.prepare("SELECT c.id,c.body,c.created_at,u.name AS author_name,u.image AS author_image FROM community_comments c JOIN user u ON u.id=c.author_id WHERE c.post_id=? ORDER BY c.created_at ASC LIMIT 100").bind(detail[1]).all();
    return json({ post: post, comments: comments.results || [] });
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
// Send a minimal notification only; inquiry contents remain in the authenticated inbox.
async function notifyInquiryAdmin(env,kind="inquiry"){
  if(!env.RESEND_API_KEY||!env.RESEND_FROM_EMAIL){
    console.warn("Support notification email is not configured");
    return;
  }
  const rows=await env.DB.prepare("SELECT DISTINCT lower(trim(email)) AS email FROM user WHERE lower(role) IN ('admin','administrator') AND emailVerified=1 AND email IS NOT NULL AND trim(email)<>''").all();
  const recipients=(rows.results||[]).map(row=>row.email).filter(email=>typeof email==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  if(!recipients.length){console.warn("No verified administrator email recipients");return;}
  for(const to of recipients){
    try{
      await sendEmail(env,to,kind==="feedback"?"[SSS ROBOTICS] 새로운 익명 피드백이 접수되었습니다":"[SSS ROBOTICS] 새로운 문의가 접수되었습니다",
        (kind==="feedback"?'<p>새로운 익명 피드백이 접수되었습니다.</p>':'<p>새로운 문의가 접수되었습니다.</p>')+'<p>접수 내용은 관리자 센터에서 확인해 주세요.</p><p><a href="https://www.sssrobotics.com/account/#adminOverview">관리자 센터 열기</a></p>');
    }catch{console.error("Support notification email failed for an administrator");}
  }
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
      const hour=Math.floor(Date.now()/3600000);
      const rate=await env.DB.prepare("INSERT INTO support_rate(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind("feedback-global:"+hour,(hour+1)*3600000).first();
      if(Number(rate.hits)>200)return json({error:"rate_limited"},429);
      await env.DB.prepare("INSERT INTO support_inquiries(id,name,email,category,message,consent_version) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),"","","Feedback",choices[data.feedback]+(detail?"\n"+details[data.feedback][detail]:""),"structured-feedback-v2").run();
      waitUntil(notifyInquiryAdmin(env,"feedback").catch(()=>console.error("Support notification email failed")));
      return json({success:true},201);
    }
    const name=cleanText(data.name,100)||"",email=cleanText(data.email,254)||"",category=cleanText(data.category,80)||"",message=typeof data.message==="string"?data.message.trim():"";
    if(!category||!message||message.length>4000||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return json({error:"invalid_fields"},400);
    if(data.consent!==true||data.overseasConsent!==true)return json({error:"consent_required"},400);
    await purgeInquiries(env);
    const hour=Math.floor(Date.now()/3600000),ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.BETTER_AUTH_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(hour+":"+ip));
    const bucket=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    const rate=await env.DB.prepare("INSERT INTO support_rate(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(bucket,(hour+1)*3600000).first();
    if(Number(rate.hits)>5)return json({error:"rate_limited"},429);
    await env.DB.prepare("INSERT INTO support_inquiries(id,name,email,category,message,consent_version) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),name,email,category,message,"2026-12-05-v1").run();
    waitUntil(notifyInquiryAdmin(env).catch(()=>console.error("Support notification email failed")));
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

export default {
  async scheduled(controller,env,ctx){ctx.waitUntil(purgeInquiries(env));},
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.DB) return json({ error: "database_binding_missing" }, 503);
    // Staging exposes only health/config and the Better Auth test endpoints.
    // Never expose production-style member, admin or community handlers on workers.dev.
    if (env.PHONE_TEST_ORIGIN) {
      if (request.method === "GET" && url.origin === env.PHONE_TEST_ORIGIN) {
        if (["/phone-network-check", "/phone-test"].includes(url.pathname) && env.PHONE_AUTH_ENABLED !== "true") return json({error:"staging_phone_disabled"},404);
        if (url.pathname === "/phone-network-check") {
          try {
            const upstream = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY || ""), {
              method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({idToken:"invalid-diagnostic-token"}), redirect:"manual"
            });
            return json({ reachedGoogle:true, upstreamStatus:upstream.status, redirectRejected:upstream.status >= 300 && upstream.status < 400 });
          } catch (error) {
            const message = String(error?.message || "");
            const category = /illegal invocation/i.test(message) ? "illegal_invocation" : /redirect/i.test(message) ? "redirect" : /network|connect|dns|fetch failed/i.test(message) ? "network" : /subrequest/i.test(message) ? "subrequest" : "other";
            return json({ reachedGoogle:false, category, errorType:error instanceof TypeError ? "TypeError" : "Error" });
          }
        }
        if (url.pathname === "/phone-test") return phoneTestPage();
        if (url.pathname === "/phone-test.js") return phoneTestScript();
      }
      if (url.pathname === "/") {
        return new Response(null, {status: 302, headers: {Location: "/api/members/config", "Cache-Control": "no-store"}});
      }
      if (!["/api/members/config", "/api/members/setup-database"].includes(url.pathname)
          && !url.pathname.startsWith("/api/auth/")) {
        return json({ error: "staging_endpoint_unavailable" }, 404);
      }
    }

    if (url.pathname === "/api/members/config" && request.method === "GET") {
      return json({
        magicLinkEnabled: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
        emailPasswordEnabled: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL),
        googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && (!env.PHONE_TEST_ORIGIN || (env.PHONE_TEST_GOOGLE_ENABLED === "true" && env.PHONE_AUTH_ENABLED === "true"))),
        phoneEnabled: env.PHONE_AUTH_ENABLED === "true" && Boolean(env.FIREBASE_WEB_API_KEY),
        phoneLinkEnabled: env.PHONE_AUTH_ENABLED === "true" && env.PHONE_LINK_ENABLED === "true" && Boolean(env.FIREBASE_WEB_API_KEY),
        firebasePhoneApiKey: env.PHONE_AUTH_ENABLED === "true" ? env.FIREBASE_WEB_API_KEY || null : null
      });
    }

    let auth;
    try { auth = createAuth(env); }
    catch (error) {
      console.error("Member auth initialization failed:", error);
      return json({ error: "member_auth_not_configured" }, 503);
    }

    if (url.pathname === "/api/members/setup-database") return setupDatabase(request, env, auth);
    if (env.PHONE_TEST_ORIGIN && url.pathname.startsWith("/api/auth/")) {
      // Staging permits phone and existing-member magic-link tests only.
      const allowed = new Set([
        "/api/auth/sss-phone/sign-in",
        "/api/auth/sss-phone/link",
        "/api/auth/sss-phone/status",
        "/api/auth/sss-phone/recovery/request",
        "/api/auth/sss-phone/recovery/complete",
        "/api/auth/get-session",
        "/api/auth/sign-out"
      ]);
      if (env.PHONE_RECOVERY_ENABLED === "true" && env.PHONE_AUTH_ENABLED === "true") {
        allowed.add("/api/auth/sign-in/magic-link");
        allowed.add("/api/auth/magic-link/verify");
      }
      if (env.PHONE_TEST_GOOGLE_ENABLED === "true" && env.PHONE_AUTH_ENABLED === "true" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
        if (url.pathname === "/api/auth/sign-in/social" && request.method === "POST") {
          const body = await request.clone().json().catch(()=>null);
          if (request.headers.get("origin") !== env.PHONE_TEST_ORIGIN || body?.provider !== "google" || body?.callbackURL !== env.PHONE_TEST_ORIGIN + "/phone-test" || body?.idToken) return json({error:"staging_google_request_denied"},403);
          allowed.add(url.pathname);
        }
        if (url.pathname === "/api/auth/callback/google" && request.method === "GET") allowed.add(url.pathname);
      }
      if (!allowed.has(url.pathname)) return json({error:"staging_auth_endpoint_unavailable"},404);
    }
    if (url.pathname.startsWith("/api/auth/")) return handleAuthRequest(auth, request);

    try {
      if (["/api/support/inquiries","/api/members/admin-inquiries"].includes(url.pathname)) return await supportInquiry(request,env,auth,url);
      if (url.pathname === "/api/members/activity") return memberActivity(request, env, auth);
      if (url.pathname === "/api/members/admin-role") return adminRoleChange(request,env,auth);
      if (url.pathname === "/api/members/admin-registration-notifications") return adminRegistrationNotifications(request,env,auth);
      if (url.pathname === "/api/members/admin-overview") return adminOverview(request,env,auth);
      if (url.pathname === "/api/members/me") return memberMe(request, auth, env);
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
