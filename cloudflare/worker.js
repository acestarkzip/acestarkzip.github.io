const SITE_ORIGIN = "https://www.sssrobotics.com";
const VISITOR_API_PREFIX = "/api/visitor-counter";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://sssrobotics-counter.acestark-zip.workers.dev https://raw.githubusercontent.com https://api.web3forms.com https://cloudflareinsights.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "media-src 'self' blob: https:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.web3forms.com",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests"
].join("; ");

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

function getKoreaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function readVisitorStats(db, today) {
  const totalRow = await db
    .prepare("SELECT COUNT(*) AS total FROM visitors")
    .first();
  const todayRow = await db
    .prepare("SELECT COUNT(*) AS today FROM daily_visitors WHERE visit_date = ?")
    .bind(today)
    .first();

  return {
    totalVisitors: Number(totalRow?.total || 0),
    todayVisitors: Number(todayRow?.today || 0),
    date: today,
    timeZone: "Asia/Seoul"
  };
}

async function handleVisitorCounter(request, env, url) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== SITE_ORIGIN) {
    return jsonResponse({ error: "origin_not_allowed" }, 403);
  }

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": SITE_ORIGIN,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
      }
    });
  }

  if (!env.DB) {
    return jsonResponse({ error: "visitor_counter_database_not_configured" }, 503);
  }

  const today = getKoreaDate();

  try {
    if (url.pathname === `${VISITOR_API_PREFIX}/stats` && request.method === "GET") {
      return jsonResponse(await readVisitorStats(env.DB, today), 200, {
        "Access-Control-Allow-Origin": SITE_ORIGIN
      });
    }

    if (url.pathname === `${VISITOR_API_PREFIX}/visit` && request.method === "POST") {
      const contentType = (request.headers.get("Content-Type") || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        return jsonResponse({ error: "content_type_must_be_json" }, 415);
      }

      const contentLength = Number(request.headers.get("Content-Length") || 0);
      if (contentLength > 1024) {
        return jsonResponse({ error: "request_too_large" }, 413);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "invalid_json" }, 400);
      }

      const visitorId = typeof body?.visitorId === "string" ? body.visitorId : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
        return jsonResponse({ error: "invalid_visitor_id" }, 400);
      }

      // Store only a one-way hash of a random browser-generated ID.
      // No IP address, user-agent, referrer, or visited URL is collected.
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(visitorId)
      );
      const visitorHash = Array.from(new Uint8Array(digest))
        .map((value) => value.toString(16).padStart(2, "0"))
        .join("");

      // Composite primary keys make repeated page loads idempotent:
      // one lifetime record per browser ID and one daily record per KST date.
      await env.DB.batch([
        env.DB.prepare(
          "INSERT OR IGNORE INTO visitors (visitor_hash) VALUES (?)"
        ).bind(visitorHash),
        env.DB.prepare(
          "INSERT OR IGNORE INTO daily_visitors (visitor_hash, visit_date) VALUES (?, ?)"
        ).bind(visitorHash, today)
      ]);

      return jsonResponse(await readVisitorStats(env.DB, today), 200, {
        "Access-Control-Allow-Origin": SITE_ORIGIN
      });
    }

    return jsonResponse({ error: "not_found" }, 404);
  } catch {
    // Keep internal database details out of public responses.
    return jsonResponse({ error: "visitor_counter_temporarily_unavailable" }, 503);
  }
}

/* GitHub Pages sends max-age=600 for every file. Hash-named article images never change, so they are cached
   for a year; versioned CSS/JS and other media for a day, revalidated in the background for a week.
   HTML and JSON keep the origin's short caching. */
function staticCacheControl(url, response) {
  if (response.status !== 200 || url.pathname.startsWith("/api/")) return null;
  const path = url.pathname;
  if (/^\/(css|js)\/[^/]+\.(css|js)$/.test(path) && url.searchParams.has("v")) {
    // Not "immutable": a file edited without bumping ?v= must still refresh within a day.
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  if (/^\/images\/articles\/.+-[0-9a-f]{12}(-\d+)?\.(webp|png|jpe?g|avif)$/.test(path)) {
    return "public, max-age=31536000, immutable";
  }
  if (/^\/(images|videos)\/.+\.(webp|png|jpe?g|gif|svg|avif|mp4|webm)$/.test(path) || /^\/(favicon[^/]*|apple-touch-icon\.png)$/.test(path)) {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  return null;
}

function applySecurityHeaders(response, request) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "accelerometer=(), autoplay=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()"
  );
  headers.set("X-Permitted-Cross-Domain-Policies", "none");

  const url = new URL(request.url);
  if (url.protocol === "https:") {
    // HSTS is scoped to this hostname. Do not add includeSubDomains
    // until every subdomain is confirmed to be HTTPS-capable.
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }

  const contentType = (headers.get("content-type") || "").toLowerCase();
  const cacheControl = staticCacheControl(url, response);
  if (cacheControl) headers.set("Cache-Control", cacheControl);
  if (contentType.includes("text/html")) {
    headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = url.pathname.startsWith(VISITOR_API_PREFIX)
      ? await handleVisitorCounter(request, env, url)
      : await fetch(request);

    return applySecurityHeaders(response, request);
  }
};
