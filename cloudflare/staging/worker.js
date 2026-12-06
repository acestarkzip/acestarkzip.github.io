// Phase 1: static preview. No database, outbound API or service binding.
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
    // Remote deployments must be explicitly enabled after Access is configured.
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return new Response("Remote staging disabled", {status: 403, headers});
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
