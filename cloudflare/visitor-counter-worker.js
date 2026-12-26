const ALLOWED_ORIGINS = new Set([
  "https://www.sssrobotics.com",
  "https://sssrobotics.com",
  "https://acestarkzip.github.io"
]);

function getKoreaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

function cleanText(value, maxLength = 100) {
  if (typeof value !== "string") return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength);
  return clean || null;
}

function cleanHost(value) {
  const text = cleanText(value, 253);
  if (!text) return null;
  const host = text.toLowerCase().replace(/:\d+$/, "");
  if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host)) return null;
  if (host === "sssrobotics.com" || host.endsWith(".sssrobotics.com")) return null;
  return host;
}

function classifyDevice(ua) {
  if (!ua) return "unknown";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  if (/Mobile|iPhone|iPod|Windows Phone|Android.*Mobile/i.test(ua)) return "mobile";
  return "desktop";
}

function classifyBrowser(ua) {
  if (!ua) return "unknown";
  if (/EdgA?\/|EdgiOS\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/SamsungBrowser/i.test(ua)) return "Samsung Internet";
  if (/Firefox|FxiOS/i.test(ua)) return "Firefox";
  if (/CriOS|Chrome/i.test(ua) && !/EdgA?|OPR\//i.test(ua)) return "Chrome";
  if (/Safari/i.test(ua) && !/Chrome|CriOS|Edg/i.test(ua)) return "Safari";
  return "Other";
}

function classifyOS(ua) {
  if (!ua) return "unknown";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Windows NT/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Other";
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

// Cache aggregate results only; never cache authenticated responses or sessions.
// The totals count a year of rows, so one snapshot in D1 is shared by every isolate
// (the Cache API does not work on workers.dev). The snapshot holds totals only.
const STATS_TTL = 10 * 60 * 1000;
const aggregateCache = new WeakMap();
async function readSnapshot(db, today, now) {
  try {
    const row = await db.prepare("SELECT payload, expires_at FROM stats_snapshot WHERE id = 1").first();
    if (!row || !(row.expires_at > now)) return null;
    const value = JSON.parse(row.payload);
    return value.date === today ? { value, expires: row.expires_at } : null;
  } catch { return null; } // The table does not exist until the first snapshot is saved.
}
async function saveSnapshot(db, value, expires) {
  try {
    await db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS stats_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, expires_at INTEGER NOT NULL)"),
      db.prepare("INSERT INTO stats_snapshot (id, payload, expires_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, expires_at = excluded.expires_at").bind(JSON.stringify(value), expires)
    ]);
  } catch (error) { console.error("Visitor statistics snapshot was not saved:", error); }
}
async function readPublicStats(db, today) {
  let entries = aggregateCache.get(db);
  if (!entries) { entries = new Map(); aggregateCache.set(db, entries); }
  const key = today;
  const now = Date.now();
  const existing = entries.get(key);
  if (existing && existing.expires > now) return existing.value;
  for (const [k, entry] of entries) if (entry.expires <= now) entries.delete(k);
  const snapshot = await readSnapshot(db, today, now);
  if (snapshot) { entries.set(key, snapshot); return snapshot.value; }
  const value = await readPublicStatsUncached(db, today);
  const expires = Date.now() + STATS_TTL;
  entries.set(key, { expires, value });
  await saveSnapshot(db, value, expires);
  return value;
}

function koreaMidnightUtc(day) {
  return new Date(Date.parse(day + "T00:00:00+09:00")).toISOString();
}
async function readPublicStatsUncached(db, today) {
  const cutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  const results = await db.batch([
    db.prepare("SELECT COUNT(*) AS count FROM visitors WHERE last_seen >= ?").bind(cutoff),
    db.prepare("SELECT COUNT(*) AS count FROM daily_visitors WHERE visit_date = ?").bind(today),
    db.prepare("SELECT COUNT(*) AS count FROM page_views WHERE visited_at >= ?").bind(cutoff),
    db.prepare("SELECT COUNT(*) AS count FROM page_views WHERE visited_at >= ? AND visited_at < ?").bind(koreaMidnightUtc(today), new Date(Date.parse(koreaMidnightUtc(today)) + 86400000).toISOString())
  ]);
  const count = index => Number(results[index].results[0] && results[index].results[0].count || 0);
  return {
    success: true,
    date: today,
    timeZone: "Asia/Seoul",
    totalVisitors: count(0),
    todayVisitors: count(1),
    totalPageViews: count(2),
    todayPageViews: count(3)
  };
}

async function deleteOldRows(db, sql, cutoff, batchSize = 1000, maxBatches = 100) {
  let deleted = 0;
  for (let i = 0; i < maxBatches; i++) {
    const result = await db.prepare(sql).bind(cutoff).run();
    const changed = Number(result.meta && result.meta.changes || 0);
    deleted += changed;
    if (changed < batchSize) return { deleted, capped: false };
  }
  return { deleted, capped: true };
}

