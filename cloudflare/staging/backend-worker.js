import memberApi from "./member-api.js";
import { mockPrefix, validMockEmail, checkVerificationLink } from "./mock-policy.js";
import { communityRoute } from "./community-policy.js";
const ORIGIN = "https://staging.sssrobotics.com";
const READ_ONLY = new Set(["/api/members/config","/api/members/me","/api/auth/get-session","/api/community/posts","/api/support/inquiries"]);
function json(body,status=200) {
  return Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.origin!==ORIGIN || env.STAGING_ONLY!=="true" || !env.DB || !env.BETTER_AUTH_SECRET)
      return json({error:"staging_not_configured"},503);
    try {
      const marker=await env.DB.prepare("SELECT value FROM staging_environment WHERE id=1").first();
      if(marker?.value!=="sssrobotics-staging-members-v1")return json({error:"staging_db_identity_mismatch"},503);
    } catch { return json({error:"staging_db_identity_missing"},503); }
    const prefix=await mockPrefix(request.headers.get("X-SSS-Staging-Subject"));
    let enabled=false;
    if(prefix) {
      try { const marker=await env.DB.prepare("SELECT value FROM staging_environment WHERE id=1 AND value='sssrobotics-staging-members-v1'").first();
        await env.DB.prepare("SELECT id FROM staging_mailbox LIMIT 1").first();
        enabled=Boolean(marker);
      } catch {}
    }
    const path=url.pathname;
    const apiEnv={DB:env.DB,BETTER_AUTH_SECRET:env.BETTER_AUTH_SECRET,MOCK_EMAIL_ENABLED:enabled,MOCK_PREFIX:prefix};
    // The setup route is permanently retired in phase 2B.
    if(path==="/api/members/setup-database")return json({error:"unauthorized"},401);
    if(path==="/api/staging/mailbox" && request.method==="GET" && enabled) {
      const result=await env.DB.prepare("SELECT email,link,created_at FROM staging_mailbox WHERE owner=? AND expires_at>? ORDER BY created_at DESC LIMIT 10").bind(prefix,Date.now()).all();
      return json({prefix,example:prefix+"-01@example.invalid",messages:result.results||[]});
    }
    if(communityRoute(path,request.method)) {
      if(!enabled)return json({error:"staging_mock_not_ready"},503);
      if(request.method!=="GET" && request.headers.get("Origin")!==ORIGIN)return json({error:"origin_not_allowed"},403);
      if(request.body){
        const reader=request.body.getReader();let total=0;const chunks=[];
        while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
          if(total>16384){await reader.cancel();return json({error:"request_too_large"},413)} chunks.push(value);}
        const body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length;}
        const headers=new Headers(request.headers);headers.set("Content-Length",String(total));
        return memberApi.fetch(new Request(url,{method:request.method,headers,body}),apiEnv);
      }
      return memberApi.fetch(request,apiEnv);
    }
    if(request.method==="GET" && READ_ONLY.has(path)) return memberApi.fetch(request,apiEnv);
    if(!enabled)return json({error:"staging_mock_not_ready"},503);
    if(path==="/api/auth/verify-email" && request.method==="GET") {
      const token=url.searchParams.get("token");
      if(!token || token.length>4096)return json({error:"invalid_token"},400);
      const rows=await env.DB.prepare("SELECT link FROM staging_mailbox WHERE owner=? AND expires_at>? ORDER BY created_at DESC LIMIT 30").bind(prefix,Date.now()).all();
      if(!checkVerificationLink(url,rows.results||[]))return json({error:"mock_link_not_owned"},403);
      url.searchParams.set("callbackURL",ORIGIN+"/account/staging-test/");
      return memberApi.fetch(new Request(url,request),apiEnv);
    }
    if(request.method!=="POST" || !["/api/auth/sign-up/email","/api/auth/sign-in/email","/api/auth/sign-out","/api/auth/send-verification-email"].includes(path))
      return json({error:"staging_phase_2b_restricted"},503);
    if(request.headers.get("Origin")!==ORIGIN)return json({error:"origin_not_allowed"},403);
    if(path==="/api/auth/sign-out")return memberApi.fetch(request,apiEnv);
    if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"invalid_content_type"},415);
    const raw=await request.text();
    if(raw.length>8192)return json({error:"request_too_large"},413);
    let body;try{body=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
    if(!body || !validMockEmail(body.email,prefix))return json({error:"synthetic_email_required"},400);
    const clean={email:body.email,callbackURL:ORIGIN+"/account/staging-test/"};
    if(path!=="/api/auth/send-verification-email") {
      if(typeof body.password!=="string" || body.password.length<10 || body.password.length>128)return json({error:"invalid_password"},400);
      clean.password=body.password;
    }
    if(path==="/api/auth/sign-up/email") clean.name="Staging "+body.email.split("@")[0].slice(prefix.length+1);
    const headers=new Headers(request.headers);headers.delete("content-length");
    return memberApi.fetch(new Request(url,{method:"POST",headers,body:JSON.stringify(clean)}),apiEnv);
  }
};
