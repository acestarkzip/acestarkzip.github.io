const SITE_ORIGIN = "https://www.sssrobotics.com";
const VISITOR_API_PREFIX = "/api/visitor-counter";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://sssrobotics-counter.acestark-zip.workers.dev https://api.github.com https://raw.githubusercontent.com https://api.web3forms.com https://cloudflareinsights.com",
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
  if (contentType.includes("text/html")) {
    headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}


/* Published gallery: public read-only access; R2 remains private. */
async function handleGallery(request,env,url){
 if(!["GET","HEAD"].includes(request.method))return jsonResponse({error:"method_not_allowed"},405);
 if(!env.GALLERY_DB||!env.GALLERY_MEDIA)return jsonResponse({error:"gallery_bindings_missing"},503);
 const db=env.GALLERY_DB,bucket=env.GALLERY_MEDIA;
 try{
 if(url.pathname==="/api/gallery/albums"){
 const {results}=await db.prepare("SELECT id,payload FROM gallery_albums WHERE status='published' ORDER BY updated_at DESC").all();
 const albums=results.map(x=>({...JSON.parse(x.payload),id:x.id}));for(const a of albums)for(const m of a.media)delete m.assetId;
 const response=jsonResponse(albums);return request.method==="HEAD"?new Response(null,{status:200,headers:response.headers}):response;
 }
 const id=url.pathname.match(/^\/api\/gallery\/media\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/)?.[1];
 if(!id)return jsonResponse({error:"not_found"},404);
 const asset=await db.prepare("SELECT mime,bytes FROM gallery_assets WHERE id=? AND EXISTS (SELECT 1 FROM gallery_albums AS a,json_each(a.payload,'$.media') AS m WHERE a.status='published' AND json_extract(m.value,'$.assetId')=?)").bind(id,id).first();
 if(!asset||!["image/jpeg","image/png","image/webp","video/mp4","video/webm"].includes(asset.mime))return jsonResponse({error:"not_found"},404);
 const size=Number(asset.bytes),range=request.headers.get("Range");let offset=0,length=size,partial=false;
 if(!Number.isSafeInteger(size)||size<=0)return jsonResponse({error:"not_found"},404);
 if(range&&request.method==="GET"){const match=range.match(/^bytes=(\d*)-(\d*)$/);let valid=!!match;
 if(valid){const [,start,end]=match;if(!start&&!end)valid=false;else if(!start){const suffix=Number(end);valid=Number.isSafeInteger(suffix)&&suffix>0;offset=Math.max(0,size-suffix);length=size-offset}else{offset=Number(start);const last=end?Math.min(Number(end),size-1):size-1;valid=Number.isSafeInteger(offset)&&Number.isSafeInteger(last)&&offset<size&&last>=offset;length=last-offset+1}}
 if(!valid)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size,"Cache-Control":"no-store"}});
 partial=true}
 const headers=new Headers({"Content-Type":asset.mime,"Content-Length":String(length),"Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"});
 if(partial)headers.set("Content-Range","bytes "+offset+"-"+(offset+length-1)+"/"+size);
 if(request.method==="HEAD")return new Response(null,{status:200,headers});
 const object=await bucket.get(id,partial?{range:{offset,length}}:undefined);
 if(!object)return jsonResponse({error:"not_found"},404);
 return new Response(object.body,{status:partial?206:200,headers});
 }catch{return jsonResponse({error:"gallery_unavailable"},503)}
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = url.pathname.startsWith('/api/gallery/')
      ? await handleGallery(request,env,url)
      : url.pathname.startsWith(VISITOR_API_PREFIX)
      ? await handleVisitorCounter(request, env, url)
      : await fetch(request);

    return applySecurityHeaders(response, request);
  }
};