async function cleanupExpiredRecords(db, scheduledTime = Date.now()) {
  const cutoffTime = new Date(scheduledTime - 365 * 24 * 60 * 60 * 1000);
  const cutoffIso = cutoffTime.toISOString();
  const cutoffKoreaDate = getKoreaDate(cutoffTime);

  const pageViews = await deleteOldRows(
    db,
    "DELETE FROM page_views WHERE id IN (SELECT id FROM page_views WHERE visited_at < ? ORDER BY visited_at LIMIT 1000)",
    cutoffIso
  );
  const dailyVisitors = await deleteOldRows(
    db,
    "DELETE FROM daily_visitors WHERE rowid IN (SELECT rowid FROM daily_visitors WHERE visit_date < ? ORDER BY visit_date LIMIT 1000)",
    cutoffKoreaDate
  );
  const visitors = await deleteOldRows(
    db,
    "DELETE FROM visitors WHERE rowid IN (SELECT rowid FROM visitors v WHERE v.last_seen < ? AND NOT EXISTS (SELECT 1 FROM page_views p WHERE p.visitor_id = v.visitor_id) AND NOT EXISTS (SELECT 1 FROM daily_visitors d WHERE d.visitor_id = v.visitor_id) LIMIT 1000)",
    cutoffIso
  );

  const result = {
    cutoff: cutoffIso,
    pageViewsDeleted: pageViews.deleted,
    dailyVisitorRowsDeleted: dailyVisitors.deleted,
    visitorIdsDeleted: visitors.deleted,
    reachedBatchLimit: pageViews.capped || dailyVisitors.capped || visitors.capped
  };
  console.log("Visitor analytics retention cleanup", JSON.stringify(result));
  return result;
}

export default {
  async scheduled(controller, env) {
    if (!env.DB) throw new Error("D1 binding DB is required for retention cleanup");
    return cleanupExpiredRecords(env.DB, controller && controller.scheduledTime || Date.now());
  },

  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "origin_not_allowed" }, 403);
    const url = new URL(request.url);
    const headers = corsHeaders(origin);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!env.DB) return json({ error: "database_not_configured" }, 503, headers);

    try {
      if (url.pathname === "/" && request.method === "GET") {
        return json({
          service: "SSS Robotics Visitor Counter",
          status: "online",
          endpoints: ["/track", "/stats"],
          analytics: ["country", "region", "city", "device", "browser", "os", "referrer", "utm"]
        }, 200, headers);
      }

      if (url.pathname === "/stats" && request.method === "GET") {
        return json(await readPublicStats(env.DB, getKoreaDate()), 200, headers);
      }

      if (url.pathname === "/track" && request.method === "POST") {
        // Optional binding (visitor-counter-wrangler.toml): stops one address from inflating the statistics. The IP is not stored.
        if (env.TRACK_LIMIT) {
          const { success } = await env.TRACK_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
          if (!success) return json({ error: "rate_limited" }, 429, headers);
        }
        const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
        if (!contentType.includes("application/json")) return json({ error: "content_type_must_be_json" }, 415, headers);
        const length = Number(request.headers.get("Content-Length") || 0);
        if (length > 2048) return json({ error: "request_too_large" }, 413, headers);

        let body;
        try { body = await request.json(); }
        catch { return json({ error: "invalid_json" }, 400, headers); }

        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return json({ error: "invalid_request_body" }, 400, headers);
        }

        const visitorId = body.visitorId;
        const pagePath = body.path || "/";
        if (typeof visitorId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
          return json({ error: "invalid_visitor_id" }, 400, headers);
        }
        if (typeof pagePath !== "string" || !pagePath.startsWith("/") ||
            pagePath.length > 500 || pagePath.includes("?") || pagePath.includes("#")) {
          return json({ error: "invalid_page_path" }, 400, headers);
        }

        const now = new Date().toISOString();
        const today = getKoreaDate();
        const cf = request.cf || {};
        const country = typeof cf.country === "string" && /^[A-Z]{2}$/.test(cf.country) ? cf.country : "XX";
        const continent = cleanText(cf.continent, 8);
        const region = cleanText(cf.region, 80);
        const city = cleanText(cf.city, 80);

        // Derive coarse device/browser/OS categories; never persist the raw User-Agent.
        const ua = request.headers.get("User-Agent") || "";
        const device = classifyDevice(ua);
        const browser = classifyBrowser(ua);
        const operatingSystem = classifyOS(ua);

        // Keep only external referrer hostnames, never full URLs or query strings.
        const referrerHost = cleanHost(body.referrerHost);
        const utmSource = cleanText(body.utmSource, 100);
        const utmMedium = cleanText(body.utmMedium, 100);
        const utmCampaign = cleanText(body.utmCampaign, 120);

        await env.DB.batch([
          env.DB.prepare("INSERT INTO visitors (visitor_id, first_seen, last_seen) VALUES (?, ?, ?) ON CONFLICT(visitor_id) DO UPDATE SET last_seen = excluded.last_seen").bind(visitorId, now, now),
          env.DB.prepare("INSERT OR IGNORE INTO daily_visitors (visit_date, visitor_id) VALUES (?, ?)").bind(today, visitorId),
          env.DB.prepare(
            "INSERT INTO page_views (visitor_id, page_path, visited_at, country, continent, region, city, device_type, browser, operating_system, referrer_host, utm_source, utm_medium, utm_campaign) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          ).bind(
            visitorId, pagePath, now, country, continent, region, city,
            device, browser, operatingSystem, referrerHost, utmSource, utmMedium, utmCampaign
          )
        ]);

        return json({ success: true, date: today }, 200, headers);
      }

      return json({ error: "not_found" }, 404, headers);
    } catch (error) {
      console.error("Visitor Counter Error:", error);
      return json({ success: false, error: "internal_server_error" }, 500, headers);
    }
  }
};
