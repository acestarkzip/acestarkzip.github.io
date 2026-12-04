const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://api.web3forms.com",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "media-src 'self' blob: https:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.web3forms.com",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests"
].join("; ");

export default {
  async fetch(request) {
    const upstream = await fetch(request);
    const headers = new Headers(upstream.headers);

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

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers
    });
  }
};
