import { createRemoteJWKSet, jwtVerify } from "jose";
const issuer = "https://white-moon-e7fc.cloudflareaccess.com";
const keys = createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; form-action 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== "staging.sssrobotics.com" || url.protocol !== "https:" || !env.POLICY_AUD) {
      return new Response("Forbidden", {status:403, headers});
    }
    let accessSubject;
    try {
      const token = request.headers.get("Cf-Access-Jwt-Assertion");
      if (!token) throw new Error("missing token");
      const {payload} = await jwtVerify(token, keys, {
        issuer, audience: env.POLICY_AUD, algorithms:["RS256"],
        requiredClaims:["exp","iat","sub"]
      });
      if (typeof payload.email !== "string" || !payload.email || typeof payload.sub !== "string" || !payload.sub) throw new Error("missing identity");
      accessSubject = payload.sub;
    } catch {
      return new Response("Forbidden", {status:403, headers});
    }
    if (url.pathname.startsWith("/api/") && env.MEMBER_AUTH) {
      const forwarded = new Headers(request.headers);
      forwarded.set("X-SSS-Staging-Subject", accessSubject);
      const response = await env.MEMBER_AUTH.fetch(new Request(request, {headers:forwarded}));
      const h = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) h.set(key, value);
      return new Response(response.body, {status:response.status, statusText:response.statusText, headers:h});
    }
    if (url.pathname === "/api" || url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(request.method)) {
      return new Response(JSON.stringify({error:"staging_ui_only", message:"No backend connected"}), {status: 503, headers:{...headers,"Content-Type":"application/json"}});
    }
    const response = await env.ASSETS.fetch(request);
    const h = new Headers(response.headers);
    for (const [key, value] of Object.entries(headers)) h.set(key, value);
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers:h});
  }
};
