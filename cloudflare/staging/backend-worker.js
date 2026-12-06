import memberApi from "./member-api.js";
const ORIGIN = "https://staging.sssrobotics.com";
const READ_ONLY = new Set([
  "/api/members/config",
  "/api/members/me",
  "/api/auth/get-session",
  "/api/community/posts",
  "/api/support/inquiries"
]);
function json(error,status) {
  return Response.json({error},{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.origin!==ORIGIN || env.STAGING_ONLY!=="true" || !env.DB || !env.BETTER_AUTH_SECRET)
      return json("staging_not_configured",503);
    // A database that was not explicitly initialized as this staging DB is rejected.
    try {
      const marker=await env.DB.prepare("SELECT value FROM staging_environment WHERE id=1").first();
      if(marker?.value!=="sssrobotics-staging-members-v1")return json("staging_db_identity_mismatch",503);
    } catch { return json("staging_db_identity_missing",503); }
    const setup=url.pathname==="/api/members/setup-database";
    if(setup) {
      if(request.method!=="POST")return json("method_not_allowed",405);
      if(request.headers.get("Origin")!==ORIGIN)return json("origin_not_allowed",403);
    } else if(request.method!=="GET" || !READ_ONLY.has(url.pathname)) {
      return json("staging_phase_2a_read_only",503);
    }
    // No analytics, Resend or Google credentials are passed to the adapted member API.
    return memberApi.fetch(request,{
      DB:env.DB,
      BETTER_AUTH_SECRET:env.BETTER_AUTH_SECRET,
      MEMBER_SETUP_TOKEN:env.MEMBER_SETUP_TOKEN
    });
  }
};
